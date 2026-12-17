import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileCode2,
  FileText,
  Folder,
  FolderPlus,
  GitBranch,
  HardDrive,
  Play,
  RefreshCw,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  buildFolderStructure,
  buildGitCommands,
  buildProjectArtifactFiles,
  type FolderTreeItem,
  type ProjectWorkspace,
  type ScaffoldLog,
  type StepEvaluation,
  type WorkflowState,
  type WorkspaceGitData,
} from '@glider/shared';
import {
  isBrowserDirectoryPickerSupported,
  type LocalFolderBinding,
  type LocalSyncSummary,
} from '../../services/localWorkspaceFs';
import { BlockerManager, MissingInfoCallout } from '../StatusBadge';

interface WorkspaceGitStepProps {
  project: ProjectWorkspace;
  workflow: WorkflowState;
  evaluation: StepEvaluation;
  serverLocalFsAvailable: boolean;
  localFolderBinding: LocalFolderBinding | null;
  lastLocalSync: LocalSyncSummary | null;
  syncingLocal: boolean;
  onChange: (next: WorkspaceGitData) => void;
  onScaffold: (options: { dryRun: boolean; overwrite: boolean }) => Promise<ScaffoldLog | null>;
  onInitGit: () => Promise<void>;
  onConnectLocalFolder: () => Promise<void>;
  onSyncLocalFiles: () => Promise<void>;
  onNotify: (message: string) => void;
}

export function WorkspaceGitStep({
  project,
  workflow,
  evaluation,
  serverLocalFsAvailable,
  localFolderBinding,
  lastLocalSync,
  syncingLocal,
  onChange,
  onScaffold,
  onInitGit,
  onConnectLocalFolder,
  onSyncLocalFiles,
  onNotify,
}: WorkspaceGitStepProps) {
  const data = workflow.workspaceGit;
  const folderItems = useMemo(() => buildFolderStructure(workflow), [workflow]);
  const artifactFiles = useMemo(() => buildProjectArtifactFiles(project), [project]);
  const gitBundle = useMemo(() => buildGitCommands(workflow), [workflow]);
  const browserPickerSupported = isBrowserDirectoryPickerSupported();
  const canScaffoldNow = Boolean(
    localFolderBinding || (serverLocalFsAvailable && workflow.projectSetup.localWorkspacePath.trim()) || browserPickerSupported,
  );

  const [newPath, setNewPath] = useState('');
  const [newKind, setNewKind] = useState<'dir' | 'file'>('dir');
  const [newDesc, setNewDesc] = useState('');
  const [selectedPreview, setSelectedPreview] = useState<FolderTreeItem | null>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [busyScaffold, setBusyScaffold] = useState(false);
  const [busyGit, setBusyGit] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<ScaffoldLog | null>(null);
  const [copiedBlock, setCopiedBlock] = useState<string | null>(null);

  const update = <K extends keyof WorkspaceGitData>(key: K, value: WorkspaceGitData[K]) => {
    onChange({ ...data, [key]: value });
  };

  const addCustomPath = () => {
    const clean = newPath.trim().replace(/^[/\\]+/, '').replace(/\\/g, '/');
    if (!clean) return;
    const nextItem: FolderTreeItem = {
      path: clean,
      kind: newKind,
      description: newDesc.trim() || 'Custom path',
      content: newKind === 'file' ? `// ${clean}\n` : undefined,
      custom: true,
    };
    onChange({
      ...data,
      customPaths: [...data.customPaths.filter((p) => p.path !== clean), nextItem],
      excludedPaths: data.excludedPaths.filter((p) => p !== clean),
    });
    setNewPath('');
    setNewDesc('');
  };

  const removePath = (item: FolderTreeItem) => {
    if (item.custom) {
      update(
        'customPaths',
        data.customPaths.filter((p) => p.path !== item.path),
      );
    } else {
      update('excludedPaths', [...data.excludedPaths, item.path]);
    }
    if (selectedPreview?.path === item.path) setSelectedPreview(null);
  };

  const handleScaffold = async (dryRun: boolean) => {
    setBusyScaffold(true);
    try {
      const log = await onScaffold({ dryRun, overwrite });
      if (dryRun) {
        setDryRunResult(log);
      } else {
        setDryRunResult(null);
      }
    } finally {
      setBusyScaffold(false);
    }
  };

  const handleGitInit = async () => {
    setBusyGit(true);
    try {
      await onInitGit();
    } finally {
      setBusyGit(false);
    }
  };

  const copyCommand = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedBlock(key);
    update('gitCommandsCopiedAt', new Date().toISOString());
    onNotify('Git commands copied to clipboard');
    setTimeout(() => setCopiedBlock(null), 1800);
  };

  const activeLog = dryRunResult || data.lastScaffold;
  const inputClass =
    'rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400';

  return (
    <div className="space-y-6">
      <MissingInfoCallout missingInfo={evaluation.missingInfo} blockers={evaluation.blockers} />

      {/* Folder Structure Preview & Scaffolding */}
      <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Folder className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              Folder Structure Preview &amp; Local Scaffolding
            </h3>
            <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
              Target local folder (your machine):{' '}
              <code className="break-all rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-indigo-900 dark:border-slate-700 dark:bg-slate-950 dark:text-indigo-300">
                {localFolderBinding
                  ? `${workflow.projectSetup.localWorkspacePath || localFolderBinding.folderName} (Connected)`
                  : workflow.projectSetup.localWorkspacePath || 'Not configured (choose folder in Step 1 or click Choose Folder)'}
              </code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {browserPickerSupported && (
              <button
                type="button"
                onClick={() => void onConnectLocalFolder()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 dark:border-emerald-400/60 dark:bg-emerald-500/20 dark:text-emerald-200 cursor-pointer"
              >
                <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                {localFolderBinding ? 'Change Local Folder' : 'Choose Folder on PC'}
              </button>
            )}
            <label className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={overwrite}
                onChange={(e) => setOverwrite(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-400 text-indigo-700 dark:border-slate-600 dark:bg-slate-950"
              />
              Overwrite existing files
            </label>
            <button
              type="button"
              disabled={busyScaffold || !canScaffoldNow}
              onClick={() => handleScaffold(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:border-slate-600 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-400 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busyScaffold ? 'animate-spin' : ''}`} aria-hidden="true" />
              Dry-Run Check
            </button>
            <button
              type="button"
              disabled={busyScaffold || !canScaffoldNow}
              onClick={() => handleScaffold(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {data.scaffoldStatus === 'scaffolded' ? 'Re-Scaffold Workspace' : 'Scaffold Local Workspace'}
            </button>
          </div>
        </div>

        {/* Add custom folder/file */}
        <div className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            aria-label="Custom folder or file path"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomPath();
              }
            }}
            placeholder="Add custom path (e.g., scripts/seed.ts or infra/terraform)"
            className={`${inputClass} w-full min-w-0 font-mono sm:flex-1`}
          />
          <select
            aria-label="Path type"
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as 'dir' | 'file')}
            className={`${inputClass} w-full sm:w-auto`}
          >
            <option value="dir">Folder</option>
            <option value="file">File</option>
          </select>
          <input
            type="text"
            aria-label="Custom path description"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short description..."
            className={`${inputClass} w-full sm:w-48`}
          />
          <button
            type="button"
            onClick={addCustomPath}
            className="rounded-lg border border-indigo-600 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30 cursor-pointer"
          >
            + Add Path
          </button>
          {data.excludedPaths.length > 0 && (
            <button
              type="button"
              onClick={() => update('excludedPaths', [])}
              className="rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-300 dark:hover:text-white cursor-pointer"
            >
              Restore {data.excludedPaths.length} hidden
            </button>
          )}
        </div>

        {/* Tree & File Content Preview */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-300 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-950 lg:col-span-7">
            <div className="space-y-0.5 font-mono text-xs">
              {folderItems.map((item) => {
                const depth = item.path.split('/').length - 1;
                const isSelected = selectedPreview?.path === item.path;
                return (
                  <div
                    key={item.path}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedPreview(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedPreview(item);
                      }
                    }}
                    className={`group flex cursor-pointer items-center justify-between rounded px-2 py-1 ${
                      isSelected
                        ? 'bg-indigo-100 text-indigo-950 font-semibold dark:bg-indigo-500/25 dark:text-indigo-100'
                        : 'text-slate-800 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-900'
                    }`}
                    style={{ paddingLeft: `${depth * 14 + 8}px` }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.kind === 'dir' ? (
                        <Folder className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                      ) : (
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-cyan-800 dark:text-cyan-400" aria-hidden="true" />
                      )}
                      <span className="truncate">
                        {item.path}
                        {item.kind === 'dir' ? '/' : ''}
                      </span>
                      {item.description && (
                        <span className="hidden truncate font-sans text-[11px] font-normal text-slate-600 dark:text-slate-400 sm:inline">
                          — {item.description}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removePath(item);
                      }}
                      aria-label={`Remove ${item.path}`}
                      title="Remove from structure"
                      className="opacity-70 group-hover:opacity-100 rounded p-0.5 text-slate-600 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col rounded-lg border border-slate-300 bg-slate-100 p-3 dark:border-slate-700 dark:bg-slate-950 lg:col-span-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              {selectedPreview ? `Preview: ${selectedPreview.path}` : 'File Starter Preview'}
            </div>
            {selectedPreview?.kind === 'file' ? (
              <pre className="mt-2 max-h-60 flex-1 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-slate-900 dark:text-slate-100">
                {selectedPreview.content || '// Empty starter file'}
              </pre>
            ) : (
              <div className="mt-2 flex flex-1 items-center justify-center text-center text-xs text-slate-600 dark:text-slate-300">
                Click any file in the tree (e.g., README.md, .gitignore, .env.example) to inspect its starter content.
              </div>
            )}
          </div>
        </div>

        {/* Last Scaffold Output */}
        {activeLog && (
          <div
            className={`mt-4 rounded-lg border p-3 text-xs ${
              activeLog.errors.length > 0
                ? 'border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-500/45 dark:bg-rose-950/35 dark:text-rose-100'
                : 'border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
              <span>
                {dryRunResult ? 'Dry-Run Preview' : 'Last Scaffold Result'} — {activeLog.targetPath}
              </span>
              <span className="text-[11px]">
                {activeLog.createdPaths.length} created • {activeLog.skippedPaths.length} skipped •{' '}
                {activeLog.errors.length} errors
              </span>
            </div>
            {activeLog.errors.length > 0 && (
              <ul className="mt-1.5 list-disc pl-5">
                {activeLog.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* All Local Project Files (.glider/) */}
      <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <HardDrive className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              Local Project Files (Kept on Your Machine under <code className="font-mono">.glider/</code>)
            </h3>
            <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
              All project artifacts — workflow spec, prompts, saved drafts, verification logs, and local template exports —
              are synced directly to your chosen local folder and never written to a remote server.
            </p>
          </div>
          <button
            type="button"
            disabled={syncingLocal}
            onClick={() => void onSyncLocalFiles()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-400/60 dark:bg-emerald-500/20 dark:text-emerald-200 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingLocal ? 'animate-spin' : ''}`} aria-hidden="true" />
            {syncingLocal ? 'Syncing...' : 'Sync Project Files to Local Folder'}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {artifactFiles.map((f) => (
            <div
              key={f.relativePath}
              className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/70"
            >
              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              <div className="min-w-0">
                <div className="truncate font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {f.relativePath}
                </div>
                <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">{f.description}</div>
              </div>
            </div>
          ))}
        </div>

        {lastLocalSync?.synced && (
          <div className="mt-3 rounded-lg border border-emerald-400 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200">
            Synced {lastLocalSync.writtenPaths.length} file(s) to{' '}
            <code className="font-mono font-bold">{lastLocalSync.targetLabel}</code> at{' '}
            {new Date(lastLocalSync.syncedAt).toLocaleTimeString()}.
          </div>
        )}
      </div>

      {/* Git Setup Commands */}
      <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Git Setup &amp; Commands</h3>
          </div>
          <div className="flex items-center gap-2">
            {serverLocalFsAvailable && (
              <button
                type="button"
                disabled={busyGit || !workflow.projectSetup.localWorkspacePath.trim()}
                onClick={handleGitInit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {data.gitInitialized ? 'Git Initialized' : 'Run git init Locally'}
              </button>
            )}
            <button
              type="button"
              onClick={() => copyCommand('full', gitBundle.fullScript)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 cursor-pointer"
            >
              {copiedBlock === 'full' ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Copy Full Git Script
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <label htmlFor="git-remote" className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Remote Repository URL
            </label>
            <input
              id="git-remote"
              type="text"
              value={data.gitRemoteUrl}
              onChange={(e) => update('gitRemoteUrl', e.target.value)}
              placeholder="https://github.com/org/repo.git"
              className={`${inputClass} mt-1 w-full py-2 font-mono`}
            />
          </div>
          <div>
            <label htmlFor="git-branch" className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Default Branch
            </label>
            <input
              id="git-branch"
              type="text"
              value={data.defaultBranch}
              onChange={(e) => update('defaultBranch', e.target.value)}
              placeholder="main"
              className={`${inputClass} mt-1 w-full py-2 font-mono`}
            />
          </div>
          <div>
            <label htmlFor="git-conv" className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Commit Convention
            </label>
            <select
              id="git-conv"
              value={data.commitConvention}
              onChange={(e) => update('commitConvention', e.target.value as WorkspaceGitData['commitConvention'])}
              className={`${inputClass} mt-1 w-full py-2`}
            >
              <option value="conventional">Conventional Commits</option>
              <option value="ticket-prefix">Ticket Prefix ([PROJ-1])</option>
              <option value="simple">Simple Descriptive</option>
            </select>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-slate-300 bg-slate-100 p-3.5 dark:border-slate-700 dark:bg-slate-950">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
              <Terminal className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              Generated Git Setup Commands
            </span>
            <span className="font-mono text-emerald-800 dark:text-emerald-300">
              Active branch: {gitBundle.branchName}
            </span>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-900 dark:text-slate-100">
            {gitBundle.fullScript}
          </pre>
        </div>
      </div>

      <BlockerManager blockers={data.blockers} onChange={(blockers) => update('blockers', blockers)} />
    </div>
  );
}
