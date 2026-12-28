import type { ReactNode } from 'react';
import { GlobalHeader, type GlobalHeaderProps } from './GlobalHeader';
import { NavigationSidebar, type NavigationSidebarProps } from './NavigationSidebar';
import { ContextPanel, type ContextPanelProps } from './ContextPanel';
import { StatusBar, type StatusBarProps } from './StatusBar';

export interface AppShellProps {
  headerProps: GlobalHeaderProps;
  sidebarProps: NavigationSidebarProps;
  contextPanelProps: ContextPanelProps;
  statusBarProps: StatusBarProps;
  children: ReactNode;
}

export function AppShell({
  headerProps,
  sidebarProps,
  contextPanelProps,
  statusBarProps,
  children,
}: AppShellProps) {
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#F8FAFC] text-slate-900 dark:bg-[#111827] dark:text-slate-50">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-cyan-700 focus:px-3 py-1.5 text-xs font-semibold text-white"
      >
        Skip to main content
      </a>

      <GlobalHeader {...headerProps} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavigationSidebar {...sidebarProps} />

        <main
          id="main-workspace"
          className="min-w-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
        >
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>

        <ContextPanel {...contextPanelProps} />
      </div>

      <StatusBar {...statusBarProps} />
    </div>
  );
}
