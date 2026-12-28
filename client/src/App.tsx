import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  FolderOpen,
  Loader2,
  Map,
  Save,
  Share2,
  Sliders,
  X,
} from 'lucide-react';
import {
  DEFAULT_STACK_CATALOG,
  createEmptyCustomCatalog,
  createWorkItem,
  estimateTokens,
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
import { api, type AiRequestOverride, type AiStatusResponse, type CloudStatusResponse, type EvaluatedProject } from './api';
import { useTheme } from './theme';
import { type AppRouteId } from './design-system/entitlements';
import { PRODUCT_NAME } from './design-system/tokens';
import { AuthScreen } from './components/AuthScreen';
import { HomeMenuPage } from './components/HomeMenuPage';
import { OpenProjectPage } from './components/OpenProjectPage';
import { InteractiveWorkflow } from './components/InteractiveWorkflow';
import { WorkflowView } from './components/WorkflowView';
import { ModuleWorkspaceView } from './components/ModuleWorkspaceView';
import { FolderBrowserModal } from './components/FolderBrowserModal';
import { FeedbackModal, type FeedbackTriggerMode } from './components/FeedbackModal';
import { ShareProjectModal } from './components/ShareProjectModal';
import type { AiEnginePreferences, SettingsCategoryId } from './components/SettingsPage';
import { PromptThemeProvider } from './features/prompt-editor/hooks/usePromptTheme';
import {
  AppShell,
  CommandPalette,
  ConfirmationDialog,
  LoadingSkeleton,
  PageHeader,
  StatusIndicator,
  type AppNotification,
} from './components/ui';
import {
  getLocalFolderBinding,
  isBrowserDirectoryPickerSupported,
  pickLocalProjectFolder,
  removeLocalFolderBinding,
  saveLocalFolderBinding,
  scaffoldToBrowserDirectory,
  syncArtifactsToBrowserDirectory,
  type BrowserDirectoryHandle,
  type LocalFolderBinding,
  type LocalSyncSummary,
} from './services/localWorkspaceFs';

// Lazy-loaded heavy modules (Section 19: Performance)
const SettingsPage = lazy(() =>
  import('./components/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const HelpGuidePage = lazy(() =>
  import('./components/HelpGuidePage').then((m) => ({ default: m.HelpGuidePage })),
);
const ReverseEngineeringPage = lazy(() =>
  import('./components/ReverseEngineeringPage').then((m) => ({ default: m.ReverseEngineeringPage })),
);
const StandalonePromptOptimizerPage = lazy(() =>
  import('./components/StandalonePromptOptimizerPage').then((m) => ({
    default: m.StandalonePromptOptimizerPage,
  })),
);
const ProjectTransformationPage = lazy(() =>
  import('./components/ProjectTransformationPage').then((m) => ({
    default: m.ProjectTransformationPage,
  })),
);

const SIDEBAR_COLLAPSED_KEY = 'glider-sidebar-collapsed';
const CONTEXT_PANEL_KEY = 'glider-context-panel-open';
const AI_PREFS_KEY = 'glider-ai-engine-prefs';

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

function loadBoolStorage(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function loadAiPrefs(): AiEnginePreferences {
  const defaults: AiEnginePreferences = {
    executionMode: 'local_ai',
    defaultModel: 'gpt-4o',
    localEndpoint: '',
    localModel: '',
    cloudProvider: 'openai',
  };
  try {
    const raw = window.localStorage.getItem(AI_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AiEnginePreferences>;
    return {
      executionMode:
        parsed.executionMode === 'static' ||
        parsed.executionMode === 'external_ai' ||
        parsed.executionMode === 'local_ai' ||
        parsed.executionMode === 'cloud_ai'
          ? parsed.executionMode
          : defaults.executionMode,
      defaultModel: parsed.defaultModel || defaults.defaultModel,
      localEndpoint: typeof parsed.localEndpoint === 'string' && parsed.localEndpoint !== 'http://127.0.0.1:11434/v1'
        ? parsed.localEndpoint
        : '',
      localModel: typeof parsed.localModel === 'string' ? parsed.localModel : '',
      cloudProvider: parsed.cloudProvider || defaults.cloudProvider,
    };
  } catch {
    return defaults;
  }
}

function stepIdToRoute(stepId: StepId, stackSub: 'tech_stack' | 'architecture'): AppRouteId {
  switch (stepId) {
    case 'project_setup':
      return 'workspace_project_setup';
    case 'stack_architecture':
      return stackSub === 'architecture' ? 'workspace_architecture' : 'workspace_tech_stack';
    case 'workspace_git':
      return 'workspace_git';
    case 'story_feature':
      return 'workspace_stories';
    case 'prompt':
      return 'workspace_prompt';
    case 'verify_results':
      return 'workspace_verification';
  }
}

function aiModeLabel(mode: AiEnginePreferences['executionMode'], _aiStatus?: AiStatusResponse | null): string {
  switch (mode) {
    case 'static':
      return 'Static Analysis';
    case 'external_ai':
      return 'External AI';
    case 'local_ai':
      return 'Nexa AI Model';
    case 'cloud_ai':
      return 'Cloud AI';
  }
}

export function App() {
  const {
    theme,
    preference: themePreference,
    density,
    setTheme,
    setThemePreference,
    toggleTheme,
    setDensity,
  } = useTheme();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [projects, setProjects] = useState<EvaluatedProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<CloudStatusResponse | null>(null);
  const [stackCatalog, setStackCatalog] = useState<StackCatalog>(DEFAULT_STACK_CATALOG);
  const [customStackItems, setCustomStackItems] = useState<StackCatalog>(createEmptyCustomCatalog);
  const [storageMode, setStorageMode] = useState<'mongodb' | 'local-fallback' | 'unknown'>('unknown');
  const [apiConnected, setApiConnected] = useState(true);
  const [loading, setLoading] = useState(true);

  // Navigation & shell UI state
  const [activeRoute, setActiveRoute] = useState<AppRouteId>('dashboard');
  const [stackStageHint, setStackStageHint] = useState<'tech_stack' | 'architecture'>('tech_stack');
  const [settingsCategory, setSettingsCategory] = useState<StackCatalogCategory>('frontendFrameworks');
  const [settingsSection, setSettingsSection] = useState<SettingsCategoryId>('workspace');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadBoolStorage(SIDEBAR_COLLAPSED_KEY, false),
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [contextPanelOpen, setContextPanelOpen] = useState<boolean>(() =>
    loadBoolStorage(CONTEXT_PANEL_KEY, false),
  );
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [aiPrefs, setAiPrefs] = useState<AiEnginePreferences>(loadAiPrefs);
  const [aiStatus, setAiStatus] = useState<AiStatusResponse | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [reversePrefill, setReversePrefill] = useState<{
    localPath?: string;
    browserHandle?: BrowserDirectoryHandle;
  } | null>(null);

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [showNewModal, setShowNewModal] = useState(false);
  const [showNewPathBrowser, setShowNewPathBrowser] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPath, setNewPath] = useState('');
  const [pendingNewFolderBinding, setPendingNewFolderBinding] = useState<LocalFolderBinding | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackTrigger, setFeedbackTrigger] = useState<FeedbackTriggerMode>('manual');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Local folder sync state
  const [serverLocalFsAvailable, setServerLocalFsAvailable] = useState(false);
  const [localFolderBinding, setLocalFolderBinding] = useState<LocalFolderBinding | null>(null);
  const [lastLocalSync, setLastLocalSync] = useState<LocalSyncSummary | null>(null);
  const [syncingLocal, setSyncingLocal] = useState(false);

  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const projectsRef = useRef<EvaluatedProject[]>(projects);
  projectsRef.current = projects;

  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ projectId: string; workflow: WorkflowState; seq: number } | null>(null);
  const saveSeqRef = useRef(0);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'warning' = 'success') => {
    setToast(message);
    setNotifications((prev) => [
      {
        id: `ntf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        message,
        tone,
        timestamp: new Date().toISOString(),
        read: false,
      },
      ...prev.slice(0, 29),
    ]);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // Persist sidebar & context panel preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CONTEXT_PANEL_KEY, String(contextPanelOpen));
    } catch {
      // ignore
    }
  }, [contextPanelOpen]);

  const handleChangeAiPrefs = useCallback((next: AiEnginePreferences) => {
    setAiPrefs(next);
    try {
      // Never stores credentials — only non-sensitive execution mode, model ID, and local endpoint URL
      window.localStorage.setItem(AI_PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshAiStatus = useCallback(async (force = false): Promise<AiStatusResponse | null> => {
    try {
      const status = await api.getAiStatus(force);
      setAiStatus(status);
      return status;
    } catch {
      return null;
    }
  }, []);

  const aiOverride = useMemo<AiRequestOverride>(
    () => ({
      endpointUrl: aiPrefs.localEndpoint.trim() || undefined,
      model: aiPrefs.localModel?.trim() || undefined,
    }),
    [aiPrefs.localEndpoint, aiPrefs.localModel],
  );

  const loadUserWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const [health, cs, list, cat, fsCap, liveAi] = await Promise.all([
        api.getHealth().catch(() => null),
        api.getCloudStatus(),
        api.listProjects(),
        api.getStackCatalog(),
        api.getFsCapabilities().catch(() => ({ serverLocalFsAvailable: false })),
        api.getAiStatus().catch(() => null),
      ]);
      if (health?.storage?.mode) {
        setStorageMode(health.storage.mode);
        setApiConnected(Boolean(health.ok));
      }
      if (liveAi) {
        setAiStatus(liveAi);
      }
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
      setApiConnected(false);
      notify(err instanceof Error ? err.message : 'Failed to connect to Glider Prompt Studio API', 'warning');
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

  // Load persisted browser local folder handle for selected project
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
      if (summary.synced) setLastLocalSync(summary);
      return summary;
    },
    [],
  );

  useEffect(() => {
    const projectName = activeProject?.workflow.projectSetup.name.trim();
    document.title = projectName && activeRoute.startsWith('workspace_')
      ? `${projectName} — ${PRODUCT_NAME}`
      : `${PRODUCT_NAME} — Enterprise Engineering Workspace`;
  }, [activeProject, activeRoute]);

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
      // Only overwrite local state if no newer edit was queued while this save was in flight
      if (saveSeqRef.current === pending.seq) {
        setProjects((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
        setHasUnsavedChanges(false);
        setSaveState('saved');
      }
      void syncProjectToBrowserFolderQuietly(saved);
    } catch (err) {
      setSaveState('error');
      notify(err instanceof Error ? err.message : 'Failed to save workflow', 'warning');
    }
  }, [notify, syncProjectToBrowserFolderQuietly]);

  const scheduleSave = useCallback(
    (projectId: string, workflow: WorkflowState, immediate = false) => {
      saveSeqRef.current += 1;
      const seq = saveSeqRef.current;
      pendingSaveRef.current = { projectId, workflow, seq };
      setHasUnsavedChanges(true);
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
      const currentProj = projectsRef.current.find((p) => p.id === selectedId);
      if (!currentProj) return;
      const updatedWf = updater(currentProj.workflow);
      const updatedProj: EvaluatedProject = {
        ...currentProj,
        updatedAt: new Date().toISOString(),
        workflow: updatedWf,
        evaluation: evaluateWorkflow({
          ...currentProj,
          workflow: updatedWf,
        }),
      };
      setProjects((prev) => prev.map((p) => (p.id === selectedId ? updatedProj : p)));
      scheduleSave(selectedId, updatedWf, immediate);
    },
    [selectedId, scheduleSave],
  );

  const handleSelectProject = async (id: string) => {
    await flushSave();
    setSelectedId(id);
    const target = projectsRef.current.find((p) => p.id === id);
    const step = target?.workflow.currentStepId || 'project_setup';
    setActiveRoute(stepIdToRoute(step, stackStageHint));
  };

  const handleNavigate = useCallback(
    async (route: AppRouteId) => {
      if (route === 'new_project') {
        setShowNewModal(true);
        return;
      }
      await flushSave();
      if (route === 'settings_ai_engine') {
        setSettingsSection('ai_engine');
        setActiveRoute('settings');
        return;
      }
      if (route === 'subscription') {
        setSettingsSection('subscription');
        setActiveRoute('settings');
        return;
      }
      if (route === 'settings') {
        setSettingsSection('workspace');
        setActiveRoute('settings');
        return;
      }
      if (route === 'recent_projects') {
        setActiveRoute('open_project');
        return;
      }
      if (route === 'documentation') {
        setActiveRoute('help');
        return;
      }
      if (route === 'workspace_tech_stack') {
        setStackStageHint('tech_stack');
        updateActiveWorkflow((prev) => ({ ...prev, activeTab: 'interactive', currentStepId: 'stack_architecture' }), true);
        setActiveRoute(route);
        return;
      }
      if (route === 'workspace_architecture') {
        setStackStageHint('architecture');
        updateActiveWorkflow((prev) => ({ ...prev, activeTab: 'interactive', currentStepId: 'stack_architecture' }), true);
        setActiveRoute(route);
        return;
      }
      if (route.startsWith('workspace_')) {
        const stepMap: Record<string, StepId> = {
          workspace_project_setup: 'project_setup',
          workspace_git: 'workspace_git',
          workspace_stories: 'story_feature',
          workspace_prompt: 'prompt',
          workspace_verification: 'verify_results',
        };
        const targetStep = stepMap[route];
        if (targetStep) {
          updateActiveWorkflow((prev) => ({ ...prev, activeTab: 'interactive', currentStepId: targetStep }), true);
        }
        setActiveRoute(route);
        return;
      }
      setActiveRoute(route);
    },
    [flushSave, updateActiveWorkflow],
  );

  const handleSwitchTab = (tab: WorkspaceTab) => {
    updateActiveWorkflow((prev) => ({ ...prev, activeTab: tab }), true);
  };

  const handleSelectStep = (stepId: StepId) => {
    updateActiveWorkflow((prev) => ({ ...prev, currentStepId: stepId }), true);
    setActiveRoute(stepIdToRoute(stepId, stackStageHint));
  };

  const handleOpenStepFromMap = (stepId: StepId) => {
    updateActiveWorkflow(
      (prev) => ({ ...prev, activeTab: 'interactive', currentStepId: stepId }),
      true,
    );
    setActiveRoute(stepIdToRoute(stepId, stackStageHint));
  };

  const handleOpenSettingsCategory = (category?: StackCatalogCategory) => {
    if (category) setSettingsCategory(category);
    setSettingsSection('workspace');
    setActiveRoute('settings');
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
        const bound: LocalFolderBinding = { ...pendingNewFolderBinding, projectId: project.id };
        await saveLocalFolderBinding(bound);
        setLocalFolderBinding(bound);
        const synced = await syncArtifactsToBrowserDirectory(bound.handle, project, {
          requestPermission: true,
        });
        if (synced.synced) setLastLocalSync(synced);
      }
      setProjects((prev) => [project, ...prev]);
      setSelectedId(project.id);
      setActiveRoute('workspace_project_setup');
      setNewName('');
      setNewPath('');
      setPendingNewFolderBinding(null);
      setShowNewModal(false);
      notify(`Created "${project.workflow.projectSetup.name}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create project', 'warning');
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
      setActiveRoute('workspace_project_setup');
      notify(`Registered "${project.workflow.projectSetup.name}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to import template', 'warning');
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!deleteTargetId) return;
    const id = deleteTargetId;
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
      notify(err instanceof Error ? err.message : 'Failed to delete project', 'warning');
    } finally {
      setDeleteTargetId(null);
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
        notify(`Connected "${binding.folderName}" & synced ${summary.writtenPaths.length} project file(s)`);
      } else {
        notify(`Connected local folder "${binding.folderName}"`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not connect local folder', 'warning');
    } finally {
      setSyncingLocal(false);
    }
  };

  const handleDisconnectLocalFolder = async () => {
    if (!activeProject) return;
    await removeLocalFolderBinding(activeProject.id);
    setLocalFolderBinding(null);
    setLastLocalSync(null);
    notify('Disconnected browser local folder binding', 'info');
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
          notify(`Synced ${summary.writtenPaths.length} file(s) into "${summary.targetLabel}/.glider/"`);
        } else {
          notify(summary.errors[0] || 'Could not sync files to local folder', 'warning');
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
        notify(`Synced ${localSync.writtenPaths.length} file(s) locally`);
        return;
      }

      if (isBrowserDirectoryPickerSupported()) {
        await handleConnectLocalFolder();
        return;
      }

      notify('Set a local workspace path in Project Setup or connect a local folder first.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to sync project files locally', 'warning');
    } finally {
      setSyncingLocal(false);
    }
  };

  const handleScaffold = async (options: { dryRun: boolean; overwrite: boolean }): Promise<ScaffoldLog | null> => {
    if (!activeProject) return null;
    await flushSave();
    try {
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
            ? `Dry-run complete: ${log.createdPaths.length} paths would be created`
            : `Scaffolded ${log.createdPaths.length} paths locally`,
        );
        return log;
      }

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
          : `Scaffolded ${res.scaffoldLog.createdPaths.length} paths locally`,
      );
      return res.scaffoldLog;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Scaffold failed', 'warning');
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
      notify(err instanceof Error ? err.message : 'Git init failed', 'warning');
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
      notify(err instanceof Error ? err.message : 'Failed to save draft', 'warning');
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
      notify(err instanceof Error ? err.message : 'Failed to delete draft', 'warning');
    }
  };

  const handleApplyOptimizedPromptToProject = async (projectId: string, optimizedPrompt: string) => {
    const target = projectsRef.current.find((p) => p.id === projectId);
    if (!target) return;
    const stats = estimateTokens(optimizedPrompt);
    const nextWf: WorkflowState = {
      ...target.workflow,
      prompt: {
        ...target.workflow.prompt,
        editedPrompt: optimizedPrompt,
        isManuallyEdited: true,
        tokenEstimate: stats.tokens,
        characterCount: stats.characters,
        wordCount: stats.words,
        generatedAt: target.workflow.prompt.generatedAt || new Date().toISOString(),
      },
    };
    const { project: saved } = await api.saveWorkflow(projectId, nextWf);
    setProjects((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
    notify(`Applied optimized prompt to "${saved.workflow.projectSetup.name}"`);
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
      notify(`Downloaded workspace backup (${backup.projectCount} projects)`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to download backup', 'warning');
    }
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { projects?: ProjectWorkspace[] };
      const list = Array.isArray(parsed?.projects) ? parsed.projects : [];
      if (list.length === 0) {
        notify('Selected backup file does not contain a projects array.', 'warning');
        return;
      }
      await flushSave();
      const res = await api.restoreBackup(list, false);
      setProjects(res.projects);
      if (!selectedId && res.projects[0]) setSelectedId(res.projects[0].id);
      notify(`Restored ${res.restored.createdCount} project(s) safely`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to restore backup', 'warning');
    } finally {
      e.target.value = '';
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
      notify(res.exportRecord.message || `Exported ${res.exportRecord.fileName}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Template export failed', 'warning');
    }
  };

  const openFeedbackModal = useCallback((mode: FeedbackTriggerMode, delayMs = 0) => {
    const launch = () => {
      setFeedbackTrigger(mode);
      setFeedbackOpen(true);
    };
    if (delayMs > 0) window.setTimeout(launch, delayMs);
    else launch();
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
          : `Verification recorded (${payload.outcome}) — step marked Blocked`,
      );
      if (completed) openFeedbackModal('project_completed', 650);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to record verification', 'warning');
    }
  };

  const handleAuthenticated = async (signedInUser: AuthUser) => {
    setUser(signedInUser);
    setActiveRoute('dashboard');
    await loadUserWorkspaceData();
    notify(`Welcome, ${signedInUser.name}!`);
  };

  const handleLogout = async () => {
    await flushSave();
    await api.logout().catch(() => {});
    setUser(null);
    setProjects([]);
    setSelectedId(null);
    setShowShareModal(false);
    setActiveRoute('dashboard');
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

  const totalEstimatedTokens = useMemo(
    () => projects.reduce((acc, p) => acc + (p.evaluation.milestones.promptGeneration.tokenEstimate || 0), 0),
    [projects],
  );

  const activeWarningCount = useMemo(() => {
    if (!activeProject) return 0;
    return activeProject.evaluation.orderedSteps.reduce(
      (acc, s) => acc + s.blockers.length + s.missingInfo.length,
      0,
    );
  }, [activeProject]);

  if (!authChecked) {
    return (
      <div className="flex h-dvh w-full items-center justify-center gap-2 bg-[#F8FAFC] text-sm text-slate-700 dark:bg-[#111827] dark:text-slate-300">
        <Loader2 className="h-5 w-5 animate-spin text-cyan-600" aria-hidden="true" />
        Loading {PRODUCT_NAME}...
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

  const activeTab: WorkspaceTab = activeProject?.workflow.activeTab || 'interactive';
  const isWorkspaceRoute = activeRoute.startsWith('workspace_');
  const deleteTargetProject = projects.find((p) => p.id === deleteTargetId);

  return (
    <PromptThemeProvider
      authenticated={Boolean(user)}
      onOpenPromptThemeSettings={() => {
        setSettingsSection('appearance');
        setActiveRoute('settings');
      }}
    >
      <AppShell
        headerProps={{
          user,
          projects,
          activeProject,
          aiEngineLabel: aiModeLabel(aiPrefs.executionMode, aiStatus),
          aiStatus,
          themePreference,
          density,
          contextPanelOpen,
          notifications,
          onOpenMobileMenu: () => setMobileSidebarOpen(true),
          onSelectProject: (id) => void handleSelectProject(id),
          onOpenCommandPalette: () => setCommandPaletteOpen(true),
          onNavigate: (r) => void handleNavigate(r),
          onChangeThemePreference: setThemePreference,
          onChangeDensity: setDensity,
          onToggleContextPanel: () => setContextPanelOpen((v) => !v),
          onMarkAllNotificationsRead: () =>
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true }))),
          onClearNotifications: () => setNotifications([]),
          onDownloadBackup: () => void handleDownloadBackup(),
          onTriggerRestoreBackup: () => backupFileInputRef.current?.click(),
          onOpenFeedback: () => openFeedbackModal('manual'),
          onLogout: () => void handleLogout(),
        }}
        sidebarProps={{
          activeRoute,
          userPlan: user.plan,
          hasActiveProject: Boolean(activeProject),
          collapsed: sidebarCollapsed,
          mobileOpen: mobileSidebarOpen,
          onToggleCollapsed: () => setSidebarCollapsed((v) => !v),
          onCloseMobile: () => setMobileSidebarOpen(false),
          onNavigate: (r) => void handleNavigate(r),
        }}
        contextPanelProps={{
          open: contextPanelOpen,
          activeRoute,
          activeProject,
          onClose: () => setContextPanelOpen(false),
          onOpenFullHelp: () => void handleNavigate('help'),
          onOpenFeedback: () => openFeedbackModal('manual'),
        }}
        statusBarProps={{
          projectName: activeProject?.workflow.projectSetup.name.trim() || undefined,
          gitBranch: activeProject?.workflow.workspaceGit.defaultBranch || undefined,
          syncStatus: saveState,
          localFolderName: localFolderBinding?.folderName,
          aiExecutionMode: aiModeLabel(aiPrefs.executionMode, aiStatus),
          selectedModel:
            aiPrefs.executionMode === 'local_ai'
              ? aiStatus?.connected
                ? 'Active'
                : 'Offline'
              : aiPrefs.defaultModel,
          aiConnected: Boolean(aiStatus?.connected),
          storageMode,
          apiConnected,
          warningCount: activeWarningCount,
          onOpenSettings: () => void handleNavigate('settings_ai_engine'),
        }}
      >
        {loading ? (
          <LoadingSkeleton variant="page" label="Loading workspace data..." />
        ) : (
          <Suspense fallback={<LoadingSkeleton variant="page" label="Loading module..." />}>
            {activeRoute === 'dashboard' && (
              <HomeMenuPage
                userName={user.name}
                userPlan={user.plan}
                projects={projects}
                storageMode={storageMode}
                localFolderName={localFolderBinding?.folderName}
                onNewProject={() => setShowNewModal(true)}
                onOpenProjectMenu={() => void handleNavigate('open_project')}
                onOpenReverseEngineering={() => {
                  setReversePrefill(null);
                  void handleNavigate('reverse_engineering');
                }}
                onOpenPromptOptimizer={() => void handleNavigate('prompt_optimizer')}
                onNavigate={(r) => void handleNavigate(r)}
                onSelectProject={(id) => void handleSelectProject(id)}
              />
            )}

            {activeRoute === 'open_project' && (
              <OpenProjectPage
                projects={projects}
                serverLocalFsAvailable={serverLocalFsAvailable}
                onBackHome={() => void handleNavigate('dashboard')}
                onSelectProject={(id) => void handleSelectProject(id)}
                onDeleteProject={(id) => setDeleteTargetId(id)}
                onImportWorkflow={handleImportTemplate}
                onLaunchReverseEngineering={(prefill) => {
                  setReversePrefill(prefill || null);
                  void handleNavigate('reverse_engineering');
                }}
              />
            )}

            {activeRoute === 'reverse_engineering' && (
              <ReverseEngineeringPage
                serverLocalFsAvailable={serverLocalFsAvailable}
                prefill={reversePrefill}
                onBackHome={() => void handleNavigate('dashboard')}
                onRegisterProject={handleImportTemplate}
                onNotify={notify}
              />
            )}

            {activeRoute === 'prompt_optimizer' && (
              <StandalonePromptOptimizerPage
                projects={projects}
                aiStatus={aiStatus}
                aiOverride={aiOverride}
                onBackHome={() => void handleNavigate('dashboard')}
                onApplyToProject={handleApplyOptimizedPromptToProject}
                onNotify={notify}
              />
            )}

            {activeRoute === 'project_transformation' && (
              <ProjectTransformationPage
                userPlan={user.plan}
                projects={projects}
                activeProject={activeProject}
                stackCatalog={stackCatalog}
                onBackHome={() => void handleNavigate('dashboard')}
                onViewSubscription={() => void handleNavigate('subscription')}
                onNotify={notify}
              />
            )}

            {(activeRoute === 'brainstorm_studio' ||
              activeRoute === 'templates' ||
              activeRoute === 'blueprints' ||
              activeRoute === 'prompt_library' ||
              activeRoute === 'project_knowledge' ||
              activeRoute === 'usage_analytics' ||
              activeRoute === 'team_management') && (
              <ModuleWorkspaceView
                route={activeRoute}
                user={user}
                projects={projects}
                activeProject={activeProject}
                aiStatus={aiStatus}
                aiOverride={aiOverride}
                onBackHome={() => void handleNavigate('dashboard')}
                onNavigate={(r) => void handleNavigate(r)}
                onSelectProject={(id) => void handleSelectProject(id)}
                onImportWorkflow={handleImportTemplate}
                onAddStoryToActiveProject={(title, summary) => {
                  const newItem = createWorkItem({ title, summary });
                  updateActiveWorkflow(
                    (prev) => ({
                      ...prev,
                      storyFeature: {
                        ...prev.storyFeature,
                        items: [newItem, ...prev.storyFeature.items],
                        activeItemId: newItem.id,
                      },
                    }),
                    true,
                  );
                  notify(`Added "${title}" to active project stories`);
                  void handleNavigate('workspace_stories');
                }}
                onOpenShareModal={() => setShowShareModal(true)}
                onNotify={notify}
              />
            )}

            {activeRoute === 'settings' && (
              <SettingsPage
                key={`${settingsSection}-${settingsCategory}`}
                user={user}
                catalog={stackCatalog}
                customItems={customStackItems}
                initialCategory={settingsCategory}
                initialSection={settingsSection}
                hasActiveProject={Boolean(activeProject)}
                activeProjectName={activeProject?.workflow.projectSetup.name.trim() || undefined}
                themePreference={themePreference}
                density={density}
                storageMode={storageMode}
                aiPrefs={aiPrefs}
                aiStatus={aiStatus}
                projectCount={projects.length}
                totalEstimatedTokens={totalEstimatedTokens}
                onChangeThemePreference={setThemePreference}
                onChangeDensity={setDensity}
                onChangeAiPrefs={handleChangeAiPrefs}
                onRefreshAiStatus={() => refreshAiStatus(true)}
                onAddItem={handleAddCatalogItem}
                onRemoveItem={handleRemoveCatalogItem}
                onResetCategory={handleResetCatalogCategory}
                onBackToWorkspace={() =>
                  void handleNavigate(activeProject ? 'workspace_project_setup' : 'dashboard')
                }
                onOpenStackStep={() => handleOpenStepFromMap('stack_architecture')}
                onNotify={notify}
              />
            )}

            {activeRoute === 'help' && (
              <HelpGuidePage
                hasActiveProject={Boolean(activeProject)}
                activeProjectName={activeProject?.workflow.projectSetup.name.trim() || undefined}
                theme={theme}
                onSetTheme={setTheme}
                onBackToWorkspace={() =>
                  void handleNavigate(activeProject ? 'workspace_project_setup' : 'dashboard')
                }
                onJumpToStep={handleOpenStepFromMap}
                onOpenWorkflowView={() => {
                  if (activeProject) {
                    setActiveRoute('workspace_project_setup');
                    handleSwitchTab('workflow_view');
                  }
                }}
                onNavigate={(r) => void handleNavigate(r)}
              />
            )}

            {isWorkspaceRoute && activeProject && (
              <div className="space-y-5">
                <PageHeader
                  breadcrumbs={[
                    { label: 'Workspace', onClick: () => void handleNavigate('dashboard') },
                    { label: activeProject.workflow.projectSetup.name.trim() || 'Untitled Project' },
                  ]}
                  title={activeProject.workflow.projectSetup.name.trim() || 'Untitled Project'}
                  description={
                    activeProject.workflow.projectSetup.description.trim() ||
                    'Synchronized Interactive Workspace and Workflow View backed by a single project workflow document.'
                  }
                  badge={
                    <StatusIndicator
                      size="xs"
                      tone={activeProject.evaluation.milestones.implementationVerification.completed ? 'success' : 'info'}
                      label={`${activeProject.evaluation.completedCount}/${activeProject.evaluation.totalSteps} Complete`}
                    />
                  }
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={() => setShowShareModal(true)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() => void flushSave()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 cursor-pointer"
                      >
                        {saveState === 'saving' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : saveState === 'saved' ? (
                          <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {saveState === 'saving' ? 'Saving...' : saveState === 'saved' ? 'Synced' : 'Save'}
                      </button>
                    </>
                  }
                  tabs={[
                    {
                      id: 'interactive',
                      label: 'Interactive Workspace',
                      icon: <Sliders className="h-3.5 w-3.5" aria-hidden="true" />,
                    },
                    {
                      id: 'workflow_view',
                      label: 'Workflow View',
                      icon: <Map className="h-3.5 w-3.5" aria-hidden="true" />,
                    },
                  ]}
                  activeTabId={activeTab}
                  onSelectTab={(id) => handleSwitchTab(id as WorkspaceTab)}
                />

                {activeTab === 'interactive' ? (
                  <InteractiveWorkflow
                    project={activeProject}
                    workflow={activeProject.workflow}
                    evaluation={activeProject.evaluation}
                    cloudStatus={cloudStatus}
                    aiStatus={aiStatus}
                    aiOverride={aiOverride}
                    stackCatalog={stackCatalog}
                    serverLocalFsAvailable={serverLocalFsAvailable}
                    localFolderBinding={localFolderBinding}
                    lastLocalSync={lastLocalSync}
                    syncingLocal={syncingLocal}
                    unsavedChanges={hasUnsavedChanges}
                    stackStageHint={stackStageHint}
                    onSaveDraftNow={() => void flushSave()}
                    onUpdateWorkflow={updateActiveWorkflow}
                    onSelectStep={handleSelectStep}
                    onOpenSettings={handleOpenSettingsCategory}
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
              </div>
            )}
          </Suspense>
        )}
      </AppShell>

      {/* Hidden Restore Backup Input */}
      <input
        ref={backupFileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleRestoreBackupFile(e)}
        className="hidden"
      />

      {/* Global Command Palette (Ctrl+K) */}
      <CommandPalette
        open={commandPaletteOpen}
        userPlan={user.plan}
        projects={projects}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={(r) => void handleNavigate(r)}
        onSelectProject={(id) => void handleSelectProject(id)}
      />

      {/* New Project Modal */}
      {showNewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-project-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-300 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 id="new-project-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Create New Project Workspace
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Close modal"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="new-project-name"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Project Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="new-project-name"
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Customer Billing Service"
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="new-project-path"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Local Workspace Path (Optional)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="new-project-path"
                    type="text"
                    value={newPath}
                    onChange={(e) => setNewPath(e.target.value)}
                    placeholder="C:\WorkSpace\Nexaware\customer-billing-service"
                    className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                          notify(err instanceof Error ? err.message : 'Could not open local folder picker', 'warning');
                        }
                      } else {
                        notify('Enter your desired local workspace path; files stay on your machine.', 'info');
                      }
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Browse
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-cyan-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 cursor-pointer"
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

      <ConfirmationDialog
        open={Boolean(deleteTargetId)}
        title={`Delete "${deleteTargetProject?.workflow.projectSetup.name || 'Untitled Project'}"?`}
        description="This permanently removes the project workspace from your account. Local files on your machine are not deleted."
        confirmLabel="Delete Project"
        variant="danger"
        onConfirm={handleConfirmDeleteProject}
        onCancel={() => setDeleteTargetId(null)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 bottom-9 z-50 flex items-center gap-2 rounded-lg border border-cyan-600/40 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 shadow-lg dark:border-cyan-400/50 dark:bg-slate-900 dark:text-slate-100 sm:inset-x-auto sm:right-4 sm:max-w-md"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </PromptThemeProvider>
  );
}
