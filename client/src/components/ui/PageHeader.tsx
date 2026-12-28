import type { ReactNode } from 'react';
import { Breadcrumb, type BreadcrumbItem } from './Breadcrumb';

export interface PageTabItem {
  id: string;
  label: string;
  badge?: string | number;
  icon?: ReactNode;
}

export interface PageHeaderProps {
  breadcrumbs?: BreadcrumbItem[];
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  tabs?: PageTabItem[];
  activeTabId?: string;
  onSelectTab?: (tabId: string) => void;
}

export function PageHeader({
  breadcrumbs,
  title,
  description,
  badge,
  actions,
  tabs,
  activeTabId,
  onSelectTab,
}: PageHeaderProps) {
  return (
    <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumb items={breadcrumbs} className="mb-2" />
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl">
              {title}
            </h1>
            {badge}
          </div>
          {description && (
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>

      {tabs && tabs.length > 0 && onSelectTab && (
        <div
          role="tablist"
          aria-label={`${title} views`}
          className="mt-4 -mb-4 flex flex-wrap items-center gap-1 border-t border-slate-200/70 pt-2 dark:border-slate-800/70"
        >
          {tabs.map((tab) => {
            const active = tab.id === activeTabId;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-cyan-600 text-cyan-800 dark:border-cyan-400 dark:text-cyan-300'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-100'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
