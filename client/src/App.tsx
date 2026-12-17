import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  FolderOpen,
  HelpCircle,
  Loader2,
  Lock,
  Map,
  Menu,
  Moon,
  Plus,
  Save,
  Settings,
  Share2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_STACK_CATALOG,
  createEmptyCustomCatalog,
  evaluateWorkflow,
  type AuthUser,
  type CloudProvider,
  type ProjectWorkspace,
  type ScaffoldLog,
  type StackCatalog,
  type StackCatalogCategory,
  type StepId,
  type VerificationOutcome,
  type WorkflowState,
  type WorkspaceTab,
} from '@glider/shared';
import { api, type CloudStatusResponse, type EvaluatedProject } from './api';
import { useTheme } from './theme';
import { AuthScreen } from './components/AuthScreen';
import { ProjectSidebar } from './components/ProjectSidebar';
import { InteractiveWorkflow } from './components/InteractiveWorkflow';
import { WorkflowView } from './components/WorkflowView';
import { HelpGuidePage } from './components/HelpGuidePage';
import { SettingsPage } from './components/SettingsPage';
import { FolderBrowserModal } from './components/FolderBrowserModal';
import { FeedbackModal, type FeedbackTriggerMode } from './components/FeedbackModal';
import { ShareProjectModal } from './components/ShareProjectModal';
import {
  getLocalFolderBinding,
  isBrowserDirectoryPickerSupported,
  pickLocalProjectFolder,
  removeLocalFolderBinding,
  saveLocalFolderBinding,
  scaffoldToBrowserDirectory,
  syncArtifactsToBrowserDirectory,
  type LocalFolderBinding,
  type LocalSyncSummary,
} from './services/localWorkspaceFs';
import gliderLogo from './assets/glider_logo_ai.png';

function triggerDownload(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [projects, setProjects] = useState<EvaluatedProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<CloudStatusResponse | null>(null);
  const [stackCatalog, setStackCatalog] = useState<StackCatalog>(DEFAULT_STACK_CATALOG);
  const [customStackItems, setCustomStackItems] = useState<StackCatalog>(createEmptyCustomCatalog);
  const [loading, setLoading] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] = useState<StackCatalogCategory>('frontendFrameworks');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [toast, setToast] = useState<string | null>(null);

  // New project modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [showNewPathBrowser, setShowNewPathBrowser] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPath, setNewPath] = useState('');
  const [pendingNewFolderBinding, setPendingNewFolderBinding] = useState<LocalFolderBinding | null>(null);

  // Local user-machine folder sync state
  const [serverLocalFsAvailable, setServerLocalFsAvailable] = useState(false);
  const [localFolderBinding, setLocalFolderBinding] = useState<LocalFolderBinding | null>(null);
  const [lastLocalSync, setLastLocalSync] = useState<LocalSyncSummary | null>(null);
  const [syncingLocal, setSyncingLocal] = useState(false);

  // Customer feedback modal (triggered after prompt generation, project completion, or manually)
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackTrigger, setFeedbackTrigger] = useState<FeedbackTriggerMode>('manual');

  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ projectId: string; workflow: WorkflowState } | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  const loadUserWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const [cs, list, cat, fsCap] = await Promise.all([
        api.getCloudStatus(),
        api.listProjects(),
        api.getStackCatalog(),
        api.getFsCapabilities().catch(() => ({ serverLocalFsAvailable: false })),
      ]);
      setCloudStatus(cs);
      setProjects(list.projects);
      setStackCatalog(cat.catalog);
      setCustomStackItems(cat.customItems);
      setServerLocalFsAvailable(fsCap.serverLocalFsAvailable);
      setSelectedId((prev) => {
        if (prev && list.projects.some((p) => p.id === prev)) return prev;
        return list.projects[0]?.id || null;
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to connect to Glider App Studio API');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { user: current } = await api.getMe();
        if (!active) return;
        setUser(current);
        setAuthChecked(true);
        if (current) {
          await loadUserWorkspaceData();
        } else {
          setLoading(false);
        }
      } catch {
        if (!active) return;
        setAuthChecked(true);
        setLoading(false);
      }
    })();

    const params = new URLSearchParams(window.location.search);
    const connected = params.get('cloudConnected');
    if (connected) {
      notify(`Connected ${connected.replace('_', ' ')} OAuth successfully!`);
      window.history.replaceState({}, '', window.location.pathname);
    }
    return () => {
      active = false;
    };
  }, [loadUserWorkspaceData, notify]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedId) || null,
    [projects, selectedId],
  );

  // Load persisted browser local folder handle for the selected project (stays on user's machine)
  useEffect(() => {
    let active = true;
    setLastLocalSync(null);
    if (!selectedId) {
      setLocalFolderBinding(null);
      return;
    }
    void getLocalFolderBinding(selectedId).then((binding) => {
      if (active) setLocalFolderBinding(binding);
    });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const localBindingRef = useRef<LocalFolderBinding | null>(null);
  useEffect(() => {
    localBindingRef.current = localFolderBinding;
  }, [localFolderBinding]);

  const syncProjectToBrowserFolderQuietly = useCallback(
    async (project: ProjectWorkspace, extraExports?: { fileName: string; content: string }[]) => {
      const binding = localBindingRef.current;
      if (!binding || binding.projectId !== project.id) return null;
      const summary = await syncArtifactsToBrowserDirectory(binding.handle, project, {
        requestPermission: false,
        extraExports,
      });
      if (summary.synced) {
        setLastLocalSync(summary);
      }
      return summary;
    },
    [],
  );

  useEffect(() => {
    const projectName = activeProject?.workflow.projectSetup.name.trim();
    if (showSettings) {
      document.title = 'Settings — Glider App Studio';
    } else if (showHelp) {
      document.title = 'Help & Guide — Glider App Studio';
    } else if (projectName) {
      document.title = `${projectName} — Glider App Studio`;
    } else {
      document.title = 'Glider App Studio — From idea to application';
    }
  }, [activeProject, showHelp, showSettings]);

  const flushSave = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending) return;
    pendingSaveRef.current = null;
    setSaveState('saving');
    try {
      const { project: saved } = await api.saveWorkflow(pending.projectId, pending.workflow);
      setProjects((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      setSaveState('saved');
      void syncProjectToBrowserFolderQuietly(saved);
    } catch (err) {
      setSaveState('error');
      notify(err instanceof Error ? err.message : 'Failed to save workflow');
    }
  }, [notify, syncProjectToBrowserFolderQuietly]);

  const scheduleSave = useCallback(
    (projectId: string, workflow: WorkflowState, immediate = false) => {
      pendingSaveRef.current = { projectId, workflow };
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        void flushSave();
      } else {
        setSaveState('saving');
        saveTimerRef.current = window.setTimeout(() => {
          void flushSave();
        }, 450);
      }
    },
    [flushSave],
  );

  const updateActiveWorkflow = useCallback(
    (updater: (prev: WorkflowState) => WorkflowState, immediate = false) => {
      if (!selectedId) return;
      let nextWorkflow: WorkflowState | null = null;
      setProjects((prev) =>
        prev.map((proj) => {
          if (proj.id !== selectedId) return proj;
          const updatedWf = updater(proj.workflow);
          nextWorkflow = updatedWf;
          const updatedProj = {
            ...proj,
            updatedAt: new Date().toISOString(),
            workflow: updatedWf,
          };
          return {
            ...updatedProj,
            evaluation: evaluateWorkflow(updatedProj),
          };
        }),
      );
      if (nextWorkflow) {
        scheduleSave(selectedId, nextWorkflow, immediate);
      }
    },
    [selectedId, scheduleSave],
  );

  const handleSelectProject = async (id: string) => {
    await flushSave();
    setSelectedId(id);
    setShowHelp(false);
    setShowSettings(false);
  };

  const handleSwitchTab = (tab: WorkspaceTab) => {
    setShowHelp(false);
    setShowSettings(false);
    updateActiveWorkflow((prev) => ({ ...prev, activeTab: tab }), true);
  };

  const handleSelectStep = (stepId: StepId) => {
    updateActiveWorkflow((prev) => ({ ...prev, currentStepId: stepId }), true);
  };

  const handleOpenStepFromMap = (stepId: StepId) => {
    setShowHelp(false);
    setShowSettings(false);
    updateActiveWorkflow(
      (prev) => ({
        ...prev,
        activeTab: 'interactive',
        currentStepId: stepId,
      }),
      true,
    );
  };

  const handleOpenSettings = (category?: StackCatalogCategory) => {
    if (category) setSettingsCategory(category);
    setShowHelp(false);
    setShowSettings(true);
  };

  const handleAddCatalogItem = async (category: StackCatalogCategory, value: string) => {
    const updated = await api.addStackCatalogItem(category, value);
    setStackCatalog(updated.catalog);
    setCustomStackItems(updated.customItems);
    notify(`Added "${value}" to stack catalog`);
  };

  const handleRemoveCatalogItem = async (category: StackCatalogCategory, value: string) => {
    const updated = await api.removeStackCatalogItem(category, value);
    setStackCatalog(updated.catalog);
    setCustomStackItems(updated.customItems);
    notify(`Removed "${value}" from stack catalog`);
  };

  const handleResetCatalogCategory = async (category: StackCatalogCategory) => {
    const updated = await api.resetStackCatalog(category);
    setStackCatalog(updated.catalog);
    setCustomStackItems(updated.customItems);
    notify('Reset custom items for this category');
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await flushSave();
      const { project } = await api.createProject({
        name: newName.trim() || 'New Project',
        localWorkspacePath: newPath.trim() || pendingNewFolderBinding?.folderName || '',
      });
      if (pendingNewFolderBinding) {
        const bound: LocalFolderBinding = {
          ...pendingNewFolderBinding,
          projectId: project.id,
        };
        await saveLocalFolderBinding(bound);
        setLocalFolderBinding(bound);
        const synced = await syncArtifactsToBrowserDirectory(bound.handle, project, {
          requestPermission: true,
        });
        if (synced.synced) setLastLocalSync(synced);
      }
      setProjects((prev) => [project, ...prev]);
      setSelectedId(project.id);
      setShowHelp(false);
      setNewName('');
      setNewPath('');
      setPendingNewFolderBinding(null);
      setShowNewModal(false);
      notify(`Created "${project.workflow.projectSetup.name}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create project');
    }
  };

  const handleImportTemplate = async (importedWorkflow: WorkflowState) => {
    try {
      await flushSave();
      const { project } = await api.createProject({
        name: importedWorkflow.projectSetup.name || 'Imported Project',
        workflow: importedWorkflow,
      });
      setProjects((prev) => [project, ...prev]);
      setSelectedId(project.id);
      setShowHelp(false);
      notify(`Imported template "${project.workflow.projectSetup.name}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to import template');
    }
  };

  const handleDeleteProject = async (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!window.confirm(`Delete project "${target?.workflow.projectSetup.name || 'Untitled'}"?`)) return;
    try {
      await api.deleteProject(id);
      await removeLocalFolderBinding(id);
      setProjects((prev) => {
        const remaining = prev.filter((p) => p.id !== id);
        if (selectedId === id) {
          setSelectedId(remaining[0]?.id || null);
        }
        return remaining;
      });
      notify('Project deleted');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete project');
    }
  };

  const handleConnectLocalFolder = async () => {
    if (!activeProject) return;
    try {
      const binding = await pickLocalProjectFolder(activeProject.id);
      if (!binding) return;
      setLocalFolderBinding(binding);
      if (!activeProject.workflow.projectSetup.localWorkspacePath.trim()) {
        updateActiveWorkflow(
          (prev) => ({
            ...prev,
            projectSetup: { ...prev.projectSetup, localWorkspacePath: binding.folderName },
          }),
          true,
        );
      }
      setSyncingLocal(true);
      const summary = await syncArtifactsToBrowserDirectory(binding.handle, activeProject, {
        requestPermission: true,
      });
      if (summary.synced) {
        setLastLocalSync(summary);
        notify(`Connected "${binding.folderName}" & synced ${summary.writtenPaths.length} project file(s) locally`);
      } else if (summary.errors.length > 0) {
        notify(summary.errors[0]);
      } else {
        notify(`Connected local folder "${binding.folderName}" on your machine`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not connect local folder');
    } finally {
      setSyncingLocal(false);
    }
  };

  const handleDisconnectLocalFolder = async () => {
    if (!activeProject) return;
    await removeLocalFolderBinding(activeProject.id);
    setLocalFolderBinding(null);
    setLastLocalSync(null);
    notify('Disconnected browser local folder binding');
  };

  const handleSyncLocalFiles = async () => {
    if (!activeProject) return;
    await flushSave();
    setSyncingLocal(true);
    try {
      if (localFolderBinding && localFolderBinding.projectId === activeProject.id) {
        const summary = await syncArtifactsToBrowserDirectory(localFolderBinding.handle, activeProject, {
          requestPermission: true,
        });
        if (summary.synced) {
          setLastLocalSync(summary);
          notify(`Synced ${summary.writtenPaths.length} project file(s) into "${summary.targetLabel}/.glider/"`);
        } else {
          notify(summary.errors[0] || 'Could not sync files to local folder');
        }
        return;
      }

      if (serverLocalFsAvailable && activeProject.workflow.projectSetup.localWorkspacePath.trim()) {
        const { localSync } = await api.syncProjectLocal(activeProject.id);
        setLastLocalSync({
          synced: localSync.synced,
          targetLabel: localSync.targetPath,
          writtenPaths: localSync.writtenPaths,
          errors: localSync.errors,
          syncedAt: localSync.syncedAt,
        });
        notify(`Synced ${localSync.writtenPaths.length} project file(s) into "${localSync.targetPath}\\.glider\\"`);
        return;
      }

      if (isBrowserDirectoryPickerSupported()) {
        await handleConnectLocalFolder();
        return;
      }

      notify('Set a local workspace path in Step 1 or connect a local folder on your machine first.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to sync project files locally');
    } finally {
      setSyncingLocal(false);
    }
  };

  const handleScaffold = async (options: { dryRun: boolean; overwrite: boolean }): Promise<ScaffoldLog | null> => {
    if (!activeProject) return null;
    await flushSave();
    try {
      // 1. Prefer direct user-machine browser folder handle whenever connected (or when remote)
      let binding = localFolderBinding && localFolderBinding.projectId === activeProject.id ? localFolderBinding : null;
      if (!binding && !serverLocalFsAvailable && isBrowserDirectoryPickerSupported()) {
        binding = await pickLocalProjectFolder(activeProject.id);
        if (!binding) return null;
        setLocalFolderBinding(binding);
      }

      if (binding) {
        const log = await scaffoldToBrowserDirectory(binding.handle, activeProject.workflow, options);
        if (!options.dryRun) {
          const nextWorkflow: WorkflowState = {
            ...activeProject.workflow,
            projectSetup: activeProject.workflow.projectSetup.localWorkspacePath.trim()
              ? activeProject.workflow.projectSetup
              : { ...activeProject.workflow.projectSetup, localWorkspacePath: binding.folderName },
            workspaceGit: {
              ...activeProject.workflow.workspaceGit,
              scaffoldStatus: log.errors.length > 0 ? 'error' : 'scaffolded',
              lastScaffold: log,
            },
          };
          const { project: saved } = await api.saveWorkflow(activeProject.id, nextWorkflow);
          setProjects((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
          const syncSummary = await syncArtifactsToBrowserDirectory(binding.handle, saved, {
            requestPermission: false,
          });
          if (syncSummary.synced) setLastLocalSync(syncSummary);
        }
        notify(
          options.dryRun
            ? `Dry-run complete: ${log.createdPaths.length} paths would be created in "${binding.folderName}"`
            : log.errors.length > 0
              ? `Scaffold finished with ${log.errors.length} error(s)`
              : `Scaffolded ${log.createdPaths.length} paths + .glider files directly on your PC`,
        );
        return log;
      }

      // 2. Localhost server-side scaffolding (same machine as user)
      const res = await api.scaffoldWorkspace(activeProject.id, options);
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      if (res.localSync?.synced) {
        setLastLocalSync({
          synced: true,
          targetLabel: res.localSync.targetPath,
          writtenPaths: res.localSync.writtenPaths,
          errors: res.localSync.errors,
          syncedAt: res.localSync.syncedAt,
        });
      }
      notify(
        options.dryRun
          ? `Dry-run complete: ${res.scaffoldLog.createdPaths.length} paths would be created`
          : res.scaffoldLog.errors.length > 0
            ? `Scaffold finished with ${res.scaffoldLog.errors.length} error(s)`
            : `Scaffolded ${res.scaffoldLog.createdPaths.length} paths + .glider project files locally`,
      );
      return res.scaffoldLog;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Scaffold failed');
      return null;
    }
  };

  const handleInitGit = async () => {
    if (!activeProject) return;
    await flushSave();
    try {
      const res = await api.initGit(activeProject.id);
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      notify(res.output || 'Initialized Git repository');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Git init failed');
    }
  };

  const handleSaveDraft = async (title: string, content: string) => {
    if (!activeProject) return;
    await flushSave();
    try {
      const res = await api.saveDraft(activeProject.id, { title, content });
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      void syncProjectToBrowserFolderQuietly(res.project);
      notify(`Saved draft "${title}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save draft');
    }
  };

  const handleDeleteDraft = async (draftId: string) => {
    if (!activeProject) return;
    await flushSave();
    try {
      const res = await api.deleteDraft(activeProject.id, draftId);
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      void syncProjectToBrowserFolderQuietly(res.project);
      notify('Draft deleted');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete draft');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      await flushSave();
      const backup = await api.getFullBackup(false);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerDownload(
        `glider-workspace-backup-${stamp}.json`,
        JSON.stringify(backup, null, 2),
        'application/json',
      );
      notify(`Downloaded workspace backup (${backup.projectCount} project${backup.projectCount === 1 ? '' : 's'})`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to download backup');
    }
  };

  const handleRestoreBackup = async (incomingProjects: ProjectWorkspace[]) => {
    try {
      await flushSave();
      const res = await api.restoreBackup(incomingProjects, false);
      setProjects(res.projects);
      if (!selectedId && res.projects[0]) setSelectedId(res.projects[0].id);
      setShowHelp(false);
      notify(
        `Restored ${res.restored.createdCount} project(s) safely without overwriting existing workspaces`,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to restore backup');
    }
  };

  const handleExportTemplate = async (payload: {
    provider: CloudProvider;
    format: 'json' | 'markdown';
    accessToken?: string;
    sanitize?: boolean;
  }) => {
    if (!activeProject) return;
    await flushSave();
    try {
      const res = await api.exportTemplate(activeProject.id, payload);
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      const browserSynced = await syncProjectToBrowserFolderQuietly(res.project, [
        { fileName: res.exportRecord.fileName, content: res.content },
      ]);
      const savedInProjectFolder = Boolean(browserSynced?.synced || res.localExportSavedPath);
      if (res.exportRecord.status === 'downloaded_fallback' && !savedInProjectFolder) {
        triggerDownload(res.exportRecord.fileName, res.content, res.mimeType);
      }
      if (browserSynced?.synced) {
        notify(`Exported ${res.exportRecord.fileName} into "${browserSynced.targetLabel}/.glider/exports/"`);
      } else if (res.localExportSavedPath) {
        notify(`Exported ${res.exportRecord.fileName} into ${res.localExportSavedPath}`);
      } else {
        notify(res.exportRecord.message || `Exported ${res.exportRecord.fileName}`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Template export failed');
    }
  };

  const openFeedbackModal = useCallback((mode: FeedbackTriggerMode, delayMs = 0) => {
    const launch = () => {
      setFeedbackTrigger(mode);
      setFeedbackOpen(true);
    };
    if (delayMs > 0) {
      window.setTimeout(launch, delayMs);
    } else {
      launch();
    }
  }, []);

  const handleRecordVerification = async (payload: {
    outcome: VerificationOutcome;
    summary: string;
    testsRun: string;
    evidenceNotes: string;
    commitOrPrRef: string;
    verifiedBy: string;
  }) => {
    if (!activeProject) return;
    await flushSave();
    try {
      const res = await api.recordVerification(activeProject.id, payload);
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      void syncProjectToBrowserFolderQuietly(res.project);
      const completed = payload.outcome === 'passed' || payload.outcome === 'passed_with_notes';
      notify(
        completed
          ? 'Verification result recorded — Verify results marked Complete!'
          : `Verification result recorded (${payload.outcome}) — step marked Blocked`,
      );
      if (completed) {
        openFeedbackModal('project_completed', 650);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to record verification');
    }
  };

  const handleAuthenticated = async (signedInUser: AuthUser) => {
    setUser(signedInUser);
    setShowHelp(false);
    setShowSettings(false);
    await loadUserWorkspaceData();
    notify(`Welcome, ${signedInUser.name}! Your private workspace is ready.`);
  };

  const handleLogout = async () => {
    await flushSave();
    await api.logout().catch(() => {});
    setUser(null);
    setProjects([]);
    setSelectedId(null);
    setShowHelp(false);
    setShowSettings(false);
    setShowShareModal(false);
  };

  const handleShareProject = async (email: string, role: 'viewer' | 'editor') => {
    if (!activeProject) return;
    const { project: updated } = await api.shareProject(activeProject.id, email, role);
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    notify(`Shared project with ${email} (${role})`);
  };

  const handleUnshareProject = async (email: string) => {
    if (!activeProject) return;
    const { project: updated } = await api.unshareProject(activeProject.id, email);
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    notify(`Removed share access for ${email}`);
  };

  const activeTab: WorkspaceTab = activeProject?.workflow.activeTab || 'interactive';

  if (!authChecked) {
    return (
      <div className="flex h-dvh w-full items-center justify-center gap-2 bg-white text-sm text-slate-700 dark:bg-slate-950 dark:text-slate-300">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
        Loading Glider App Studio...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-700 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main workspace
      </a>

      <ProjectSidebar
        user={user}
        projects={projects}
        selectedId={selectedId}
        showHelp={showHelp}
        showSettings={showSettings}
        theme={theme}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelect={(id) => {
          setMobileSidebarOpen(false);
          void handleSelectProject(id);
        }}
        onOpenNewModal={() => {
          setMobileSidebarOpen(false);
          setShowNewModal(true);
        }}
        onImportTemplate={(wf) => {
          setMobileSidebarOpen(false);
          void handleImportTemplate(wf);
        }}
        onRestoreBackup={(list) => {
          setMobileSidebarOpen(false);
          void handleRestoreBackup(list);
        }}
        onDownloadBackup={() => {
          setMobileSidebarOpen(false);
          void handleDownloadBackup();
        }}
        onDelete={handleDeleteProject}
        onToggleHelp={() => {
          setMobileSidebarOpen(false);
          setShowSettings(false);
          setShowHelp((v) => !v);
        }}
        onToggleSettings={() => {
          setMobileSidebarOpen(false);
          setShowHelp(false);
          setShowSettings((v) => !v);
        }}
        onOpenFeedback={() => {
          setMobileSidebarOpen(false);
          openFeedbackModal('manual');
        }}
        onToggleTheme={toggleTheme}
        onLogout={() => {
          setMobileSidebarOpen(false);
          void handleLogout();
        }}
      />

      {/* Main Workspace Area */}
      <main id="main-workspace" className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white dark:bg-slate-950">
        {/* Mobile & Tablet Top App Bar (< lg) */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open projects and menu"
              aria-expanded={mobileSidebarOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700">
              <img src={gliderLogo} alt="Glider App Studio logo" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                {showSettings
                  ? 'Settings'
                  : showHelp
                    ? 'Help & Guide'
                    : activeProject?.workflow.projectSetup.name.trim() || 'Glider App Studio'}
              </div>
              <div className="truncate text-[10px] font-medium text-slate-600 dark:text-slate-300">
                Glider App Studio
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {activeProject && !showHelp && !showSettings && (
              <button
                type="button"
                onClick={() => void flushSave()}
                aria-label="Save workflow"
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                {saveState === 'saving' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                ) : saveState === 'saved' ? (
                  <Cloud className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                )}
                <span className="hidden xs:inline sm:inline">
                  {saveState === 'saving' ? 'Saving' : saveState === 'saved' ? 'Synced' : 'Save'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to White mode' : 'Switch to Dark mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-700" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            Loading Glider App Studio...
          </div>
        ) : showSettings ? (
          <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5 lg:px-6 lg:py-6">
            <SettingsPage
              key={settingsCategory}
              catalog={stackCatalog}
              customItems={customStackItems}
              initialCategory={settingsCategory}
              hasActiveProject={Boolean(activeProject)}
              activeProjectName={activeProject?.workflow.projectSetup.name.trim() || undefined}
              onAddItem={handleAddCatalogItem}
              onRemoveItem={handleRemoveCatalogItem}
              onResetCategory={handleResetCatalogCategory}
              onBackToWorkspace={() => setShowSettings(false)}
              onOpenStackStep={() => handleOpenStepFromMap('stack_architecture')}
            />
          </div>
        ) : showHelp ? (
          <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5 lg:px-6 lg:py-6">
            <HelpGuidePage
              hasActiveProject={Boolean(activeProject)}
              activeProjectName={activeProject?.workflow.projectSetup.name.trim() || undefined}
              theme={theme}
              onSetTheme={setTheme}
              onBackToWorkspace={() => setShowHelp(false)}
              onJumpToStep={handleOpenStepFromMap}
              onOpenWorkflowView={() => handleSwitchTab('workflow_view')}
            />
          </div>
        ) : !activeProject ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700">
              <img src={gliderLogo} alt="Glider App Studio logo" className="h-full w-full object-contain" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Glider App Studio</h2>
              <p className="mt-0.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                From idea to application
              </p>
              <p className="mt-1.5 max-w-md text-xs text-slate-700 dark:text-slate-300">
                Create a new project to start building with Prompt Builder, Blueprints, and Workflows.
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-full border border-indigo-300 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
                  Prompt Builder
                </span>
                <span className="rounded-full border border-indigo-300 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
                  Blueprints
                </span>
                <span className="rounded-full border border-indigo-300 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
                  Workflows
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create First Project
            </button>
          </div>
        ) : (
          <>
            {/* Top Workspace Header with Two Synchronized Tabs, Milestone Pills & Theme Toggle */}
            <header className="shrink-0 border-b border-slate-200 bg-white/95 px-3 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:px-5 lg:px-6 lg:py-3.5">
              <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                      {activeProject.workflow.projectSetup.name.trim() || 'Untitled Project'}
                    </h2>
                    <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {activeProject.evaluation.completedCount}/{activeProject.evaluation.totalSteps} complete
                    </span>
                    {(activeProject.sharedWith?.length || 0) > 0 || activeProject.accessRole !== 'owner' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400 bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-900 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200">
                        <Users className="h-3 w-3" aria-hidden="true" />
                        {activeProject.accessRole === 'owner'
                          ? `Shared (${activeProject.sharedWith?.length})`
                          : `Shared (${activeProject.accessRole})`}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        Private
                      </span>
                    )}
                  </div>

                  {/* Separate Milestone Indicators */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] sm:gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                        activeProject.evaluation.milestones.promptGeneration.completed
                          ? 'border-indigo-400 bg-indigo-100 text-indigo-900 dark:border-indigo-500/50 dark:bg-indigo-500/20 dark:text-indigo-200'
                          : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Prompt:{' '}
                      {activeProject.evaluation.milestones.promptGeneration.completed ? 'Complete' : 'Pending'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                        activeProject.evaluation.milestones.implementationVerification.completed
                          ? 'border-emerald-500 bg-emerald-100 text-emerald-950 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200'
                          : activeProject.evaluation.milestones.implementationVerification.status === 'blocked'
                            ? 'border-rose-500 bg-rose-100 text-rose-950 dark:border-rose-500/50 dark:bg-rose-500/20 dark:text-rose-200'
                            : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      Verification:{' '}
                      {activeProject.evaluation.milestones.implementationVerification.completed
                        ? 'Complete'
                        : activeProject.evaluation.milestones.implementationVerification.status === 'blocked'
                          ? 'Blocked'
                          : 'Awaiting Result'}
                    </span>
                  </div>
                </div>

                {/* Dual Tab Switcher + Save Sync + Theme + Help */}
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="tablist"
                    aria-label="Project workspace views"
                    className="inline-flex w-full rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900 sm:w-auto"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'interactive'}
                      onClick={() => handleSwitchTab('interactive')}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:flex-initial sm:gap-2 sm:px-3.5 cursor-pointer ${
                        activeTab === 'interactive'
                          ? 'bg-indigo-700 text-white shadow-xs dark:bg-indigo-600'
                          : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      <Sliders className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Interactive Workflow</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'workflow_view'}
                      onClick={() => handleSwitchTab('workflow_view')}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:flex-initial sm:gap-2 sm:px-3.5 cursor-pointer ${
                        activeTab === 'workflow_view'
                          ? 'bg-indigo-700 text-white shadow-xs dark:bg-indigo-600'
                          : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      <Map className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Workflow View</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setShowShareModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-600 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-400/60 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30 sm:px-3 sm:py-2 cursor-pointer"
                      title="Share project (Team & Enterprise editions)"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Share
                    </button>

                    <button
                      type="button"
                      onClick={() => void flushSave()}
                      aria-live="polite"
                      className="hidden items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-slate-500 hover:text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:text-white lg:inline-flex cursor-pointer"
                      title="Save workflow progress now"
                    >
                      {saveState === 'saving' ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                          Saving...
                        </>
                      ) : saveState === 'saved' ? (
                        <>
                          <Cloud className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                          Synced
                        </>
                      ) : (
                        <>
                          <Save className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                          Save
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={toggleTheme}
                      aria-label={theme === 'dark' ? 'Switch to White mode' : 'Switch to Dark mode'}
                      aria-pressed={theme === 'light'}
                      className="hidden items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-white lg:inline-flex cursor-pointer"
                      title="Toggle Dark / White WCAG theme"
                    >
                      {theme === 'dark' ? (
                        <>
                          <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                          White
                        </>
                      ) : (
                        <>
                          <Moon className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
                          Dark
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenSettings('frontendFrameworks')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-200 sm:px-3 sm:py-2 cursor-pointer"
                      title="Manage predefined & custom stack/architecture lists"
                    >
                      <Settings className="h-3.5 w-3.5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                      Settings
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowSettings(false);
                        setShowHelp(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-200 sm:px-3 sm:py-2 cursor-pointer"
                      title="Open Workflow Help & Guide"
                    >
                      <HelpCircle className="h-3.5 w-3.5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                      Help
                    </button>
                  </div>
                </div>
              </div>
            </header>

            {/* Tab Content Canvas */}
            <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5 lg:px-6 lg:py-6">
              {activeTab === 'interactive' ? (
                <InteractiveWorkflow
                  project={activeProject}
                  workflow={activeProject.workflow}
                  evaluation={activeProject.evaluation}
                  cloudStatus={cloudStatus}
                  stackCatalog={stackCatalog}
                  serverLocalFsAvailable={serverLocalFsAvailable}
                  localFolderBinding={localFolderBinding}
                  lastLocalSync={lastLocalSync}
                  syncingLocal={syncingLocal}
                  onUpdateWorkflow={updateActiveWorkflow}
                  onSelectStep={handleSelectStep}
                  onOpenSettings={handleOpenSettings}
                  onScaffold={handleScaffold}
                  onInitGit={handleInitGit}
                  onConnectLocalFolder={handleConnectLocalFolder}
                  onDisconnectLocalFolder={handleDisconnectLocalFolder}
                  onSyncLocalFiles={handleSyncLocalFiles}
                  onSaveDraft={handleSaveDraft}
                  onDeleteDraft={handleDeleteDraft}
                  onExportTemplate={handleExportTemplate}
                  onRecordVerification={handleRecordVerification}
                  onPromptGenerated={() => openFeedbackModal('prompt_generated', 800)}
                  onNotify={notify}
                />
              ) : (
                <WorkflowView
                  workflow={activeProject.workflow}
                  evaluation={activeProject.evaluation}
                  onOpenStep={handleOpenStepFromMap}
                  onNotify={notify}
                />
              )}

              <footer className="mx-auto mt-4 max-w-6xl border-t border-slate-200 pt-4 pb-2 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                <strong className="font-semibold text-slate-800 dark:text-slate-200">Glider App Studio</strong> — From
                idea to application &bull; A product of{' '}
                <strong className="font-semibold text-slate-800 dark:text-slate-200">Nexawaretech LLC</strong>{' '}
                &bull; &copy; {new Date().getFullYear()} Nexawaretech LLC. All rights reserved.
              </footer>
            </div>
          </>
        )}
      </main>

      {/* New Project Modal */}
      {showNewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-project-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-300 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-6">
            <div className="flex items-center justify-between">
              <h3 id="new-project-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Create New Project Workspace
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="new-project-name"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
                >
                  Project Name
                </label>
                <input
                  id="new-project-name"
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Customer Billing Service"
                  className="mt-1.5 w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
                />
              </div>
              <div>
                <label
                  htmlFor="new-project-path"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
                >
                  Local Workspace Path (Optional — editable in Step 1)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="new-project-path"
                    type="text"
                    value={newPath}
                    onChange={(e) => setNewPath(e.target.value)}
                    placeholder="C:\WorkSpace\Nexaware\customer-billing-service"
                    className="flex-1 rounded-xl border border-slate-400 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (serverLocalFsAvailable) {
                        setShowNewPathBrowser(true);
                      } else if (isBrowserDirectoryPickerSupported()) {
                        try {
                          const picked = await pickLocalProjectFolder();
                          if (picked) {
                            setPendingNewFolderBinding(picked);
                            if (!newPath.trim()) setNewPath(picked.folderName);
                          }
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Could not open local folder picker');
                        }
                      } else {
                        notify('Enter your desired local workspace path; files will stay on your machine.');
                      }
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-indigo-600 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-400/60 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30 cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Browse
                  </button>
                </div>
                {pendingNewFolderBinding && (
                  <p className="mt-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    Connected local folder on your PC: <code className="font-mono">{pendingNewFolderBinding.folderName}</code>
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-xl border border-slate-400 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <FolderBrowserModal
        open={showNewPathBrowser}
        initialPath={newPath}
        onClose={() => setShowNewPathBrowser(false)}
        onSelect={(selected) => setNewPath(selected)}
      />

      <FeedbackModal
        open={feedbackOpen}
        trigger={feedbackTrigger}
        projectId={activeProject?.id}
        projectName={activeProject?.workflow.projectSetup.name.trim() || undefined}
        defaultSenderName={user.name || activeProject?.workflow.projectSetup.owner.trim() || ''}
        defaultSenderEmail={user.email}
        onClose={() => setFeedbackOpen(false)}
        onSubmitted={(stars) => notify(`Thank you! Submitted ${stars}/5 feedback.`)}
      />

      {activeProject && (
        <ShareProjectModal
          open={showShareModal}
          user={user}
          project={activeProject}
          onClose={() => setShowShareModal(false)}
          onShare={handleShareProject}
          onUnshare={handleUnshareProject}
          onNotify={notify}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 bottom-4 z-50 flex items-center gap-2 rounded-xl border border-indigo-400 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 shadow-xl dark:border-indigo-400/50 dark:bg-slate-900 dark:text-slate-100 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:max-w-md"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
