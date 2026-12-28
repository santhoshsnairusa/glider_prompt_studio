import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, FolderOpen, Search, X } from 'lucide-react';
import type { UserPlan } from '@glider/shared';
import type { EvaluatedProject } from '../../api';
import {
  NAVIGATION_ITEMS,
  hasEntitlement,
  type AppRouteId,
} from '../../design-system/entitlements';

export interface CommandPaletteProps {
  open: boolean;
  userPlan?: UserPlan;
  projects: EvaluatedProject[];
  onClose: () => void;
  onNavigate: (route: AppRouteId) => void;
  onSelectProject: (projectId: string) => void;
}

export function CommandPalette({
  open,
  userPlan,
  projects,
  onClose,
  onNavigate,
  onSelectProject,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NAVIGATION_ITEMS.filter((item) => {
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q)
      );
    }).slice(0, 10);
  }, [query]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (!q) return true;
        return (
          p.workflow.projectSetup.name.toLowerCase().includes(q) ||
          p.workflow.projectSetup.description.toLowerCase().includes(q)
        );
      })
      .slice(0, 5);
  }, [projects, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global search and command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/65 px-4 pt-16 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search modules, workflow stages, or projects..."
            aria-label="Search modules and projects"
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-3">
          {filteredProjects.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Projects
              </div>
              <div className="space-y-0.5">
                {filteredProjects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectProject(p.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs hover:bg-cyan-50 dark:hover:bg-cyan-950/40 cursor-pointer"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FolderOpen className="h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                      <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {p.workflow.projectSetup.name || 'Untitled Project'}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {p.evaluation.completedCount}/{p.evaluation.totalSteps}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Navigation &amp; Commands
            </div>
            <div className="space-y-0.5">
              {filteredRoutes.map((item) => {
                const entitled = !item.feature || hasEntitlement(userPlan, item.feature);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs hover:bg-cyan-50 dark:hover:bg-cyan-950/40 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.label}
                        </span>
                        {!entitled && (
                          <span className="rounded bg-violet-100 px-1.5 py-0.2 text-[9px] font-bold uppercase text-violet-900 dark:bg-violet-950 dark:text-violet-200">
                            Upgrade
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {item.shortDescription}
                      </p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
