import { useState } from 'react';
import { CheckCircle2, FolderOpen, HardDrive, RefreshCw, Unplug } from 'lucide-react';
import { slugify, type ProjectSetupData, type StepEvaluation } from '@glider/shared';
import {
  isBrowserDirectoryPickerSupported,
  type LocalFolderBinding,
  type LocalSyncSummary,
} from '../../services/localWorkspaceFs';
import { BlockerManager, MissingInfoCallout } from '../StatusBadge';
import { FolderBrowserModal } from '../FolderBrowserModal';

interface ProjectSetupStepProps {
  data: ProjectSetupData;
  evaluation: StepEvaluation;
  serverLocalFsAvailable: boolean;
  localFolderBinding: LocalFolderBinding | null;
  lastLocalSync: LocalSyncSummary | null;
  syncingLocal: boolean;
  onConnectLocalFolder: () => Promise<void>;
  onDisconnectLocalFolder: () => Promise<void>;
  onSyncLocalFiles: () => Promise<void>;
  onChange: (next: ProjectSetupData) => void;
}

export function ProjectSetupStep({
  data,
  evaluation,
  serverLocalFsAvailable,
  localFolderBinding,
  lastLocalSync,
  syncingLocal,
  onConnectLocalFolder,
  onDisconnectLocalFolder,
  onSyncLocalFiles,
  onChange,
}: ProjectSetupStepProps) {
  const [browserOpen, setBrowserOpen] = useState(false);
  const browserPickerSupported = isBrowserDirectoryPickerSupported();
  const update = <K extends keyof ProjectSetupData>(key: K, value: ProjectSetupData[K]) => {
    const next = { ...data, [key]: value };
    if (key === 'name' && (!data.slug || data.slug === slugify(data.name))) {
      next.slug = slugify(String(value));
    }
    onChange(next);
  };

  const labelClass = 'block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300';
  const inputClass =
    'mt-1.5 w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400';

  return (
    <div className="space-y-6">
      <MissingInfoCallout missingInfo={evaluation.missingInfo} blockers={evaluation.blockers} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div>
          <label htmlFor="setup-name" className={labelClass}>
            Project Name <span className="text-rose-700 dark:text-rose-400">*</span>
          </label>
          <input
            id="setup-name"
            type="text"
            value={data.name}
            onChange={(e) => update('name', e.target.value)}
            placeholder="e.g., Nexa Order Portal"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="setup-slug" className={labelClass}>
            Project Slug
          </label>
          <input
            id="setup-slug"
            type="text"
            value={data.slug}
            onChange={(e) => update('slug', slugify(e.target.value))}
            placeholder="nexa-order-portal"
            className={`${inputClass} font-mono`}
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="setup-path" className={labelClass}>
            Local Workspace Path (Your Machine) <span className="text-rose-700 dark:text-rose-400">*</span>
          </label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <input
              id="setup-path"
              type="text"
              value={data.localWorkspacePath}
              onChange={(e) => update('localWorkspacePath', e.target.value)}
              placeholder="e.g., C:\WorkSpace\Nexaware\my-new-project"
              className="w-full min-w-0 rounded-xl border border-slate-400 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 sm:flex-1"
            />
            {serverLocalFsAvailable && (
              <button
                type="button"
                onClick={() => setBrowserOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-indigo-600 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-900 transition hover:bg-indigo-100 dark:border-indigo-400/60 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30 cursor-pointer"
              >
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
                Browse...
              </button>
            )}
            {browserPickerSupported && (
              <button
                type="button"
                onClick={() => void onConnectLocalFolder()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-100 dark:border-emerald-400/60 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30 cursor-pointer"
              >
                <HardDrive className="h-4 w-4" aria-hidden="true" />
                {localFolderBinding ? 'Change Local Folder' : 'Choose Folder on This PC'}
              </button>
            )}
          </div>

          <div className="mt-2 rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                {localFolderBinding ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span>
                      Connected directly to local folder on this machine:{' '}
                      <strong className="font-mono text-emerald-900 dark:text-emerald-300">
                        {localFolderBinding.folderName}
                      </strong>
                    </span>
                  </>
                ) : (
                  <>
                    <HardDrive className="h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                    <span>
                      All project files (scaffolded code, prompts, drafts, workflow spec, verification logs, and exports)
                      are kept locally on <strong>your machine</strong> at this specific folder — never stored on a
                      remote server.
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {(localFolderBinding || (serverLocalFsAvailable && data.localWorkspacePath.trim())) && (
                  <button
                    type="button"
                    disabled={syncingLocal}
                    onClick={() => void onSyncLocalFiles()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${syncingLocal ? 'animate-spin' : ''}`} aria-hidden="true" />
                    Sync Files Now
                  </button>
                )}
                {localFolderBinding && (
                  <button
                    type="button"
                    onClick={() => void onDisconnectLocalFolder()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-rose-500 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:text-rose-300 cursor-pointer"
                  >
                    <Unplug className="h-3 w-3" aria-hidden="true" />
                    Disconnect
                  </button>
                )}
              </div>
            </div>
            {lastLocalSync?.synced && (
              <div className="mt-1.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                Last synced {lastLocalSync.writtenPaths.length} project file(s) into{' '}
                <code className="font-mono">{lastLocalSync.targetLabel}/.glider/</code> at{' '}
                {new Date(lastLocalSync.syncedAt).toLocaleTimeString()}.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="setup-desc" className={labelClass}>
            Project Description <span className="text-rose-700 dark:text-rose-400">*</span>
          </label>
          <textarea
            id="setup-desc"
            rows={3}
            value={data.description}
            onChange={(e) => update('description', e.target.value)}
            placeholder="What is this project, who uses it, and what core problem does it solve?"
            className={inputClass}
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="setup-goals" className={labelClass}>
            Goals &amp; Success Outcomes
          </label>
          <textarea
            id="setup-goals"
            rows={2}
            value={data.goals}
            onChange={(e) => update('goals', e.target.value)}
            placeholder="Key business or technical outcomes (e.g., sub-200ms API p95, audit trail, zero-downtime migration)..."
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="setup-env" className={labelClass}>
            Target Environment
          </label>
          <select
            id="setup-env"
            value={data.targetEnvironment}
            onChange={(e) => update('targetEnvironment', e.target.value as ProjectSetupData['targetEnvironment'])}
            className={inputClass}
          >
            <option value="fullstack">Full-Stack Web Application</option>
            <option value="web">Frontend Web App</option>
            <option value="api">Backend API / Microservice</option>
            <option value="mobile">Mobile App</option>
            <option value="desktop">Desktop App</option>
            <option value="cli">CLI / Automation Tool</option>
            <option value="library">Shared Package / SDK</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="setup-owner" className={labelClass}>
              Owner / Team
            </label>
            <input
              id="setup-owner"
              type="text"
              value={data.owner}
              onChange={(e) => update('owner', e.target.value)}
              placeholder="Platform Team"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="setup-visibility" className={labelClass}>
              Visibility
            </label>
            <select
              id="setup-visibility"
              value={data.visibility}
              onChange={(e) => update('visibility', e.target.value as ProjectSetupData['visibility'])}
              className={inputClass}
            >
              <option value="private">Private</option>
              <option value="internal">Internal</option>
              <option value="public">Public</option>
            </select>
          </div>
        </div>
      </div>

      <BlockerManager blockers={data.blockers} onChange={(blockers) => update('blockers', blockers)} />

      <FolderBrowserModal
        open={browserOpen}
        initialPath={data.localWorkspacePath}
        onClose={() => setBrowserOpen(false)}
        onSelect={(selected) => update('localWorkspacePath', selected)}
      />
    </div>
  );
}
