import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookMarked,
  BookOpen,
  Bot,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Compass,
  Cpu,
  CreditCard,
  Database,
  FileCode2,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  ScanSearch,
  Settings,
  Settings2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { UserPlan } from '@glider/shared';
import {
  NAV_SECTIONS,
  NAVIGATION_ITEMS,
  getRequiredEditionForFeature,
  hasEntitlement,
  type AppRouteId,
  type NavItemConfig,
  type NavSectionId,
} from '../../design-system/entitlements';

const NAV_SECTIONS_STORAGE_KEY = 'glider-nav-sections-v1';

const SECTION_ICON_MAP: Record<NavSectionId, typeof LayoutDashboard> = {
  workspace: Briefcase,
  engineering: Code2,
  resources: BookOpen,
  administration: Sliders,
};

const DEFAULT_OPEN_SECTIONS: Record<NavSectionId, boolean> = {
  workspace: true,
  engineering: false,
  resources: false,
  administration: false,
};

function loadOpenSections(activeSection?: NavSectionId): Record<NavSectionId, boolean> {
  try {
    const raw = window.localStorage.getItem(NAV_SECTIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<NavSectionId, boolean>>;
      return {
        workspace: typeof parsed.workspace === 'boolean' ? parsed.workspace : DEFAULT_OPEN_SECTIONS.workspace,
        engineering: typeof parsed.engineering === 'boolean' ? parsed.engineering : DEFAULT_OPEN_SECTIONS.engineering,
        resources: typeof parsed.resources === 'boolean' ? parsed.resources : DEFAULT_OPEN_SECTIONS.resources,
        administration:
          typeof parsed.administration === 'boolean' ? parsed.administration : DEFAULT_OPEN_SECTIONS.administration,
        ...(activeSection ? { [activeSection]: true } : {}),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...DEFAULT_OPEN_SECTIONS,
    ...(activeSection ? { [activeSection]: true } : {}),
  };
}

const ICON_MAP: Record<NavItemConfig['iconName'], typeof LayoutDashboard> = {
  LayoutDashboard,
  FolderPlus,
  FolderOpen,
  Clock,
  ScanSearch,
  ArrowLeftRight,
  Lightbulb,
  Settings2,
  Cpu,
  Layers,
  FolderGit2,
  ListChecks,
  Sparkles,
  Wand2,
  ShieldCheck,
  FileCode2,
  Compass,
  BookMarked,
  Database,
  BookOpen,
  Settings,
  Bot,
  BarChart3,
  CreditCard,
  Users,
  HelpCircle,
};

export interface NavigationSidebarProps {
  activeRoute: AppRouteId;
  userPlan?: UserPlan;
  hasActiveProject: boolean;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
  onNavigate: (route: AppRouteId) => void;
}

export function NavigationSidebar({
  activeRoute,
  userPlan,
  hasActiveProject,
  collapsed,
  mobileOpen,
  onToggleCollapsed,
  onCloseMobile,
  onNavigate,
}: NavigationSidebarProps) {
  const activeSectionId = useMemo<NavSectionId | undefined>(() => {
    return NAVIGATION_ITEMS.find((item) => item.id === activeRoute)?.section;
  }, [activeRoute]);

  const [openSections, setOpenSections] = useState<Record<NavSectionId, boolean>>(() =>
    loadOpenSections(activeSectionId),
  );

  // Automatically expand the major section that owns the newly selected route
  useEffect(() => {
    if (!activeSectionId) return;
    setOpenSections((prev) => {
      if (prev[activeSectionId]) return prev;
      const next = { ...prev, [activeSectionId]: true };
      try {
        window.localStorage.setItem(NAV_SECTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [activeSectionId]);

  const toggleSection = (sectionId: NavSectionId) => {
    setOpenSections((prev) => {
      const next = { ...prev, [sectionId]: !prev[sectionId] };
      try {
        window.localStorage.setItem(NAV_SECTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const allExpanded = NAV_SECTIONS.every((s) => openSections[s.id]);

  const toggleAllSections = () => {
    const targetOpen = !allExpanded;
    const next: Record<NavSectionId, boolean> = {
      workspace: targetOpen,
      engineering: targetOpen,
      resources: targetOpen,
      administration: targetOpen,
    };
    setOpenSections(next);
    try {
      window.localStorage.setItem(NAV_SECTIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const renderNavBody = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col bg-slate-50 dark:bg-[#0f172a]">
      {!isCollapsed && (
        <div className="flex items-center justify-between border-b border-slate-200/80 px-3 py-1.5 dark:border-slate-800/80">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Menu
          </span>
          <button
            type="button"
            onClick={toggleAllSections}
            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
            title={allExpanded ? 'Collapse all major sections' : 'Expand all major sections'}
          >
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1.5">
        {NAV_SECTIONS.map((section, sectionIdx) => {
          const items = NAVIGATION_ITEMS.filter((i) => i.section === section.id);
          const SectionIcon = SECTION_ICON_MAP[section.id];
          const isOpen = Boolean(openSections[section.id]);
          const hasActiveItem = items.some((i) => i.id === activeRoute);

          return (
            <div
              key={section.id}
              className={
                isCollapsed && sectionIdx > 0
                  ? 'border-t border-slate-200/80 pt-1.5 dark:border-slate-800/80'
                  : undefined
              }
            >
              {/* Collapsible Major Section Header */}
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`nav-section-${section.id}`}
                onClick={() => toggleSection(section.id)}
                title={
                  isCollapsed
                    ? `${section.label} (${isOpen ? 'click to collapse' : 'click to expand'})`
                    : `${isOpen ? 'Collapse' : 'Expand'} ${section.label}`
                }
                className={`group relative flex w-full items-center rounded-md px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isCollapsed ? 'justify-center' : 'justify-between gap-2'
                } ${
                  hasActiveItem && !isOpen
                    ? 'bg-cyan-700/10 text-cyan-900 dark:bg-cyan-500/15 dark:text-cyan-200'
                    : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <SectionIcon
                    className={`h-4 w-4 shrink-0 ${
                      hasActiveItem
                        ? 'text-cyan-700 dark:text-cyan-400'
                        : 'text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200'
                    }`}
                    aria-hidden="true"
                  />
                  {!isCollapsed && <span className="truncate">{section.label}</span>}
                </span>

                {isCollapsed ? (
                  hasActiveItem && !isOpen ? (
                    <span
                      className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-cyan-500"
                      aria-hidden="true"
                    />
                  ) : null
                ) : (
                  <span className="flex shrink-0 items-center gap-1.5">
                    {hasActiveItem && !isOpen && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-cyan-500"
                        title="Contains active page"
                        aria-hidden="true"
                      />
                    )}
                    <span className="rounded bg-slate-200/70 px-1 py-0.2 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                      {items.length}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    )}
                  </span>
                )}
              </button>

              {/* Collapsible Section Items */}
              {isOpen && (
                <ul
                  id={`nav-section-${section.id}`}
                  className={
                    isCollapsed
                      ? 'mt-1 space-y-0.5'
                      : 'mt-1 ml-3 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-800'
                  }
                >
                  {items.map((item) => {
                    const Icon = ICON_MAP[item.iconName];
                    const active = activeRoute === item.id;
                    const entitled = !item.feature || hasEntitlement(userPlan, item.feature);
                    const requiredEdition = item.feature ? getRequiredEditionForFeature(item.feature) : null;
                    const disabledNoProject = Boolean(item.requiresProject && !hasActiveProject);

                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          disabled={disabledNoProject}
                          aria-current={active ? 'page' : undefined}
                          title={
                            isCollapsed
                              ? `${item.label}${!entitled && requiredEdition ? ` (${requiredEdition.shortLabel})` : ''}`
                              : disabledNoProject
                                ? 'Open or create a project first'
                                : item.shortDescription
                          }
                          onClick={() => {
                            onNavigate(item.id);
                            onCloseMobile();
                          }}
                          className={`group flex w-full items-center rounded-md px-2 py-1.5 text-xs font-medium transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                            isCollapsed ? 'justify-center' : 'justify-between gap-2'
                          } ${
                            active
                              ? 'bg-cyan-700/12 font-semibold text-cyan-900 dark:bg-cyan-500/20 dark:text-cyan-200'
                              : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active
                                  ? 'text-cyan-700 dark:text-cyan-300'
                                  : 'text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200'
                              }`}
                              aria-hidden="true"
                            />
                            {!isCollapsed && <span className="truncate">{item.label}</span>}
                          </span>

                          {!isCollapsed && !entitled && requiredEdition && (
                            <span
                              className="inline-flex shrink-0 items-center gap-0.5 rounded border border-violet-500/30 bg-violet-50 px-1 py-0.2 text-[9px] font-bold uppercase text-violet-800 dark:bg-violet-950/60 dark:text-violet-200"
                              title={`Requires ${requiredEdition.label}`}
                            >
                              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                              {requiredEdition.shortLabel}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {/* Collapse / Expand Footer (Desktop) */}
      <div className="hidden border-t border-slate-200 p-2 dark:border-slate-800 lg:block">
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={isCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`flex w-full items-center rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer ${
            isCollapsed ? 'justify-center' : 'gap-2'
          }`}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <>
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              <span>Collapse sidebar</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`hidden shrink-0 border-r border-slate-200 transition-[width] duration-150 dark:border-slate-800 lg:block ${
          collapsed ? 'w-14' : 'w-56'
        }`}
      >
        {renderNavBody(collapsed)}
      </aside>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex h-full w-64 max-w-[85vw] flex-col border-r border-slate-200 bg-slate-50 shadow-2xl dark:border-slate-800 dark:bg-[#0f172a]">
            <div className="flex h-12 items-center justify-between border-b border-slate-200 px-3 dark:border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Navigation
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded p-1 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{renderNavBody(false)}</div>
          </aside>
        </div>
      )}
    </>
  );
}
