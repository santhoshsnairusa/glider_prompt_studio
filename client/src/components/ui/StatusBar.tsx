import {
  AlertTriangle,
  Bot,
  Cloud,
  FolderGit2,
  GitBranch,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { APP_VERSION } from '../../design-system/tokens';

export interface StatusBarProps {
  projectName?: string;
  gitBranch?: string;
  syncStatus: 'idle' | 'saving' | 'saved' | 'error';
  localFolderName?: string;
  aiExecutionMode: string;
  selectedModel: string;
  aiConnected?: boolean;
  storageMode: 'mongodb' | 'local-fallback' | 'unknown';
  apiConnected: boolean;
  warningCount: number;
  onOpenSettings?: () => void;
}

export function StatusBar({
  projectName,
  gitBranch,
  syncStatus,
  localFolderName,
  aiExecutionMode,
  selectedModel,
  aiConnected,
  storageMode,
  apiConnected,
  warningCount,
  onOpenSettings,
}: StatusBarProps) {
  return (
    <footer
      aria-label="Application status bar"
      className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-100 px-3 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-[#0b1120] dark:text-slate-300"
    >
      <div className="flex min-w-0 items-center gap-3 overflow-hidden">
        <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-slate-900 dark:text-slate-100">
          <FolderGit2 className="h-3 w-3 shrink-0 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
          <span className="truncate">{projectName || 'No active project'}</span>
        </span>

        {gitBranch && (
          <span className="hidden items-center gap-1 font-mono sm:inline-flex">
            <GitBranch className="h-3 w-3 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <span>{gitBranch}</span>
          </span>
        )}

        <span className="hidden items-center gap-1 md:inline-flex">
          <Cloud
            className={`h-3 w-3 ${
              syncStatus === 'saved'
                ? 'text-emerald-600 dark:text-emerald-400'
                : syncStatus === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-500 dark:text-slate-400'
            }`}
            aria-hidden="true"
          />
          <span>
            {syncStatus === 'saving'
              ? 'Syncing...'
              : syncStatus === 'saved'
                ? localFolderName
                  ? `Synced (${localFolderName})`
                  : 'Synced'
                : syncStatus === 'error'
                  ? 'Sync Error'
                  : 'Ready'}
          </span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenSettings}
          className="hidden items-center gap-1.5 hover:text-cyan-800 dark:hover:text-cyan-300 lg:inline-flex cursor-pointer"
          title="Configure Nexa AI Model & execution mode"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              aiConnected ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
            aria-hidden="true"
          />
          <Bot className="h-3 w-3 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
          <span>{aiExecutionMode}</span>
          <span className="text-slate-400">·</span>
          <span className="font-mono">{selectedModel}</span>
        </button>

        {warningCount > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            <span>{warningCount}</span>
          </span>
        )}

        <span
          className="hidden items-center gap-1 sm:inline-flex"
          title={apiConnected ? `Connected (${storageMode})` : 'API offline'}
        >
          {apiConnected ? (
            <Wifi className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <WifiOff className="h-3 w-3 text-red-600 dark:text-red-400" aria-hidden="true" />
          )}
          <span>{apiConnected ? (storageMode === 'mongodb' ? 'MongoDB' : 'Local Store') : 'Offline'}</span>
        </span>

        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
          v{APP_VERSION}
        </span>
      </div>
    </footer>
  );
}
