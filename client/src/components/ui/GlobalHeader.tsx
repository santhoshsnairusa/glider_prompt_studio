import { useState } from 'react';
import {
  Bot,
  ChevronDown,
  Download,
  HelpCircle,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  PanelRight,
  Search,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import type { AuthUser } from '@glider/shared';
import type { AiStatusResponse, EvaluatedProject } from '../../api';
import {
  resolveEditionFromPlan,
  type AppRouteId,
} from '../../design-system/entitlements';
import { PRODUCT_NAME, type DensityMode } from '../../design-system/tokens';
import type { ThemePreference } from '../../theme';
import gliderLogo from '../../assets/glider_logo_ai.png';
import { NotificationCenter, type AppNotification } from './NotificationCenter';

export interface GlobalHeaderProps {
  user: AuthUser;
  projects: EvaluatedProject[];
  activeProject: EvaluatedProject | null;
  aiEngineLabel: string;
  aiStatus?: AiStatusResponse | null;
  themePreference: ThemePreference;
  density: DensityMode;
  contextPanelOpen: boolean;
  notifications: AppNotification[];
  onOpenMobileMenu: () => void;
  onSelectProject: (projectId: string) => void;
  onOpenCommandPalette: () => void;
  onNavigate: (route: AppRouteId) => void;
  onChangeThemePreference: (pref: ThemePreference) => void;
  onChangeDensity: (density: DensityMode) => void;
  onToggleContextPanel: () => void;
  onMarkAllNotificationsRead: () => void;
  onClearNotifications: () => void;
  onDownloadBackup: () => void;
  onTriggerRestoreBackup: () => void;
  onOpenFeedback: () => void;
  onLogout: () => void;
}

export function GlobalHeader({
  user,
  projects,
  activeProject,
  aiEngineLabel,
  aiStatus,
  themePreference,
  density,
  contextPanelOpen,
  notifications,
  onOpenMobileMenu,
  onSelectProject,
  onOpenCommandPalette,
  onNavigate,
  onChangeThemePreference,
  onChangeDensity,
  onToggleContextPanel,
  onMarkAllNotificationsRead,
  onClearNotifications,
  onDownloadBackup,
  onTriggerRestoreBackup,
  onOpenFeedback,
  onLogout,
}: GlobalHeaderProps) {
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const edition = resolveEditionFromPlan(user.plan);

  return (
    <header className="z-20 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-[#111827]">
      {/* Left: Mobile Menu + Brand + Edition + Project Selector */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex shrink-0 items-center gap-2 rounded-md px-1 py-0.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700">
            <img src={gliderLogo} alt="Glider Prompt Studio logo" className="h-full w-full object-contain" />
          </div>
          <span className="hidden text-sm font-bold tracking-tight text-slate-900 dark:text-white sm:inline">
            {PRODUCT_NAME}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('subscription')}
          title={`Current subscription: ${edition.label}`}
          className={`hidden shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide md:inline-flex cursor-pointer ${edition.badgeClass}`}
        >
          {edition.shortLabel}
        </button>

        <span className="hidden h-4 w-px bg-slate-200 dark:bg-slate-700 sm:inline-block" aria-hidden="true" />

        {/* Current Project Selector */}
        <label className="hidden min-w-0 items-center gap-1.5 sm:flex">
          <span className="sr-only">Select active project</span>
          <select
            aria-label="Active project selector"
            value={activeProject?.id || ''}
            onChange={(e) => {
              if (e.target.value) onSelectProject(e.target.value);
            }}
            className="max-w-[180px] truncate rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 focus:border-cyan-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-cyan-400 md:max-w-[220px]"
          >
            {projects.length === 0 ? (
              <option value="">No projects yet</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.workflow.projectSetup.name.trim() || 'Untitled Project'}
                </option>
              ))
            )}
          </select>
        </label>
      </div>

      {/* Center: Global Search / Command Palette Trigger */}
      <div className="hidden flex-1 justify-center px-2 md:flex">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open global search and command palette"
          className="flex w-full max-w-sm items-center justify-between gap-2 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500 transition hover:border-cyan-600 hover:bg-white hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-cyan-400 dark:hover:text-slate-200 cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Search projects, steps, or commands...</span>
          </span>
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right: AI Engine Status + Notifications + Theme + Context Panel + Help + User Menu */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 md:hidden cursor-pointer"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings_ai_engine')}
          title={aiStatus?.reason || 'AI Engine Configuration'}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
            aiStatus?.iconStatus === 'green'
              ? 'border-emerald-500/45 bg-emerald-50/70 text-emerald-900 hover:border-emerald-600 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200'
              : 'border-amber-500/45 bg-amber-50/70 text-amber-900 hover:border-amber-600 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
          }`}
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              aiStatus?.iconStatus === 'green'
                ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.75)]'
                : 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.65)]'
            }`}
            aria-hidden="true"
          />
          <Bot
            className={`h-3.5 w-3.5 shrink-0 ${
              aiStatus?.iconStatus === 'green'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">{aiEngineLabel}</span>
        </button>

        <NotificationCenter
          notifications={notifications}
          onMarkAllRead={onMarkAllNotificationsRead}
          onClearAll={onClearNotifications}
        />

        {/* Theme & Density Menu */}
        <div className="relative">
          <button
            type="button"
            aria-label="Theme and density settings"
            aria-expanded={themeMenuOpen}
            onClick={() => {
              setThemeMenuOpen((v) => !v);
              setAccountMenuOpen(false);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:border-cyan-600 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-cyan-400 cursor-pointer"
            title="Appearance & density"
          >
            {themePreference === 'dark' ? (
              <Moon className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            ) : themePreference === 'light' ? (
              <Sun className="h-4 w-4 text-amber-600" aria-hidden="true" />
            ) : (
              <Monitor className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {themeMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setThemeMenuOpen(false)} />
              <div className="absolute right-0 top-10 z-40 w-52 rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Theme
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'light', label: 'Light', Icon: Sun },
                      { id: 'dark', label: 'Dark', Icon: Moon },
                      { id: 'system', label: 'System', Icon: Monitor },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeThemePreference(id)}
                      className={`flex flex-col items-center gap-1 rounded-md border py-1.5 text-[11px] font-semibold cursor-pointer ${
                        themePreference === id
                          ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-cyan-400 dark:bg-cyan-950/50 dark:text-cyan-200'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Density
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(['comfortable', 'compact'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChangeDensity(d)}
                      className={`rounded-md border py-1.5 text-[11px] font-semibold capitalize cursor-pointer ${
                        density === d
                          ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-cyan-400 dark:bg-cyan-950/50 dark:text-cyan-200'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleContextPanel}
          aria-pressed={contextPanelOpen}
          aria-label="Toggle contextual inspector panel"
          title={contextPanelOpen ? 'Hide right context panel' : 'Show right context panel'}
          className={`hidden h-8 w-8 items-center justify-center rounded-md border sm:inline-flex cursor-pointer ${
            contextPanelOpen
              ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-cyan-400 dark:bg-cyan-950/50 dark:text-cyan-200'
              : 'border-slate-300 bg-white text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
          }`}
        >
          <PanelRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('help')}
          aria-label="Help and documentation"
          title="Help & Documentation"
          className="hidden h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:border-cyan-600 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-cyan-400 sm:inline-flex cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* User Account Menu */}
        <div className="relative">
          <button
            type="button"
            aria-label="User profile and account menu"
            aria-expanded={accountMenuOpen}
            onClick={() => {
              setAccountMenuOpen((v) => !v);
              setThemeMenuOpen(false);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-cyan-400 cursor-pointer"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-cyan-700 text-[10px] font-bold text-white dark:bg-cyan-600">
              {(user.name || user.email).slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden max-w-[100px] truncate lg:inline">{user.name}</span>
            <ChevronDown className="h-3 w-3 text-slate-500" aria-hidden="true" />
          </button>

          {accountMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setAccountMenuOpen(false)} />
              <div className="absolute right-0 top-10 z-40 w-60 rounded-lg border border-slate-200 bg-white p-1.5 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="border-b border-slate-200 px-2.5 py-2 dark:border-slate-800">
                  <div className="truncate font-bold text-slate-900 dark:text-white">{user.name}</div>
                  <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{user.email}</div>
                  <span className={`mt-1 inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold ${edition.badgeClass}`}>
                    {edition.label}
                  </span>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onNavigate('settings');
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    Workspace Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onDownloadBackup();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download Personal Backup
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onTriggerRestoreBackup();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Restore Backup JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenFeedback();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    Send Feedback
                  </button>
                </div>

                <div className="border-t border-slate-200 pt-1 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onLogout();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign Out
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
