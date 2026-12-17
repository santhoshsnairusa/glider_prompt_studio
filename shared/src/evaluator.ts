import {
  buildFolderStructure,
  buildGitCommands,
  computeWorkflowFingerprint,
  estimateTokens,
  getActiveWorkItem,
} from './generators.js';
import { scanTextForSensitiveData } from './dataSafety.js';
import {
  STEP_DEFINITIONS,
  type ProjectWorkspace,
  type StepArtifact,
  type StepEvaluation,
  type StepId,
  type StepStatus,
  type WorkflowEvaluation,
} from './types.js';

function cleanBlockers(blockers: string[] | undefined): string[] {
  return (blockers || []).map((b) => b.trim()).filter(Boolean);
}

export function evaluateWorkflow(project: ProjectWorkspace): WorkflowEvaluation {
  const wf = project.workflow;
  const { projectSetup, stackArchitecture, workspaceGit, storyFeature, prompt, verification } = wf;

  const currentFingerprint = computeWorkflowFingerprint(wf);
  const activeItem = getActiveWorkItem(wf);
  const folderItems = buildFolderStructure(wf);
  const gitBundle = buildGitCommands(wf);

  // 1. Project Setup
  const setupMissing: string[] = [];
  if (!projectSetup.name.trim()) setupMissing.push('Project name is required');
  if (!projectSetup.description.trim()) setupMissing.push('Project description is missing');
  if (!projectSetup.localWorkspacePath.trim()) setupMissing.push('Local workspace path is required to scaffold files');

  const setupBlockers = cleanBlockers(projectSetup.blockers);
  const setupStarted = Boolean(
    projectSetup.name.trim() ||
      projectSetup.description.trim() ||
      projectSetup.goals.trim() ||
      projectSetup.localWorkspacePath.trim() ||
      projectSetup.owner.trim(),
  );

  let setupStatus: StepStatus = 'not_started';
  if (setupBlockers.length > 0) {
    setupStatus = 'blocked';
  } else if (setupMissing.length === 0) {
    setupStatus = 'complete';
  } else if (setupStarted) {
    setupStatus = 'in_progress';
  }

  const setupDecisions: string[] = [];
  if (projectSetup.name.trim()) setupDecisions.push(`Project: ${projectSetup.name.trim()} (${projectSetup.targetEnvironment})`);
  if (projectSetup.localWorkspacePath.trim()) setupDecisions.push(`Local path: ${projectSetup.localWorkspacePath.trim()}`);
  if (projectSetup.owner.trim()) setupDecisions.push(`Owner / Team: ${projectSetup.owner.trim()}`);
  if (projectSetup.goals.trim()) setupDecisions.push(`Goal: ${projectSetup.goals.trim()}`);

  const setupEval: StepEvaluation = {
    stepId: 'project_setup',
    title: STEP_DEFINITIONS[0].title,
    shortTitle: STEP_DEFINITIONS[0].shortTitle,
    order: 1,
    status: setupStatus,
    summary:
      setupStatus === 'complete'
        ? `${projectSetup.name} configured for ${projectSetup.targetEnvironment}`
        : setupStatus === 'blocked'
          ? `${setupBlockers.length} blocker(s) on project setup`
          : setupMissing[0] || 'Define project basics and target path',
    decisions: setupDecisions,
    missingInfo: setupMissing,
    blockers: setupBlockers,
    artifacts: [],
    metrics: [
      { label: 'Target', value: projectSetup.targetEnvironment },
      { label: 'Visibility', value: projectSetup.visibility },
    ],
  };

  // 2. Stack and Architecture
  const hasFrontendOrBackend = Boolean(stackArchitecture.frontend.trim() || stackArchitecture.backend.trim());
  const hasDatabaseDecision = stackArchitecture.noDatabaseRequired || stackArchitecture.databases.length > 0;
  const stackMissing: string[] = [];
  if (!hasFrontendOrBackend) stackMissing.push('Select at least a frontend or backend stack');
  if (!stackArchitecture.architecturePattern.trim()) stackMissing.push('Choose an architecture pattern');
  if (!hasDatabaseDecision) stackMissing.push('Configure at least one database (or mark "No database required")');

  const stackBlockers = cleanBlockers(stackArchitecture.blockers);
  const stackStarted = Boolean(
    stackArchitecture.presetId ||
      stackArchitecture.frontend.trim() ||
      stackArchitecture.backend.trim() ||
      stackArchitecture.architecturePattern.trim() ||
      stackArchitecture.databases.length > 0 ||
      stackArchitecture.noDatabaseRequired ||
      stackArchitecture.architectureNotes.trim(),
  );

  let stackStatus: StepStatus = 'not_started';
  if (stackBlockers.length > 0) {
    stackStatus = 'blocked';
  } else if (stackMissing.length === 0) {
    stackStatus = 'complete';
  } else if (stackStarted) {
    stackStatus = 'in_progress';
  }

  const stackDecisions: string[] = [];
  if (stackArchitecture.mode === 'preset' && stackArchitecture.presetId) {
    stackDecisions.push(`Configuration mode: Preset (${stackArchitecture.presetId})`);
  } else if (stackStarted) {
    stackDecisions.push('Configuration mode: Manual custom configuration');
  }
  if (stackArchitecture.frontend.trim()) stackDecisions.push(`Frontend: ${stackArchitecture.frontend} (${stackArchitecture.frontendLanguage || 'N/A'})`);
  if (stackArchitecture.backend.trim()) stackDecisions.push(`Backend: ${stackArchitecture.backend} (${stackArchitecture.backendLanguage || 'N/A'})`);
  if (stackArchitecture.architecturePattern.trim()) stackDecisions.push(`Architecture: ${stackArchitecture.architecturePattern}`);
  if (stackArchitecture.noDatabaseRequired) {
    stackDecisions.push('Databases: None required (Stateless)');
  } else if (stackArchitecture.databases.length > 0) {
    stackDecisions.push(
      `Databases: ${stackArchitecture.databases.map((d) => `${d.engine} [${d.role}]`).join(', ')}`,
    );
  }
  if (stackArchitecture.apiStyle.trim()) stackDecisions.push(`API Style: ${stackArchitecture.apiStyle}`);
  if (stackArchitecture.testingStrategy.trim()) stackDecisions.push(`Testing: ${stackArchitecture.testingStrategy}`);

  const stackEval: StepEvaluation = {
    stepId: 'stack_architecture',
    title: STEP_DEFINITIONS[1].title,
    shortTitle: STEP_DEFINITIONS[1].shortTitle,
    order: 2,
    status: stackStatus,
    summary:
      stackStatus === 'complete'
        ? `${stackArchitecture.architecturePattern} • ${stackArchitecture.databases.length || 0} DB(s)`
        : stackStatus === 'blocked'
          ? `${stackBlockers.length} blocker(s) on stack`
          : stackMissing[0] || 'Configure stack, architecture, and databases',
    decisions: stackDecisions,
    missingInfo: stackMissing,
    blockers: stackBlockers,
    artifacts: [],
    metrics: [
      { label: 'Mode', value: stackArchitecture.mode === 'preset' ? 'Preset' : 'Manual' },
      {
        label: 'Databases',
        value: stackArchitecture.noDatabaseRequired ? 'None' : String(stackArchitecture.databases.length),
      },
    ],
  };

  // 3. Workspace and Git
  const wsMissing: string[] = [];
  const wsBlockers = cleanBlockers(workspaceGit.blockers);

  if (!projectSetup.localWorkspacePath.trim()) {
    wsMissing.push('Set a local workspace path in Project setup before scaffolding');
    wsBlockers.push('Missing local workspace path in Step 1 (Project setup)');
  }
  if (workspaceGit.scaffoldStatus === 'error' && workspaceGit.lastScaffold?.errors?.length) {
    wsBlockers.push(`Last scaffold failed: ${workspaceGit.lastScaffold.errors[0]}`);
  }
  if (workspaceGit.scaffoldStatus !== 'scaffolded') {
    wsMissing.push('Local workspace has not been scaffolded yet');
  }
  if (!workspaceGit.gitRemoteUrl.trim()) {
    wsMissing.push('Git remote repository URL is not set (optional for local-only init, needed for push)');
  }

  const wsStarted = Boolean(
    workspaceGit.scaffoldStatus !== 'not_scaffolded' ||
      workspaceGit.gitRemoteUrl.trim() ||
      workspaceGit.customPaths.length > 0 ||
      workspaceGit.gitInitialized ||
      workspaceGit.gitCommandsCopiedAt,
  );

  let wsStatus: StepStatus = 'not_started';
  if (wsBlockers.length > 0) {
    wsStatus = 'blocked';
  } else if (workspaceGit.scaffoldStatus === 'scaffolded' && (workspaceGit.gitInitialized || workspaceGit.gitCommandsCopiedAt || workspaceGit.gitRemoteUrl.trim())) {
    wsStatus = 'complete';
  } else if (workspaceGit.scaffoldStatus === 'scaffolded') {
    wsStatus = 'complete';
  } else if (wsStarted) {
    wsStatus = 'in_progress';
  }

  const wsDecisions: string[] = [
    `Default branch: ${workspaceGit.defaultBranch || 'main'} (${workspaceGit.commitConvention} commits)`,
    `Previewed structure: ${folderItems.length} paths (${folderItems.filter((f) => f.kind === 'dir').length} folders, ${folderItems.filter((f) => f.kind === 'file').length} files)`,
  ];
  if (workspaceGit.gitRemoteUrl.trim()) wsDecisions.push(`Git remote: ${workspaceGit.gitRemoteUrl.trim()}`);
  if (workspaceGit.lastScaffold) {
    wsDecisions.push(
      `Scaffolded ${workspaceGit.lastScaffold.createdPaths.length} path(s) to ${workspaceGit.lastScaffold.targetPath}`,
    );
  }
  if (workspaceGit.gitInitialized) {
    wsDecisions.push('Git repository initialized locally');
  }

  const wsArtifacts: StepArtifact[] = [
    {
      label: 'Git setup script',
      kind: 'command',
      preview: gitBundle.fullScript,
      meta: `Branch: ${gitBundle.branchName}`,
    },
  ];
  if (workspaceGit.lastScaffold?.createdPaths.length) {
    wsArtifacts.push({
      label: `Scaffolded files (${workspaceGit.lastScaffold.createdPaths.length})`,
      kind: 'file',
      preview: workspaceGit.lastScaffold.createdPaths.join('\n'),
      meta: workspaceGit.lastScaffold.targetPath,
    });
  } else {
    wsArtifacts.push({
      label: `Planned workspace tree (${folderItems.length} paths)`,
      kind: 'file',
      preview: folderItems.map((i) => `${i.path}${i.kind === 'dir' ? '/' : ''}`).join('\n'),
      meta: 'Preview (not scaffolded yet)',
    });
  }

  const wsEval: StepEvaluation = {
    stepId: 'workspace_git',
    title: STEP_DEFINITIONS[2].title,
    shortTitle: STEP_DEFINITIONS[2].shortTitle,
    order: 3,
    status: wsStatus,
    summary:
      wsStatus === 'complete'
        ? `Scaffolded (${workspaceGit.lastScaffold?.createdPaths.length || folderItems.length} paths) & Git ready`
        : wsStatus === 'blocked'
          ? wsBlockers[0]
          : wsMissing[0] || 'Preview folder tree, scaffold workspace, and configure Git',
    decisions: wsDecisions,
    missingInfo: wsMissing,
    blockers: wsBlockers,
    artifacts: wsArtifacts,
    metrics: [
      { label: 'Paths', value: String(folderItems.length) },
      { label: 'Scaffold', value: workspaceGit.scaffoldStatus === 'scaffolded' ? 'Done' : 'Pending' },
    ],
  };

  // 4. Story or Feature
  const storyMissing: string[] = [];
  const storyBlockers = cleanBlockers(storyFeature.blockers);

  if (!activeItem || !activeItem.title.trim()) {
    storyMissing.push('Add a story, feature, or bug fix title');
  }
  if (!activeItem || !activeItem.summary.trim()) {
    storyMissing.push('Describe the problem, user need, or expected behavior');
  }
  const validCriteria = (activeItem?.acceptanceCriteria || []).filter((ac) => ac.text.trim().length > 0);
  if (validCriteria.length === 0) {
    storyMissing.push('Add at least one acceptance criterion');
  }

  const storyStarted = Boolean(
    activeItem &&
      (activeItem.title.trim() ||
        activeItem.summary.trim() ||
        activeItem.impactedAreas.trim() ||
        validCriteria.length > 0),
  );

  let storyStatus: StepStatus = 'not_started';
  if (storyBlockers.length > 0) {
    storyStatus = 'blocked';
  } else if (storyMissing.length === 0) {
    storyStatus = 'complete';
  } else if (storyStarted) {
    storyStatus = 'in_progress';
  }

  const storyDecisions: string[] = [];
  if (activeItem?.title.trim()) {
    storyDecisions.push(`[${activeItem.kind.toUpperCase()} • ${activeItem.priority.toUpperCase()}] ${activeItem.title}`);
  }
  if (activeItem?.summary.trim()) storyDecisions.push(`Summary: ${activeItem.summary.trim()}`);
  if (validCriteria.length > 0) {
    storyDecisions.push(`Acceptance criteria: ${validCriteria.length} defined`);
  }
  if (storyFeature.items.length > 1) {
    storyDecisions.push(`Total work items in project: ${storyFeature.items.length}`);
  }

  const storyEval: StepEvaluation = {
    stepId: 'story_feature',
    title: STEP_DEFINITIONS[3].title,
    shortTitle: STEP_DEFINITIONS[3].shortTitle,
    order: 4,
    status: storyStatus,
    summary:
      storyStatus === 'complete'
        ? `${activeItem?.kind}: ${activeItem?.title} (${validCriteria.length} AC)`
        : storyStatus === 'blocked'
          ? storyBlockers[0]
          : storyMissing[0] || 'Define story, feature, or bug fix and acceptance criteria',
    decisions: storyDecisions,
    missingInfo: storyMissing,
    blockers: storyBlockers,
    artifacts: validCriteria.length
      ? [
          {
            label: `Acceptance criteria (${validCriteria.length})`,
            kind: 'file',
            preview: validCriteria.map((c, idx) => `${idx + 1}. [${c.verified ? 'x' : ' '}] ${c.text}`).join('\n'),
          },
        ]
      : [],
    metrics: [
      { label: 'Work items', value: String(storyFeature.items.length) },
      { label: 'Criteria', value: String(validCriteria.length) },
    ],
  };

  // 5. Prompt (Milestone 1: Prompt Generation)
  const effectivePrompt = (prompt.editedPrompt || prompt.generatedPrompt || '').trim();
  const promptTokenEst = effectivePrompt ? estimateTokens(effectivePrompt).tokens : 0;
  const promptIsStale = Boolean(
    effectivePrompt && prompt.sourceFingerprint && prompt.sourceFingerprint !== currentFingerprint,
  );
  const safetyReport = scanTextForSensitiveData(effectivePrompt);

  const promptMissing: string[] = [];
  const promptBlockers = cleanBlockers(prompt.blockers);

  if (safetyReport.highCount > 0) {
    promptMissing.push(
      `Data Safety alert: ${safetyReport.highCount} high-risk secret(s) detected in prompt — redact before copying or exporting`,
    );
  }

  if (storyStatus === 'not_started') {
    promptMissing.push('Define a story, feature, or bug fix in Step 4 for a targeted coding prompt');
  }
  if (!effectivePrompt) {
    promptMissing.push('Generate the coding prompt from your workflow decisions');
  }
  if (promptIsStale) {
    promptMissing.push('Earlier workflow choices changed after this prompt was generated — regenerate or review');
  }

  let promptStatus: StepStatus = 'not_started';
  if (promptBlockers.length > 0) {
    promptStatus = 'blocked';
  } else if (effectivePrompt && !promptIsStale) {
    promptStatus = 'complete';
  } else if (effectivePrompt && promptIsStale) {
    promptStatus = 'in_progress';
  } else if (prompt.customInstructions.trim() || prompt.drafts.length > 0) {
    promptStatus = 'in_progress';
  }

  const promptDecisions: string[] = [
    `Prompt style: ${prompt.style.replace('_', ' ')}`,
    `Token estimate: ~${promptTokenEst.toLocaleString()} tokens`,
  ];
  if (prompt.isManuallyEdited) promptDecisions.push('Prompt has custom manual edits');
  if (prompt.lastOptimization && prompt.lastOptimization.savedTokens > 0) {
    promptDecisions.push(
      `Token optimizer saved ~${prompt.lastOptimization.savedTokens} tokens (${prompt.lastOptimization.beforeTokens} → ${prompt.lastOptimization.afterTokens}, -${prompt.lastOptimization.savedPct}%)`,
    );
  }
  if (prompt.drafts.length > 0) promptDecisions.push(`Saved drafts: ${prompt.drafts.length}`);
  if (prompt.exports.length > 0) {
    promptDecisions.push(`Template exports: ${prompt.exports.length} (${prompt.exports[0].provider.replace('_', ' ')})`);
  }
  if (prompt.lastCopiedAt) promptDecisions.push('Prompt copied to clipboard');

  const promptArtifacts: StepArtifact[] = [];
  if (effectivePrompt) {
    promptArtifacts.push({
      label: prompt.isManuallyEdited ? 'Coding prompt (edited)' : 'Generated coding prompt',
      kind: 'prompt',
      preview: effectivePrompt,
      meta: `~${promptTokenEst.toLocaleString()} tokens`,
    });
  }
  for (const draft of prompt.drafts.slice(0, 3)) {
    promptArtifacts.push({
      label: `Draft: ${draft.title}`,
      kind: 'draft',
      preview: draft.content.slice(0, 400),
      meta: `~${draft.tokenEstimate} tokens`,
    });
  }
  for (const exp of prompt.exports.slice(0, 3)) {
    promptArtifacts.push({
      label: `Export (${exp.provider.replace('_', ' ')}): ${exp.fileName}`,
      kind: 'export',
      meta: exp.status === 'exported' ? 'Synced to cloud' : 'Downloaded locally',
    });
  }

  const promptEval: StepEvaluation = {
    stepId: 'prompt',
    title: STEP_DEFINITIONS[4].title,
    shortTitle: STEP_DEFINITIONS[4].shortTitle,
    order: 5,
    status: promptStatus,
    milestone: 'prompt_generation',
    summary:
      promptStatus === 'complete'
        ? `Prompt ready (~${promptTokenEst.toLocaleString()} tokens)`
        : promptIsStale
          ? 'Prompt out of sync with updated workflow choices'
          : promptStatus === 'blocked'
            ? promptBlockers[0]
            : 'Generate, edit, and copy your coding prompt',
    decisions: promptDecisions,
    missingInfo: promptMissing,
    blockers: promptBlockers,
    artifacts: promptArtifacts,
    metrics: [
      { label: 'Tokens', value: effectivePrompt ? `~${promptTokenEst.toLocaleString()}` : '0' },
      { label: 'Drafts', value: String(prompt.drafts.length) },
    ],
  };

  // 6. Verify Results (Milestone 2: Implementation Verification — separate from Prompt Generation!)
  // Strict rule: Mark verification complete ONLY when the user explicitly records a passing result.
  const latestRecord = verification.latestRecord || verification.records[0];
  const verifyBlockers = cleanBlockers(verification.blockers);
  const verifyMissing: string[] = [];

  if (!effectivePrompt) {
    verifyMissing.push('Generate the coding prompt in Step 5 before verifying implementation');
  }
  if (!latestRecord) {
    verifyMissing.push('Record an implementation verification result to complete this milestone');
  } else if (latestRecord.outcome === 'failed' || latestRecord.outcome === 'blocked') {
    verifyBlockers.push(
      `Latest verification ${latestRecord.outcome}: ${latestRecord.summary || 'Resolve issues and record a passing result'}`,
    );
  }

  const checkedCriteriaCount = validCriteria.filter((c) => c.verified).length;
  const hasDraftVerificationInput = Boolean(
    verification.draftSummary.trim() ||
      verification.draftTestsRun.trim() ||
      verification.draftEvidenceNotes.trim() ||
      checkedCriteriaCount > 0,
  );

  let verifyStatus: StepStatus = 'not_started';
  if (verifyBlockers.length > 0) {
    verifyStatus = 'blocked';
  } else if (latestRecord && (latestRecord.outcome === 'passed' || latestRecord.outcome === 'passed_with_notes')) {
    verifyStatus = 'complete';
  } else if (hasDraftVerificationInput || verification.records.length > 0) {
    verifyStatus = 'in_progress';
  }

  const verifyDecisions: string[] = [];
  if (latestRecord) {
    verifyDecisions.push(
      `Recorded result: ${latestRecord.outcome.replace(/_/g, ' ').toUpperCase()} (${new Date(latestRecord.recordedAt).toLocaleString()})`,
    );
    if (latestRecord.summary) verifyDecisions.push(`Summary: ${latestRecord.summary}`);
    if (latestRecord.commitOrPrRef) verifyDecisions.push(`Commit / PR: ${latestRecord.commitOrPrRef}`);
    verifyDecisions.push(
      `Criteria verified: ${latestRecord.criteriaPassedCount}/${latestRecord.criteriaTotalCount}`,
    );
  } else {
    verifyDecisions.push('No verification result recorded yet (milestone stays open until recorded)');
    if (validCriteria.length > 0) {
      verifyDecisions.push(`Checklist progress: ${checkedCriteriaCount}/${validCriteria.length} checked`);
    }
  }

  const verifyArtifacts: StepArtifact[] = verification.records.slice(0, 3).map((rec) => ({
    label: `Verification (${rec.outcome.replace(/_/g, ' ')})`,
    kind: 'verification',
    preview: [rec.summary, rec.testsRun ? `Tests: ${rec.testsRun}` : '', rec.evidenceNotes]
      .filter(Boolean)
      .join('\n'),
    meta: `${rec.criteriaPassedCount}/${rec.criteriaTotalCount} AC • ${new Date(rec.recordedAt).toLocaleDateString()}`,
  }));

  const verifyEval: StepEvaluation = {
    stepId: 'verify_results',
    title: STEP_DEFINITIONS[5].title,
    shortTitle: STEP_DEFINITIONS[5].shortTitle,
    order: 6,
    status: verifyStatus,
    milestone: 'implementation_verification',
    summary:
      verifyStatus === 'complete'
        ? `Verified (${latestRecord?.outcome.replace(/_/g, ' ')}) • ${latestRecord?.criteriaPassedCount}/${latestRecord?.criteriaTotalCount} AC`
        : verifyStatus === 'blocked'
          ? verifyBlockers[0]
          : 'Awaiting recorded verification result',
    decisions: verifyDecisions,
    missingInfo: verifyMissing,
    blockers: verifyBlockers,
    artifacts: verifyArtifacts,
    metrics: [
      { label: 'Records', value: String(verification.records.length) },
      {
        label: 'Outcome',
        value: latestRecord ? latestRecord.outcome.replace(/_/g, ' ') : 'Unrecorded',
      },
    ],
  };

  const steps: Record<StepId, StepEvaluation> = {
    project_setup: setupEval,
    stack_architecture: stackEval,
    workspace_git: wsEval,
    story_feature: storyEval,
    prompt: promptEval,
    verify_results: verifyEval,
  };

  const orderedSteps = STEP_DEFINITIONS.map((def) => steps[def.id]);
  const completedCount = orderedSteps.filter((s) => s.status === 'complete').length;
  const totalSteps = orderedSteps.length;

  return {
    steps,
    orderedSteps,
    completedCount,
    totalSteps,
    progressPercent: Math.round((completedCount / totalSteps) * 100),
    hasBlockers: orderedSteps.some((s) => s.status === 'blocked'),
    promptIsStale,
    currentFingerprint,
    milestones: {
      promptGeneration: {
        status: promptStatus,
        completed: promptStatus === 'complete',
        generatedAt: prompt.generatedAt,
        stale: promptIsStale,
        tokenEstimate: promptTokenEst,
      },
      implementationVerification: {
        status: verifyStatus,
        completed: verifyStatus === 'complete',
        outcome: latestRecord?.outcome,
        recordedAt: latestRecord?.recordedAt,
        recordCount: verification.records.length,
      },
    },
  };
}
