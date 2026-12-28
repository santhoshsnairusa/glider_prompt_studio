import { useEffect, useRef } from 'react';
import {
  BarChart3,
  ListTree,
  Palette,
  Pin,
  PinOff,
  Settings,
  X,
} from 'lucide-react';
import type {
  LegendEntry,
  NavigatorTabId,
  PromptInsightsReport,
  PromptSection,
  PromptTheme,
} from '@glider/shared';
import { PromptLegend } from './PromptLegend';
import { PromptOutline } from './PromptOutline';
import { PromptInsights } from './PromptInsights';

export interface PromptNavigatorProps {
  open: boolean;
  pinned: boolean;
  width: number;
  fullHeight?: boolean;
  activeTab: NavigatorTabId;
  theme: PromptTheme;
  sections: PromptSection[];
  legendEntries: LegendEntry[];
  insights: PromptInsightsReport;
  activeCategoryId: string | null;
  activeLineNumber: number | null;
  selectedOccurrenceIndex: number;
  disabledCategories: ReadonlySet<string>;
  collapsedSectionIds: ReadonlySet<string>;
  showOccurrenceCounts: boolean;
  hasTemplateRequiredSections: boolean;
  onChangeTab: (tab: NavigatorTabId) => void;
  onTogglePin: () => void;
  onResizeWidth: (width: number) => void;
  onOpenSettings?: () => void;
  onClose: () => void;
  onSelectCategory: (categoryId: string, direction?: 'first' | 'next' | 'prev') => void;
  onHoverCategory: (categoryId: string | null) => void;
  onToggleCategoryEnabled: (categoryId: string) => void;
  onJumpToLine: (lineNumber: number, categoryId: string) => void;
  onToggleCollapseSection: (sectionId: string) => void;
}

export function PromptNavigator({
  open,
  pinned,
  width,
  fullHeight = false,
  activeTab,
  theme,
  sections,
  legendEntries,
  insights,
  activeCategoryId,
  activeLineNumber,
  selectedOccurrenceIndex,
  disabledCategories,
  collapsedSectionIds,
  showOccurrenceCounts,
  hasTemplateRequiredSections,
  onChangeTab,
  onTogglePin,
  onResizeWidth,
  onOpenSettings,
  onClose,
  onSelectCategory,
  onHoverCategory,
  onToggleCategoryEnabled,
  onJumpToLine,
  onToggleCollapseSection,
}: PromptNavigatorProps) {
  const resizingRef = useRef(false);

  // Escape closes unpinned navigator
  useEffect(() => {
    if (!open || pinned) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, pinned, onClose]);

  if (!open) return null;

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    resizingRef.current = true;
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      const next = Math.min(420, Math.max(260, startW + (startX - ev.clientX)));
      onResizeWidth(next);
    };
    const onUp = () => {
      resizingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const panelBody = (
    <div
      style={{
        backgroundColor: theme.colors.legendBackground,
        borderColor: theme.colors.editorBorder,
        color: theme.colors.defaultText,
      }}
      className="flex h-full flex-col overflow-hidden"
    >
      {/* Header */}
      <div
        style={{ borderColor: theme.colors.editorBorder }}
        className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2"
      >
        <div className="flex items-center gap-1.5">
          <Palette className="h-4 w-4" style={{ color: theme.colors.activeLegendBorder }} aria-hidden="true" />
          <span className="text-xs font-bold">
            {activeTab === 'outline'
              ? 'Prompt Outline'
              : activeTab === 'insights'
                ? 'Prompt Insights'
                : 'Color Legend'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePin}
            aria-pressed={pinned}
            title={pinned ? 'Unpin panel (Escape can close)' : 'Pin panel open'}
            style={{ color: pinned ? theme.colors.activeLegendBorder : theme.colors.lineNumbers }}
            className="rounded p-1 hover:opacity-100 cursor-pointer"
          >
            {pinned ? <Pin className="h-3.5 w-3.5" aria-hidden="true" /> : <PinOff className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              title="Prompt Editor Theme & Appearance Settings"
              aria-label="Open prompt editor theme settings"
              style={{ color: theme.colors.lineNumbers }}
              className="rounded p-1 hover:opacity-100 cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close prompt navigator panel"
            style={{ color: theme.colors.lineNumbers }}
            className="rounded p-1 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 3 Navigator Tabs: Outline | Legend | Insights */}
      <div
        role="tablist"
        aria-label="Prompt navigator tabs"
        style={{ borderColor: theme.colors.editorBorder, backgroundColor: theme.colors.editorBackground }}
        className="grid shrink-0 grid-cols-3 border-b p-1 text-[11px]"
      >
        {(
          [
            { id: 'outline', label: 'Outline', Icon: ListTree },
            { id: 'legend', label: 'Legend', Icon: Palette },
            { id: 'insights', label: 'Insights', Icon: BarChart3 },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeTab(id)}
              style={{
                backgroundColor: active ? theme.colors.legendHoverBackground : 'transparent',
                color: active ? theme.colors.activeLegendBorder : theme.colors.lineNumbers,
              }}
              className="inline-flex items-center justify-center gap-1 rounded py-1 font-semibold cursor-pointer"
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="min-h-0 flex-1 overflow-hidden p-2.5">
        {activeTab === 'outline' && (
          <PromptOutline
            sections={sections}
            theme={theme}
            collapsedSectionIds={collapsedSectionIds}
            missingRequiredSections={insights.missingRequiredSections}
            activeLineNumber={activeLineNumber}
            onJumpToLine={onJumpToLine}
            onToggleCollapseSection={onToggleCollapseSection}
          />
        )}
        {activeTab === 'legend' && (
          <PromptLegend
            entries={legendEntries}
            theme={theme}
            activeCategoryId={activeCategoryId}
            selectedOccurrenceIndex={selectedOccurrenceIndex}
            disabledCategories={disabledCategories}
            showOccurrenceCounts={showOccurrenceCounts}
            hasTemplateRequiredSections={hasTemplateRequiredSections}
            onSelectCategory={onSelectCategory}
            onHoverCategory={onHoverCategory}
            onToggleCategoryEnabled={onToggleCategoryEnabled}
          />
        )}
        {activeTab === 'insights' && <PromptInsights insights={insights} theme={theme} />}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Docked Resizable Panel (>= lg) */}
      <aside
        aria-label="Prompt navigator and semantic color legend"
        style={{ width: `${width}px`, borderColor: theme.colors.editorBorder }}
        className={`relative hidden shrink-0 overflow-hidden rounded-lg border lg:block ${
          fullHeight ? 'h-full max-h-none' : 'max-h-[640px]'
        }`}
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize navigator panel"
          onMouseDown={startResize}
          className="absolute inset-y-0 left-0 z-10 w-1.5 cursor-col-resize hover:bg-cyan-400/50"
        />
        {panelBody}
      </aside>

      {/* Tablet Overlay / Mobile Bottom Sheet (< lg) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Prompt navigator panel"
        className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/60 backdrop-blur-xs lg:hidden"
        onClick={(e) => {
          if (e.target === e.currentTarget && !pinned) onClose();
        }}
      >
        <div className="h-[75dvh] w-full overflow-hidden rounded-t-2xl border-t shadow-2xl sm:h-full sm:w-80 sm:rounded-none sm:border-l">
          {panelBody}
        </div>
      </div>
    </>
  );
}
