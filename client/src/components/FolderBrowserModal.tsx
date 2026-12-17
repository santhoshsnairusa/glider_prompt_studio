import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Home,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { api, type BrowseDirectoryResponse } from '../api';

interface FolderBrowserModalProps {
  open: boolean;
  initialPath?: string;
  onClose: () => void;
  onSelect: (selectedPath: string) => void;
}

export function FolderBrowserModal({
  open,
  initialPath,
  onClose,
  onSelect,
}: FolderBrowserModalProps) {
  const [data, setData] = useState<BrowseDirectoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pathInput, setPathInput] = useState('');
  const [filter, setFilter] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const loadDirectory = useCallback(async (targetPath?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.browseDirectory(targetPath);
      setData(res);
      setPathInput(res.currentPath);
      setFilter('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to browse directory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadDirectory(initialPath);
    setShowNewFolder(false);
    setNewFolderName('');
  }, [open, initialPath, loadDirectory]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredDirs = useMemo(() => {
    if (!data) return [];
    const q = filter.trim().toLowerCase();
    if (!q) return data.directories;
    return data.directories.filter((d) => d.name.toLowerCase().includes(q));
  }, [data, filter]);

  if (!open) return null;

  const handlePathSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pathInput.trim()) {
      void loadDirectory(pathInput.trim());
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !newFolderName.trim()) return;
    setCreatingFolder(true);
    setError(null);
    try {
      const res = await api.createDirectory(data.currentPath, newFolderName.trim());
      setNewFolderName('');
      setShowNewFolder(false);
      await loadDirectory(res.createdPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create folder');
    } finally {
      setCreatingFolder(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="folder-browser-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-2.5 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            <div>
              <h3 id="folder-browser-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Browse Local Workspace Folder
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Navigate drives, create a new project folder, or select an existing local directory.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close folder browser"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Drives & Quick Locations */}
        {data && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70">
            {data.drives.map((drive) => (
              <button
                key={drive}
                type="button"
                onClick={() => void loadDirectory(drive)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-bold transition cursor-pointer ${
                  data.currentPath.toLowerCase().startsWith(drive.toLowerCase())
                    ? 'border-indigo-600 bg-indigo-100 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                <HardDrive className="h-3 w-3" aria-hidden="true" />
                {drive}
              </button>
            ))}

            <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" aria-hidden="true" />

            {data.quickPaths.map((qp) => (
              <button
                key={qp.path}
                type="button"
                onClick={() => void loadDirectory(qp.path)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 cursor-pointer"
              >
                <Home className="h-3 w-3" aria-hidden="true" />
                {qp.label}
              </button>
            ))}
          </div>
        )}

        {/* Path Navigation & Breadcrumbs */}
        <div className="space-y-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <form onSubmit={handlePathSubmit} className="flex items-center gap-2">
            <button
              type="button"
              disabled={!data?.parentPath || loading}
              onClick={() => data?.parentPath && void loadDirectory(data.parentPath)}
              title="Go up one folder"
              aria-label="Go up one folder"
              className="inline-flex items-center justify-center rounded-lg border border-slate-400 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:border-indigo-600 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <input
              type="text"
              aria-label="Current directory path"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              className="flex-1 rounded-lg border border-slate-400 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
            >
              Go
            </button>
          </form>

          {data && data.breadcrumbs.length > 0 && (
            <nav aria-label="Folder breadcrumbs" className="flex flex-wrap items-center gap-1 text-xs">
              {data.breadcrumbs.map((crumb, idx) => (
                <div key={crumb.path} className="inline-flex items-center gap-1">
                  {idx > 0 && (
                    <ChevronRight className="h-3 w-3 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    onClick={() => void loadDirectory(crumb.path)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[11px] transition cursor-pointer ${
                      idx === data.breadcrumbs.length - 1
                        ? 'bg-indigo-100 font-bold text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-200'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {crumb.label}
                  </button>
                </div>
              ))}
            </nav>
          )}

          {/* Filter & New Folder toolbar */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div className="relative flex-1 min-w-[180px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter folders"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter folders in current directory..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowNewFolder((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-600 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200 cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              New Folder
            </button>
          </div>

          {showNewFolder && (
            <form onSubmit={handleCreateFolder} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                autoFocus
                aria-label="New folder name"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Enter new folder name (e.g., my-new-app)..."
                className="flex-1 rounded-lg border border-indigo-500 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none dark:border-indigo-400 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={creatingFolder || !newFolderName.trim()}
                className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 cursor-pointer"
              >
                {creatingFolder ? 'Creating...' : 'Create'}
              </button>
              <button
                type="button"
                onClick={() => setShowNewFolder(false)}
                className="rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </form>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-400 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {error}
            </div>
          )}
        </div>

        {/* Directory List */}
        <div className="min-h-[220px] flex-1 overflow-y-auto px-3 py-2">
          {loading ? (
            <div className="flex h-48 items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              Loading folders...
            </div>
          ) : filteredDirs.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-1 text-center text-xs text-slate-600 dark:text-slate-300">
              <Folder className="h-6 w-6 text-slate-400" aria-hidden="true" />
              <span>{filter ? 'No matching subfolders.' : 'No subfolders inside this directory.'}</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                You can select this directory as-is or create a new subfolder above.
              </span>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {filteredDirs.map((dir) => (
                <li key={dir.path}>
                  <div className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition hover:bg-slate-100 dark:hover:bg-slate-800/80">
                    <button
                      type="button"
                      onClick={() => void loadDirectory(dir.path)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                    >
                      <Folder className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span className="truncate font-mono">{dir.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(dir.path);
                        onClose();
                      }}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 opacity-85 transition hover:border-indigo-600 hover:text-indigo-700 group-hover:opacity-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 cursor-pointer"
                    >
                      Select
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/75">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Current Folder
            </div>
            <div className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
              {data?.currentPath || pathInput || '—'}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-400 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!data?.currentPath}
              onClick={() => {
                if (data?.currentPath) {
                  onSelect(data.currentPath);
                  onClose();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Select This Folder
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
