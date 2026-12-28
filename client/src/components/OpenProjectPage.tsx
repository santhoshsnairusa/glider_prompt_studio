import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  FolderOpen,
  HardDrive,
  Loader2,
  ScanSearch,
  Trash2,
  Upload,
} from 'lucide-react';
import type { WorkflowState } from '@glider/shared';
import { api, type EvaluatedProject } from '../api';
import {
  checkBrowserFolderForGliderWorkflow,
  isBrowserDirectoryPickerSupported,
  pickReadOnlyLocalFolder,
  type BrowserDirectoryHandle,
} from '../services/localWorkspaceFs';
import { FolderBrowserModal } from './FolderBrowserModal';
import {
  ErrorState,
  PageHeader,
  StandardDataGrid,
  StatusIndicator,
  WorkspacePanel,
  type DataGridColumn,
} from './ui';

interface OpenProjectPageProps {
  projects: EvaluatedProject[];
  serverLocalFsAvailable: boolean;
  onBackHome: () => void;
  onSelectProject: (projectId: string) => void;
  onDeleteProject?: (projectId: string) => void;
  onImportWorkflow: (workflow: WorkflowState) => Promise<void>;
  onLaunchReverseEngineering: (prefill?: {
    localPath?: string;
    browserHandle?: BrowserDirectoryHandle;
  }) => void;
}

export function OpenProjectPage({
  projects,
  serverLocalFsAvailable,
  onBackHome,
  onSelectProject,
  onDeleteProject,
  onImportWorkflow,
  onLaunchReverseEngineering,
}: OpenProjectPageProps) {
  const [ownershipFilter, setOwnershipFilter] = useState('all');
  const [localPath, setLocalPath] = useState('');
  const [authorizedLocal, setAuthorizedLocal] = useState(false);
  const [browserModalOpen, setBrowserModalOpen] = useState(false);
  const [checkingLocal, setCheckingLocal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missingMetadataTarget, setMissingMetadataTarget] = useState<{
    label: string;
    localPath?: string;
    browserHandle?: BrowserDirectoryHandle;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const browserPickerSupported = isBrowserDirectoryPickerSupported();

  const filteredProjects = useMemo(() => {
    const sorted = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (ownershipFilter === 'owned') return sorted.filter((p) => p.accessRole === 'owner');
    if (ownershipFilter === 'shared') return sorted.filter((p) => p.accessRole !== 'owner' || (p.sharedWith?.length || 0) > 0);
    return sorted;
  }, [projects, ownershipFilter]);

  const handleCheckLocalPath = async () => {
    if (!localPath.trim()) {
      setError('Enter or browse a local workspace path first.');
      return;
    }
    if (!authorizedLocal) {
      setError('Confirm read-only local folder authorization before inspecting your machine.');
      return;
    }
    setCheckingLocal(true);
    setError(null);
    setMissingMetadataTarget(null);
    try {
      const res = await api.checkLocalGliderFolder(localPath.trim(), true);
      if (res.hasGliderMetadata && res.workflow) {
        await onImportWorkflow(res.workflow);
      } else {
        setMissingMetadataTarget({
          label: res.resolvedPath,
          localPath: res.resolvedPath,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect local workspace');
    } finally {
      setCheckingLocal(false);
    }
  };

  const handlePickBrowserFolder = async () => {
    setError(null);
    setMissingMetadataTarget(null);
    setCheckingLocal(true);
    try {
      const handle = await pickReadOnlyLocalFolder();
      if (!handle) return;
      const check = await checkBrowserFolderForGliderWorkflow(handle);
      if (check.hasGliderMetadata && check.workflow) {
        await onImportWorkflow(check.workflow);
      } else {
        setMissingMetadataTarget({
          label: handle.name,
          browserHandle: handle,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not inspect browser folder');
    } finally {
      setCheckingLocal(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setMissingMetadataTarget(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { workflow?: WorkflowState };
      const wf = parsed?.workflow || (parsed as unknown as WorkflowState);
      if (wf && wf.projectSetup && wf.stackArchitecture) {
        await onImportWorkflow(wf);
      } else {
        setError('Selected file does not contain valid Glider project metadata (.glider/workflow.json).');
      }
    } catch {
      setError('Could not parse selected JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const columns: DataGridColumn<EvaluatedProject>[] = [
    {
      id: 'name',
      header: 'Project Name',
      sortValue: (p) => p.workflow.projectSetup.name || 'Untitled Project',
      searchValue: (p) =>
        `${p.workflow.projectSetup.name} ${p.workflow.projectSetup.description} ${p.workflow.projectSetup.localWorkspacePath}`,
      exportValue: (p) => p.workflow.projectSetup.name || 'Untitled Project',
      accessor: (p) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">
            {p.workflow.projectSetup.name.trim() || 'Untitled Project'}
          </div>
          <div className="max-w-xs truncate text-[11px] text-slate-500 dark:text-slate-400">
            {p.workflow.projectSetup.description.trim() || p.workflow.projectSetup.localWorkspacePath || 'No description'}
          </div>
        </div>
      ),
    },
    {
      id: 'stack',
      header: 'Stack',
      sortValue: (p) => `${p.workflow.stackArchitecture.frontend} ${p.workflow.stackArchitecture.backend}`,
      accessor: (p) => (
        <span className="text-xs text-slate-700 dark:text-slate-300">
          {[p.workflow.stackArchitecture.frontend, p.workflow.stackArchitecture.backend]
            .filter(Boolean)
            .join(' / ') || '—'}
        </span>
      ),
    },
    {
      id: 'progress',
      header: 'Progress',
      sortValue: (p) => p.evaluation.progressPercent,
      exportValue: (p) => `${p.evaluation.completedCount}/${p.evaluation.totalSteps}`,
      accessor: (p) => (
        <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
          {p.evaluation.completedCount}/{p.evaluation.totalSteps} ({p.evaluation.progressPercent}%)
        </span>
      ),
    },
    {
      id: 'verification',
      header: 'Verification',
      sortValue: (p) => p.evaluation.milestones.implementationVerification.status,
      accessor: (p) => (
        <StatusIndicator
          size="xs"
          stepStatus={p.evaluation.milestones.implementationVerification.status}
        />
      ),
    },
    {
      id: 'access',
      header: 'Access',
      sortValue: (p) => p.accessRole || 'owner',
      accessor: (p) => (
        <StatusIndicator
          size="xs"
          tone={p.accessRole === 'owner' ? 'neutral' : 'info'}
          label={p.accessRole === 'owner' ? 'Owner' : `Shared (${p.accessRole})`}
        />
      ),
    },
    {
      id: 'updatedAt',
      header: 'Last Updated',
      sortValue: (p) => p.updatedAt,
      accessor: (p) => (
        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
          {new Date(p.updatedAt).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          { label: 'Workspace', onClick: onBackHome },
          { label: 'Open Project' },
        ]}
        title="Open Registered or Local Project"
        description="Reopen projects saved in your account or import an existing local workspace (.glider/workflow.json)."
        actions={
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Dashboard
          </button>
        }
      />

      {/* Registered Projects Data Grid */}
      <WorkspacePanel
        title={`Registered Projects (${projects.length})`}
        subtitle="Search, sort, filter, export, or click any row to open the workspace."
      >
        <StandardDataGrid
          rows={filteredProjects}
          columns={columns}
          getRowId={(p) => p.id}
          searchPlaceholder="Search by project name, description, or workspace path..."
          exportFileName="glider-projects"
          filters={[
            {
              id: 'ownership',
              label: 'Scope',
              value: ownershipFilter,
              onChange: setOwnershipFilter,
              options: [
                { value: 'all', label: 'All Projects' },
                { value: 'owned', label: 'Owned by Me' },
                { value: 'shared', label: 'Shared' },
              ],
            },
          ]}
          onRowClick={(p) => onSelectProject(p.id)}
          renderRowActions={(p) => (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectProject(p.id)}
                className="rounded-md bg-cyan-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 cursor-pointer"
              >
                Open
              </button>
              {onDeleteProject && p.accessRole === 'owner' && (
                <button
                  type="button"
                  aria-label={`Delete ${p.workflow.projectSetup.name || 'project'}`}
                  onClick={() => onDeleteProject(p.id)}
                  className="rounded-md border border-slate-300 bg-white p-1 text-slate-600 hover:border-red-500 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          emptyTitle="No matching projects"
          emptyDescription="Import a local Glider workspace below or create a new project from the Dashboard."
          ariaLabel="Registered projects table"
        />
      </WorkspacePanel>

      {/* Open from Local Storage */}
      <WorkspacePanel
        title="Open from Local Folder or Workflow File"
        subtitle="Inspect a local project folder for .glider/workflow.json in read-only mode, or upload an exported JSON template."
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            {browserPickerSupported && (
              <button
                type="button"
                disabled={checkingLocal}
                onClick={() => void handlePickBrowserFolder()}
                className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-cyan-600 cursor-pointer"
              >
                {checkingLocal ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Select Local Folder
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import workflow.json
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
          </div>
        }
      >
        <div className="space-y-3">
          {serverLocalFsAvailable && (
            <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <HardDrive className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                Localhost Path Inspection
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={localPath}
                  aria-label="Local workspace folder path"
                  onChange={(e) => setLocalPath(e.target.value)}
                  placeholder="C:\WorkSpace\my-existing-app"
                  className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setBrowserModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Browse
                </button>
                <button
                  type="button"
                  disabled={checkingLocal}
                  onClick={() => void handleCheckLocalPath()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-cyan-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-cyan-600 cursor-pointer"
                >
                  {checkingLocal ? 'Checking...' : 'Check & Open'}
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={authorizedLocal}
                  onChange={(e) => setAuthorizedLocal(e.target.checked)}
                  className="accent-cyan-700"
                />
                <span>I authorize strictly read-only inspection of this local folder.</span>
              </label>
            </div>
          )}

          {error && <ErrorState message={error} />}

          {missingMetadataTarget && (
            <div className="flex flex-col gap-3 rounded-md border border-amber-400/60 bg-amber-50 p-3.5 text-xs dark:border-amber-500/40 dark:bg-amber-950/35 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-amber-950 dark:text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    No <code className="font-mono">.glider/workflow.json</code> found in{' '}
                    <code className="font-mono">{missingMetadataTarget.label}</code>
                  </p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    Launch read-only Reverse Engineering to discover its stack, architecture, APIs, and candidate stories.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onLaunchReverseEngineering({
                    localPath: missingMetadataTarget.localPath,
                    browserHandle: missingMetadataTarget.browserHandle,
                  })
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <ScanSearch className="h-3.5 w-3.5" aria-hidden="true" />
                Start Reverse Engineering
              </button>
            </div>
          )}
        </div>
      </WorkspacePanel>

      <FolderBrowserModal
        open={browserModalOpen}
        initialPath={localPath}
        onClose={() => setBrowserModalOpen(false)}
        onSelect={(selected) => setLocalPath(selected)}
      />
    </div>
  );
}
