import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FolderKanban,
  FolderOpen,
  HelpCircle,
  Home,
  Lock,
  LogOut,
  MessageSquareHeart,
  Moon,
  Plus,
  ScanSearch,
  Search,
  Settings,
  Sun,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { AuthUser, ProjectWorkspace, WorkflowState } from '@glider/shared';
import type { EvaluatedProject } from '../api';
import type { ThemeMode } from '../theme';
import gliderLogo from '../assets/glider_logo_ai.png';

interface ProjectSidebarProps {
  user: AuthUser;
  projects: EvaluatedProject[];
  selectedId: string | null;
  showHelp: boolean;
  showSettings: boolean;
  activeNavView: 'home' | 'workspace' | 'open_project' | 'reverse_engineering' | 'prompt_optimizer' | 'settings' | 'help';
  theme: ThemeMode;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenHome: () => void;
  onOpenProjectMenu: () => void;
  onOpenReverseEngineering: () => void;
  onOpenPromptOptimizer: () => void;
  onSelect: (id: string) => void;
  onOpenNewModal: () => void;
  onImportTemplate: (workflow: WorkflowState) => void;
  onRestoreBackup: (projects: ProjectWorkspace[]) => void;
  onDownloadBackup: () => void;
  onDelete: (id: string) => void;
  onToggleHelp: () => void;
  onToggleSettings: () => void;
  onOpenFeedback: () => void;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export function ProjectSidebar({
  user,
  projects,
  selectedId,
  showHelp,
  showSettings,
  activeNavView,
  theme,
  mobileOpen,
  onCloseMobile,
  onOpenHome,
  onOpenProjectMenu,
  onOpenReverseEngineering,
  onOpenPromptOptimizer,
  onSelect,
  onOpenNewModal,
  onImportTemplate,
  onRestoreBackup,
  onDownloadBackup,
  onDelete,
  onToggleHelp,
  onToggleSettings,
  onOpenFeedback,
  onToggleTheme,
  onLogout,
}: ProjectSidebarProps) {
  const [query, setQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const filtered = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const name = p.workflow.projectSetup.name.toLowerCase();
    const desc = p.workflow.projectSetup.description.toLowerCase();
    return name.includes(q) || desc.includes(q);
  });

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed?.backupType === 'full-workspace' && Array.isArray(parsed.projects)) {
        onRestoreBackup(parsed.projects);
      } else {
        const wf = parsed.workflow || parsed;
        if (wf && wf.projectSetup && wf.stackArchitecture) {
          onImportTemplate(wf);
        } else {
          alert('Invalid Glider App Studio JSON blueprint, template, or workspace backup file.');
        }
      }
    } catch {
      alert('Could not parse JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <>
      {/* Mobile / Tablet backdrop overlay */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        aria-label="Projects and navigation"
        className={`fixed inset-y-0 left-0 z-50 flex h-full w-[86vw] max-w-xs shrink-0 flex-col border-r border-slate-200 bg-slate-50 shadow-2xl transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-950 lg:static lg:z-auto lg:w-72 lg:max-w-none lg:translate-x-0 lg:shadow-none ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
      {/* Brand header */}
      <div className="border-b border-slate-200 px-4 py-4 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-700">
              <img
                src={gliderLogo}
                alt="Glider App Studio logo"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                Glider App Studio
              </h1>
              <p className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                From idea to application
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to White (Light) mode' : 'Switch to Dark mode'}
              aria-pressed={theme === 'light'}
              title={theme === 'dark' ? 'Switch to White Mode' : 'Switch to Dark Mode'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-white cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-700" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[10px] font-semibold text-indigo-800 dark:text-indigo-300">
          <span className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 dark:border-indigo-500/30 dark:bg-indigo-500/15">
            Prompt Builder
          </span>
          <span className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 dark:border-indigo-500/30 dark:bg-indigo-500/15">
            Blueprints
          </span>
          <span className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 dark:border-indigo-500/30 dark:bg-indigo-500/15">
            Workflows
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenHome}
            aria-current={activeNavView === 'home' ? 'page' : undefined}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              activeNavView === 'home'
                ? 'border-indigo-600 bg-indigo-700 text-white dark:border-indigo-400 dark:bg-indigo-600'
                : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Home
          </button>
          <button
            type="button"
            onClick={onOpenProjectMenu}
            aria-current={activeNavView === 'open_project' ? 'page' : undefined}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              activeNavView === 'open_project'
                ? 'border-cyan-700 bg-cyan-800 text-white dark:border-cyan-400 dark:bg-cyan-600'
                : 'border-slate-300 bg-white text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Open
          </button>
          <button
            type="button"
            onClick={onOpenReverseEngineering}
            aria-current={activeNavView === 'reverse_engineering' ? 'page' : undefined}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              activeNavView === 'reverse_engineering'
                ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-600'
                : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <ScanSearch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Reverse Eng.
          </button>
          <button
            type="button"
            onClick={onOpenPromptOptimizer}
            aria-current={activeNavView === 'prompt_optimizer' ? 'page' : undefined}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
              activeNavView === 'prompt_optimizer'
                ? 'border-amber-700 bg-amber-700 text-white dark:border-amber-400 dark:bg-amber-600'
                : 'border-slate-300 bg-white text-slate-800 hover:border-amber-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Optimizer
          </button>
        </div>

        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={onOpenNewModal}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Project
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import JSON template or restore workspace backup"
            aria-label="Import JSON template or restore workspace backup"
            className="inline-flex items-center justify-center rounded-lg border border-slate-400 bg-white px-2.5 py-2 text-xs text-slate-700 transition hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-400 dark:hover:text-white cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDownloadBackup}
            title="Download full workspace JSON backup"
            aria-label="Download full workspace JSON backup"
            className="inline-flex items-center justify-center rounded-lg border border-slate-400 bg-white px-2.5 py-2 text-xs text-slate-700 transition hover:border-emerald-600 hover:text-emerald-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-400 dark:hover:text-emerald-300 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            aria-label="Filter projects"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter projects..."
            className="w-full rounded-lg border border-slate-400 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
          />
        </div>
      </div>

      {/* Project list */}
      <nav aria-label="Project list" className="flex-1 space-y-1.5 overflow-y-auto p-3">
        <div className="flex items-center justify-between px-1.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <span>My Projects ({filtered.length})</span>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold normal-case text-emerald-800 dark:text-emerald-300">
            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
            Private
          </span>
        </div>

        {filtered.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
            No matching projects.
          </div>
        )}

        {filtered.map((project) => {
          const isSelected = project.id === selectedId && !showHelp && !showSettings;
          const ev = project.evaluation;
          const name = project.workflow.projectSetup.name.trim() || 'Untitled Project';
          const promptDone = ev.milestones.promptGeneration.completed;
          const verifyDone = ev.milestones.implementationVerification.completed;

          return (
            <div
              key={project.id}
              role="button"
              tabIndex={0}
              aria-current={isSelected ? 'page' : undefined}
              onClick={() => onSelect(project.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(project.id);
                }
              }}
              className={`group relative cursor-pointer rounded-xl border p-3 transition ${
                isSelected
                  ? 'border-indigo-600 bg-indigo-50 shadow-xs dark:border-indigo-500 dark:bg-indigo-500/15'
                  : 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-600 dark:hover:bg-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderKanban
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{name}</span>
                </div>
                {project.accessRole !== 'viewer' && project.accessRole !== 'editor' ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(project.id);
                    }}
                    title="Delete project"
                    aria-label={`Delete project ${name}`}
                    className="opacity-70 transition group-hover:opacity-100 focus:opacity-100 rounded p-1 text-slate-600 hover:bg-rose-100 hover:text-rose-800 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-200 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded border border-indigo-400 bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-indigo-900 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200">
                    <Users className="h-2.5 w-2.5" aria-hidden="true" />
                    Shared
                  </span>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
                <span>
                  {ev.completedCount}/{ev.totalSteps} steps
                </span>
                <span>{ev.progressPercent}%</span>
              </div>

              <div
                className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                role="progressbar"
                aria-valuenow={ev.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${name} workflow progress`}
              >
                <div
                  className={`h-full rounded-full transition-all ${
                    ev.hasBlockers
                      ? 'bg-rose-600 dark:bg-rose-500'
                      : verifyDone
                        ? 'bg-emerald-600 dark:bg-emerald-400'
                        : 'bg-indigo-600 dark:bg-indigo-500'
                  }`}
                  style={{ width: `${ev.progressPercent}%` }}
                />
              </div>

              <div className="mt-2 flex items-center gap-2 text-[10px] font-semibold">
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                    promptDone
                      ? 'border-indigo-300 bg-indigo-100 text-indigo-900 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                  Prompt
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                    verifyDone
                      ? 'border-emerald-400 bg-emerald-100 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                      : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                  Verified
                </span>
              </div>
            </div>
          );
        })}
      </nav>

      {/* Account, Settings, Help Guide & Storage footer */}
      <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
        {/* Signed-in User Card */}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-bold text-slate-900 dark:text-white">{user.name}</span>
              <span className="rounded border border-indigo-400 bg-indigo-100 px-1.5 py-0.2 text-[9px] font-bold uppercase text-indigo-900 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200">
                {user.plan}
              </span>
            </div>
            <div className="truncate text-[10px] text-slate-600 dark:text-slate-300">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-rose-100 hover:text-rose-800 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-200 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleSettings}
            aria-pressed={showSettings}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
              showSettings
                ? 'border-indigo-600 bg-indigo-700 text-white dark:border-indigo-400 dark:bg-indigo-600 dark:text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={onToggleHelp}
            aria-pressed={showHelp}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
              showHelp
                ? 'border-indigo-600 bg-indigo-700 text-white dark:border-indigo-400 dark:bg-indigo-600 dark:text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-white'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Help Guide</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenFeedback}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-amber-500 hover:text-amber-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-amber-400 dark:hover:text-amber-200 cursor-pointer"
        >
          <MessageSquareHeart className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>Send Feedback</span>
        </button>

        <div className="border-t border-slate-200 pt-2 text-center text-[10px] leading-snug text-slate-600 dark:border-slate-800 dark:text-slate-300">
          <div className="font-semibold text-slate-800 dark:text-slate-200">A product of Nexawaretech LLC</div>
          <div>&copy; {new Date().getFullYear()} Nexawaretech LLC. All rights reserved.</div>
        </div>
      </div>
    </aside>
    </>
  );
}
