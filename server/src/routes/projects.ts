import { Router } from 'express';
import {
  createBlankWorkflow,
  estimateTokens,
  evaluateWorkflow,
  getActiveWorkItem,
  sanitizeWorkflowForExport,
  slugify,
  type CloudProvider,
  type ProjectWorkspace,
  type PromptDraft,
  type VerificationOutcome,
  type VerificationRecord,
  type WorkflowState,
} from '@glider/shared';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { isLocalClientRequest, requireLocalClient } from '../middleware/localOnlyMiddleware.js';
import { projectStore } from '../storage/projectStore.js';
import {
  initializeLocalGit,
  scaffoldLocalWorkspace,
  syncProjectArtifactsToLocalDir,
} from '../services/scaffoldService.js';
import { exportProjectTemplate } from '../services/cloudExportService.js';

export const projectsRouter = Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function paramStr(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] || '' : v || '';
}

projectsRouter.use(requireAuth);

function withEvaluation(project: ProjectWorkspace) {
  return {
    ...project,
    evaluation: evaluateWorkflow(project),
  };
}

function canEdit(project: ProjectWorkspace): boolean {
  return project.accessRole === 'owner' || project.accessRole === 'editor';
}

// List projects strictly for the authenticated user (owned + shared with their email)
projectsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const projects = await projectStore.listForUser(req.user!.id, req.user!.email);
    res.json({ projects: projects.map(withEvaluation) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list projects' });
  }
});

// Create new project owned strictly by the authenticated user
projectsRouter.post('/', async (req: AuthenticatedRequest, res) => {
  try {
    const { name = '', localWorkspacePath = '', workflow: importedWorkflow } = req.body || {};
    const now = new Date().toISOString();
    const id = `${slugify(name || 'project')}-${Date.now().toString(36)}`;
    const workflow: WorkflowState = importedWorkflow
      ? importedWorkflow
      : createBlankWorkflow(String(name), String(localWorkspacePath));

    if (!workflow.projectSetup.owner?.trim()) {
      workflow.projectSetup.owner = req.user!.name;
    }

    const created = await projectStore.create({
      id,
      ownerUserId: req.user!.id,
      ownerEmail: req.user!.email,
      sharedWith: [],
      createdAt: now,
      updatedAt: now,
      workflow,
    });
    res.status(201).json({ project: withEvaluation(created) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create project' });
  }
});

// Full personal workspace backup export (strictly authenticated user's own projects)
projectsRouter.get('/backup/all', async (req: AuthenticatedRequest, res) => {
  try {
    const sanitize = req.query.sanitize === 'true';
    const projects = await projectStore.listOwnedByUser(req.user!.id, req.user!.email);
    const payload = {
      schemaVersion: '1.0',
      exportedFrom: 'Glider App Studio',
      backupType: 'full-workspace',
      sanitized: sanitize,
      exportedAt: new Date().toISOString(),
      projectCount: projects.length,
      projects: projects.map((p) => ({
        ...p,
        workflow: sanitize
          ? sanitizeWorkflowForExport(p.workflow, { stripLocalPaths: true, redactSecrets: true })
          : p.workflow,
      })),
    };
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to export backup' });
  }
});

// Safe personal workspace restore (strictly under authenticated user's ownership)
projectsRouter.post('/backup/restore', async (req: AuthenticatedRequest, res) => {
  try {
    const incoming = Array.isArray(req.body?.projects) ? req.body.projects : [];
    const overwrite = Boolean(req.body?.overwrite);
    if (incoming.length === 0) {
      return res.status(400).json({ error: 'Backup payload must contain a non-empty projects array' });
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const item of incoming) {
      if (!item?.workflow?.projectSetup || !item?.workflow?.stackArchitecture) {
        skippedCount += 1;
        continue;
      }
      const id = String(
        item.id || `${slugify(item.workflow.projectSetup.name || 'restored')}-${Date.now().toString(36)}`,
      );
      const existing = await projectStore.getByIdForUser(id, req.user!.id, req.user!.email);
      if (existing && existing.accessRole === 'owner' && overwrite) {
        await projectStore.updateWorkflowForUser(id, req.user!.id, req.user!.email, item.workflow);
        updatedCount += 1;
      } else {
        const newId = existing ? `${id}-restored-${Date.now().toString(36).slice(-4)}` : `${id}-${req.user!.id.slice(-4)}`;
        await projectStore.create({
          id: newId,
          ownerUserId: req.user!.id,
          ownerEmail: req.user!.email,
          sharedWith: [],
          createdAt: item.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          workflow: item.workflow,
        });
        createdCount += 1;
      }
    }

    const all = await projectStore.listForUser(req.user!.id, req.user!.email);
    return res.status(200).json({
      restored: { createdCount, updatedCount, skippedCount },
      projects: all.map(withEvaluation),
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to restore backup' });
  }
});

// Get single project (enforces ownership or share access)
projectsRouter.get('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const project = await projectStore.getByIdForUser(paramStr(req.params.id), req.user!.id, req.user!.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    return res.json({ project: withEvaluation(project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load project' });
  }
});

// Update workflow (keeps Interactive Workflow and Workflow View synchronized in MongoDB)
projectsRouter.put('/:id/workflow', async (req: AuthenticatedRequest, res) => {
  try {
    const workflow = req.body?.workflow as WorkflowState | undefined;
    if (!workflow || typeof workflow !== 'object') {
      return res.status(400).json({ error: 'Request body must include a valid workflow object' });
    }
    const result = await projectStore.updateWorkflowForUser(
      paramStr(req.params.id),
      req.user!.id,
      req.user!.email,
      workflow,
    );
    if (result.status === 'not_found') return res.status(404).json({ error: 'Project not found' });
    if (result.status !== 'ok') {
      return res.status(403).json({ error: 'You have view-only access to this shared project' });
    }
    if (isLocalClientRequest(req)) {
      await syncProjectArtifactsToLocalDir(result.project, { onlyIfDirExists: true }).catch(() => {});
    }
    return res.json({ project: withEvaluation(result.project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save workflow' });
  }
});

// Delete project (strictly owner only)
projectsRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await projectStore.deleteForUser(paramStr(req.params.id), req.user!.id);
    if (result === 'not_found') return res.status(404).json({ error: 'Project not found' });
    if (result === 'forbidden') {
      return res.status(403).json({ error: 'Only the project owner can delete this project' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete project' });
  }
});

// Share project with a teammate (Team or Enterprise plan required)
projectsRouter.post('/:id/share', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.plan !== 'team' && req.user!.plan !== 'enterprise') {
      return res.status(403).json({
        code: 'UPGRADE_REQUIRED',
        error:
          'Project sharing is available on Glider App Studio Team and Enterprise editions. Contact sales@nexawaretech.com to upgrade.',
      });
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = req.body?.role === 'editor' ? 'editor' : 'viewer';
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid teammate email address.' });
    }
    if (email === req.user!.email.toLowerCase()) {
      return res.status(400).json({ error: 'You already own this project.' });
    }

    const result = await projectStore.shareProject(paramStr(req.params.id), req.user!.id, req.user!.email, email, role);
    if (result.status === 'not_found') return res.status(404).json({ error: 'Project not found' });
    if (result.status !== 'ok') {
      return res.status(403).json({ error: 'Only the project owner can share this project.' });
    }
    return res.status(200).json({ project: withEvaluation(result.project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to share project' });
  }
});

// Remove share access for a teammate (owner only)
projectsRouter.delete('/:id/share/:email', async (req: AuthenticatedRequest, res) => {
  try {
    const targetEmail = decodeURIComponent(paramStr(req.params.email)).trim().toLowerCase();
    const result = await projectStore.unshareProject(paramStr(req.params.id), req.user!.id, req.user!.email, targetEmail);
    if (result.status === 'not_found') return res.status(404).json({ error: 'Project not found' });
    if (result.status !== 'ok') {
      return res.status(403).json({ error: 'Only the project owner can manage sharing.' });
    }
    return res.json({ project: withEvaluation(result.project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to revoke share access' });
  }
});

// Scaffold local workspace (localhost only — remote users scaffold directly on their own machine in browser)
projectsRouter.post('/:id/scaffold', requireLocalClient, async (req: AuthenticatedRequest, res) => {
  try {
    const project = await projectStore.getByIdForUser(paramStr(req.params.id), req.user!.id, req.user!.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (!canEdit(project)) return res.status(403).json({ error: 'View-only access cannot scaffold this project' });

    const { dryRun = false, overwrite = false } = req.body || {};
    const log = await scaffoldLocalWorkspace(project.workflow, {
      dryRun: Boolean(dryRun),
      overwrite: Boolean(overwrite),
    });

    if (dryRun) {
      return res.json({ dryRun: true, scaffoldLog: log, project: withEvaluation(project) });
    }

    const updatedWorkflow: WorkflowState = {
      ...project.workflow,
      workspaceGit: {
        ...project.workflow.workspaceGit,
        scaffoldStatus: log.errors.length > 0 ? 'error' : 'scaffolded',
        lastScaffold: log,
      },
    };
    const saved = await projectStore.updateWorkflowForUser(project.id, req.user!.id, req.user!.email, updatedWorkflow);
    if (saved.status !== 'ok') return res.status(403).json({ error: 'Unable to persist scaffold status' });

    const localSync = await syncProjectArtifactsToLocalDir(saved.project, { onlyIfDirExists: false });
    return res.json({ dryRun: false, scaffoldLog: log, localSync, project: withEvaluation(saved.project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Scaffold failed' });
  }
});

// Explicitly sync all GliderPromptStudio project files (.glider/*) into the user's local folder (localhost only)
projectsRouter.post('/:id/local-sync', requireLocalClient, async (req: AuthenticatedRequest, res) => {
  try {
    const project = await projectStore.getByIdForUser(paramStr(req.params.id), req.user!.id, req.user!.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const localSync = await syncProjectArtifactsToLocalDir(project, { onlyIfDirExists: false });
    if (localSync.errors.length > 0) {
      return res.status(400).json({ error: localSync.errors[0], localSync });
    }
    return res.json({ localSync });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Local sync failed' });
  }
});

// Initialize local Git repository (localhost only)
projectsRouter.post('/:id/git-init', requireLocalClient, async (req: AuthenticatedRequest, res) => {
  try {
    const project = await projectStore.getByIdForUser(paramStr(req.params.id), req.user!.id, req.user!.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (!canEdit(project)) return res.status(403).json({ error: 'View-only access cannot initialize Git' });

    const result = await initializeLocalGit(
      project.workflow.projectSetup.localWorkspacePath,
      project.workflow.workspaceGit.defaultBranch,
    );

    if (!result.ok) {
      return res.status(400).json({ ok: false, error: result.error, project: withEvaluation(project) });
    }

    const updatedWorkflow: WorkflowState = {
      ...project.workflow,
      workspaceGit: {
        ...project.workflow.workspaceGit,
        gitInitialized: true,
      },
    };
    const saved = await projectStore.updateWorkflowForUser(project.id, req.user!.id, req.user!.email, updatedWorkflow);
    if (saved.status !== 'ok') return res.status(403).json({ error: 'Unable to update Git status' });
    return res.json({ ok: true, output: result.output, project: withEvaluation(saved.project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Git init failed' });
  }
});

// Save a named prompt draft
projectsRouter.post('/:id/drafts', async (req: AuthenticatedRequest, res) => {
  try {
    const project = await projectStore.getByIdForUser(paramStr(req.params.id), req.user!.id, req.user!.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (!canEdit(project)) return res.status(403).json({ error: 'View-only access cannot save drafts' });

    const { title, content, notes } = req.body || {};
    const promptContent = String(
      content || project.workflow.prompt.editedPrompt || project.workflow.prompt.generatedPrompt || '',
    );
    if (!promptContent.trim()) {
      return res.status(400).json({ error: 'Cannot save an empty prompt draft' });
    }

    const draft: PromptDraft = {
      id: `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: String(title || `Draft ${project.workflow.prompt.drafts.length + 1}`).trim(),
      content: promptContent,
      style: project.workflow.prompt.style,
      tokenEstimate: estimateTokens(promptContent).tokens,
      savedAt: new Date().toISOString(),
      notes: notes ? String(notes) : undefined,
    };

    const updatedWorkflow: WorkflowState = {
      ...project.workflow,
      prompt: {
        ...project.workflow.prompt,
        drafts: [draft, ...project.workflow.prompt.drafts],
      },
    };

    const saved = await projectStore.updateWorkflowForUser(project.id, req.user!.id, req.user!.email, updatedWorkflow);
    if (saved.status !== 'ok') return res.status(403).json({ error: 'Unable to save draft' });
    if (isLocalClientRequest(req)) {
      await syncProjectArtifactsToLocalDir(saved.project, { onlyIfDirExists: true }).catch(() => {});
    }
    return res.status(201).json({ draft, project: withEvaluation(saved.project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save draft' });
  }
});

// Delete a draft
projectsRouter.delete('/:id/drafts/:draftId', async (req: AuthenticatedRequest, res) => {
  try {
    const project = await projectStore.getByIdForUser(paramStr(req.params.id), req.user!.id, req.user!.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (!canEdit(project)) return res.status(403).json({ error: 'View-only access cannot delete drafts' });

    const updatedWorkflow: WorkflowState = {
      ...project.workflow,
      prompt: {
        ...project.workflow.prompt,
        drafts: project.workflow.prompt.drafts.filter((d) => d.id !== req.params.draftId),
      },
    };
    const saved = await projectStore.updateWorkflowForUser(project.id, req.user!.id, req.user!.email, updatedWorkflow);
    if (saved.status !== 'ok') return res.status(403).json({ error: 'Unable to delete draft' });
    return res.json({ project: withEvaluation(saved.project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete draft' });
  }
});

// Record an implementation verification result
projectsRouter.post('/:id/verification', async (req: AuthenticatedRequest, res) => {
  try {
    const project = await projectStore.getByIdForUser(paramStr(req.params.id), req.user!.id, req.user!.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (!canEdit(project)) return res.status(403).json({ error: 'View-only access cannot record verification' });

    const { outcome, summary, testsRun = '', evidenceNotes = '', commitOrPrRef = '', verifiedBy = '' } = req.body || {};
    const validOutcomes: VerificationOutcome[] = ['passed', 'passed_with_notes', 'failed', 'blocked'];
    if (!validOutcomes.includes(outcome)) {
      return res.status(400).json({ error: 'Invalid verification outcome' });
    }
    if (!String(summary || '').trim()) {
      return res.status(400).json({ error: 'Please provide a verification result summary' });
    }

    const activeItem = getActiveWorkItem(project.workflow);
    const validCriteria = (activeItem?.acceptanceCriteria || []).filter((c) => c.text.trim());
    const criteriaPassedCount = validCriteria.filter((c) => c.verified).length;

    const record: VerificationRecord = {
      id: `vr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      outcome,
      summary: String(summary).trim(),
      testsRun: String(testsRun).trim(),
      evidenceNotes: String(evidenceNotes).trim(),
      commitOrPrRef: String(commitOrPrRef).trim(),
      verifiedBy: String(verifiedBy).trim() || req.user!.name || project.workflow.projectSetup.owner || 'Developer',
      criteriaPassedCount,
      criteriaTotalCount: validCriteria.length,
      recordedAt: new Date().toISOString(),
    };

    const updatedWorkflow: WorkflowState = {
      ...project.workflow,
      verification: {
        ...project.workflow.verification,
        draftOutcome: outcome,
        draftSummary: '',
        draftTestsRun: '',
        draftEvidenceNotes: '',
        draftCommitOrPrRef: '',
        records: [record, ...project.workflow.verification.records],
        latestRecord: record,
      },
    };

    const saved = await projectStore.updateWorkflowForUser(project.id, req.user!.id, req.user!.email, updatedWorkflow);
    if (saved.status !== 'ok') return res.status(403).json({ error: 'Unable to record verification' });
    if (isLocalClientRequest(req)) {
      await syncProjectArtifactsToLocalDir(saved.project, { onlyIfDirExists: true }).catch(() => {});
    }
    return res.status(201).json({ record, project: withEvaluation(saved.project) });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to record verification result' });
  }
});

// Export template to Google Drive, OneDrive, or Local download
projectsRouter.post('/:id/export', async (req: AuthenticatedRequest, res) => {
  try {
    const project = await projectStore.getByIdForUser(paramStr(req.params.id), req.user!.id, req.user!.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const provider = (req.body?.provider || 'local') as CloudProvider;
    const format = req.body?.format === 'markdown' ? 'markdown' : 'json';
    const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken : undefined;
    const sanitize = req.body?.sanitize !== false;

    const result = await exportProjectTemplate(project, { provider, format, accessToken, sanitize });

    let finalProject = project;
    if (canEdit(project)) {
      const updatedWorkflow: WorkflowState = {
        ...project.workflow,
        prompt: {
          ...project.workflow.prompt,
          exports: [result.record, ...project.workflow.prompt.exports].slice(0, 20),
        },
      };
      const saved = await projectStore.updateWorkflowForUser(
        project.id,
        req.user!.id,
        req.user!.email,
        updatedWorkflow,
      );
      if (saved.status === 'ok') finalProject = saved.project;
    }

    let localExportSavedPath: string | undefined;
    if (isLocalClientRequest(req)) {
      const syncResult = await syncProjectArtifactsToLocalDir(finalProject, {
        onlyIfDirExists: true,
        extraExports: [{ fileName: result.record.fileName, content: result.content }],
      }).catch(() => null);
      if (syncResult?.synced) {
        const exportedRel = syncResult.writtenPaths.find((p) => p.startsWith('.glider/exports/'));
        if (exportedRel) {
          localExportSavedPath = `${syncResult.targetPath}/${exportedRel}`;
        }
      }
    }

    return res.json({
      exportRecord: result.record,
      content: result.content,
      mimeType: result.mimeType,
      uploadPortalUrl: result.uploadPortalUrl,
      localExportSavedPath,
      project: withEvaluation(finalProject),
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Template export failed' });
  }
});
