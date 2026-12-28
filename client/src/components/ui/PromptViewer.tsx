import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Maximize2,
  Minimize2,
  Palette,
  Pencil,
  X,
} from 'lucide-react';
import {
  computePromptInsights,
  getSemanticCategoryAtCursor,
  parsePromptDocument,
  type NavigatorTabId,
} from '@glider/shared';
import { usePromptTheme } from '../../features/prompt-editor/hooks/usePromptTheme';
import { PromptCompactLegend } from '../../features/prompt-editor/components/PromptCompactLegend';
import { PromptNavigator } from '../../features/prompt-editor/components/PromptNavigator';
import { PromptSemanticCanvas } from '../../features/prompt-editor/components/PromptSemanticCanvas';

export interface PromptViewerProps {
  text: string;
  onChange?: (next: string) => void;
  readOnly?: boolean;
  title?: string;
  showLineNumbers?: boolean;
  showLegend?: boolean;
  showCopyButton?: boolean;
  allowFullScreen?: boolean;
  fullScreenOpen?: boolean;
  onFullScreenOpenChange?: (open: boolean) => void;
  maxHeightClass?: string;
  emptyMessage?: string;
  ariaLabel?: string;
  expectedRequiredSections?: string[];
  isSynthesizedFromMetadata?: boolean;
  /** Optional externally controlled navigator open state */
  navigatorOpen?: boolean;
  onNavigatorOpenChange?: (open: boolean) => void;
  /** Optional external cursor line & category sync */
  externalActiveLine?: number | null;
  externalActiveCategory?: string | null;
  onJumpToLineExternal?: (lineNumber: number) => void;
}

type FullScreenViewMode = 'edit' | 'split' | 'review';

/**
 * GPS-UI-001 Reusable Semantic Prompt Viewer with Glider Midnight default theme,
 * Compact Legend, Dockable/Resizable 3-Tab Prompt Navigator (Outline, Legend, Insights),
 * and Editable Full Screen Mode that temporarily hides all surrounding UI components.
 */
export function PromptViewer({
  text,
  onChange,
  readOnly = false,
  title,
  showLegend = true,
  showCopyButton = false,
  allowFullScreen = true,
  fullScreenOpen: controlledFullScreen,
  onFullScreenOpenChange,
  maxHeightClass = 'max-h-[540px]',
  emptyMessage = 'No prompt content to display yet.',
  expectedRequiredSections,
  isSynthesizedFromMetadata = false,
  navigatorOpen: controlledNavOpen,
  onNavigatorOpenChange,
  externalActiveLine = null,
  externalActiveCategory = null,
  onJumpToLineExternal,
}: PromptViewerProps) {
  const {
    preferences,
    theme,
    disabledCategorySet,
    updatePreferences,
    toggleCategoryEnabled,
    openPromptThemeSettings,
  } = usePromptTheme();

  const isEditable = Boolean(onChange && !readOnly);

  const [localNavOpen, setLocalNavOpen] = useState(
    () => (preferences.rememberPanelVisibility ? preferences.navigatorOpen : false),
  );
  const navOpen = controlledNavOpen !== undefined ? controlledNavOpen : localNavOpen;

  const [localFullScreen, setLocalFullScreen] = useState(false);
  const isFullScreen =
    controlledFullScreen !== undefined ? controlledFullScreen : localFullScreen;

  const [fullScreenMode, setFullScreenMode] = useState<FullScreenViewMode>(
    isEditable ? 'edit' : 'review',
  );
  const [zenHideChrome, setZenHideChrome] = useState(false);
  const fullScreenTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const setFullScreen = useCallback(
    (next: boolean) => {
      if (!next) setZenHideChrome(false);
      if (next && !isEditable) setFullScreenMode('review');
      if (onFullScreenOpenChange) {
        onFullScreenOpenChange(next);
      } else {
        setLocalFullScreen(next);
      }
    },
    [onFullScreenOpenChange, isEditable],
  );

  const setNavOpen = useCallback(
    (next: boolean) => {
      if (onNavigatorOpenChange) {
        onNavigatorOpenChange(next);
      } else {
        setLocalNavOpen(next);
      }
      if (preferences.rememberPanelVisibility) {
        updatePreferences({ navigatorOpen: next });
      }
    },
    [onNavigatorOpenChange, preferences.rememberPanelVisibility, updatePreferences],
  );

  const [activeTab, setActiveTab] = useState<NavigatorTabId>(preferences.defaultNavigatorTab);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [activeLineNumber, setActiveLineNumber] = useState<number | null>(null);
  const [hoveredCategoryId, setHoveredCategoryId] = useState<string | null>(null);
  const [occurrenceIdxByCategory, setOccurrenceIdxByCategory] = useState<Record<string, number>>({});
  const [emphasizedLine, setEmphasizedLine] = useState<number | null>(null);
  const [emphasizedCategory, setEmphasizedCategory] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState(false);
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);

  const doc = useMemo(
    () =>
      parsePromptDocument(text, {
        expectedRequiredSections,
        isSynthesizedFromMetadata,
      }),
    [text, expectedRequiredSections, isSynthesizedFromMetadata],
  );

  const insights = useMemo(
    () => computePromptInsights(text, doc, expectedRequiredSections || []),
    [text, doc, expectedRequiredSections],
  );

  // Sync external editor cursor into legend when autoHighlightActiveCategory is enabled
  useEffect(() => {
    if (!preferences.autoHighlightActiveCategory) return;
    if (externalActiveLine !== null) setActiveLineNumber(externalActiveLine);
    if (externalActiveCategory) setActiveCategoryId(externalActiveCategory);
  }, [externalActiveLine, externalActiveCategory, preferences.autoHighlightActiveCategory]);

  // Configurable keyboard shortcut (default Alt+L) to toggle Color Legend
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetShortcut = preferences.shortcutToggleLegend.toLowerCase();
      if (targetShortcut === 'alt+l' && e.altKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setZenHideChrome(false);
        setActiveTab('legend');
        setNavOpen(!navOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navOpen, preferences.shortcutToggleLegend, setNavOpen]);

  // Lock body scroll and handle Escape while in Full Screen mode
  useEffect(() => {
    if (!isFullScreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zenHideChrome) {
          setZenHideChrome(false);
        } else if (navOpen && !preferences.navigatorPinned) {
          setNavOpen(false);
        } else {
          setFullScreen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullScreen, zenHideChrome, navOpen, preferences.navigatorPinned, setNavOpen, setFullScreen]);

  const handleFullScreenCursorUpdate = (el: HTMLTextAreaElement) => {
    const pos = el.selectionStart || 0;
    const before = el.value.slice(0, pos);
    const linesBefore = before.split(/\r?\n/);
    const lineNumber = linesBefore.length;
    const col = linesBefore[linesBefore.length - 1]?.length || 0;
    setActiveLineNumber(lineNumber);
    if (preferences.autoHighlightActiveCategory) {
      const cat = getSemanticCategoryAtCursor(doc, lineNumber, col);
      if (cat) setActiveCategoryId(cat);
    }
  };

  const jumpCursorInFullScreenTextarea = useCallback(
    (lineNumber: number) => {
      const el = fullScreenTextareaRef.current;
      if (!el) return;
      const lines = text.split(/\r?\n/);
      let offset = 0;
      for (let i = 0; i < Math.min(lineNumber - 1, lines.length); i += 1) {
        offset += lines[i].length + 1;
      }
      el.setSelectionRange(offset, offset);
    },
    [text],
  );

  const flashLine = useCallback(
    (lineNumber: number, categoryId: string | null) => {
      setEmphasizedLine(lineNumber);
      setEmphasizedCategory(categoryId);
      setActiveLineNumber(lineNumber);
      if (categoryId) setActiveCategoryId(categoryId);
      onJumpToLineExternal?.(lineNumber);
      jumpCursorInFullScreenTextarea(lineNumber);
      window.setTimeout(() => {
        setEmphasizedLine((prev) => (prev === lineNumber ? null : prev));
      }, 1800);
    },
    [onJumpToLineExternal, jumpCursorInFullScreenTextarea],
  );

  const handleSelectCategory = useCallback(
    (categoryId: string, direction: 'first' | 'next' | 'prev' = 'first') => {
      const occs = doc.occurrencesByCategory[categoryId] || [];
      setActiveCategoryId(categoryId);
      if (occs.length === 0) return;

      const currentIdx = occurrenceIdxByCategory[categoryId] || 0;
      const nextIdx =
        direction === 'next'
          ? (currentIdx + 1) % occs.length
          : direction === 'prev'
            ? (currentIdx - 1 + occs.length) % occs.length
            : 0;

      setOccurrenceIdxByCategory((prev) => ({ ...prev, [categoryId]: nextIdx }));
      const occ = occs[nextIdx];
      if (occ) {
        const targetLine = doc.lines[occ.lineNumber - 1];
        if (targetLine?.sectionId && collapsedSections.has(targetLine.sectionId)) {
          setCollapsedSections((prev) => {
            const next = new Set(prev);
            next.delete(targetLine.sectionId!);
            return next;
          });
        }
        flashLine(occ.lineNumber, categoryId);
      }
    },
    [doc, occurrenceIdxByCategory, collapsedSections, flashLine],
  );

  const handleToggleCollapseSection = useCallback((sectionId: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }, []);

  const handleCopy = async () => {
    if (!text.trim()) return;
    // Security & Integrity (Section 16): always copy exact original unmodified prompt text
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setClipboardNotice(null);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setClipboardNotice('Copy blocked — press Ctrl+C');
      window.setTimeout(() => setClipboardNotice(null), 2400);
    }
  };

  const handlePaste = async () => {
    if (!isEditable || !onChange) return;
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText) {
        setClipboardNotice('Clipboard is empty');
        window.setTimeout(() => setClipboardNotice(null), 2000);
        return;
      }
      const el = fullScreenTextareaRef.current;
      if (el && text.length > 0) {
        const start = el.selectionStart ?? text.length;
        const end = el.selectionEnd ?? start;
        const nextVal = text.slice(0, start) + clipText + text.slice(end);
        onChange(nextVal);
        window.requestAnimationFrame(() => {
          el.focus();
          const nextPos = start + clipText.length;
          el.setSelectionRange(nextPos, nextPos);
          handleFullScreenCursorUpdate(el);
        });
      } else {
        onChange(clipText);
        window.requestAnimationFrame(() => {
          el?.focus();
        });
      }
      setPasted(true);
      setClipboardNotice(null);
      window.setTimeout(() => setPasted(false), 1500);
    } catch {
      fullScreenTextareaRef.current?.focus();
      setClipboardNotice('Press Ctrl+V in Prompt Text to paste');
      window.setTimeout(() => setClipboardNotice(null), 2600);
    }
  };

  const selectedOccIndex = activeCategoryId ? occurrenceIdxByCategory[activeCategoryId] || 0 : 0;
  const lineCount = Math.max(1, text.split(/\r?\n/).length);

  const fullScreenButton = allowFullScreen ? (
    <button
      type="button"
      disabled={!isEditable && !text.trim()}
      onClick={() => setFullScreen(!isFullScreen)}
      title={isFullScreen ? 'Exit full screen (Esc)' : 'Open editable full screen prompt viewer'}
      aria-label={isFullScreen ? 'Exit full screen prompt viewer' : 'Open full screen prompt viewer'}
      style={{
        borderColor: theme.colors.editorBorder,
        color: theme.colors.defaultText,
      }}
      className="inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
    >
      {isFullScreen ? (
        <>
          <Minimize2 className="h-3 w-3" aria-hidden="true" />
          Exit Full Screen
        </>
      ) : (
        <>
          <Maximize2 className="h-3 w-3" aria-hidden="true" />
          Full Screen
        </>
      )}
    </button>
  ) : null;

  const renderFullScreenEditablePane = () => (
    <div
      style={{
        backgroundColor: theme.colors.editorBackground,
        borderColor: theme.colors.editorBorder,
        borderRadius: '8px',
      }}
      className="flex min-h-0 flex-1 flex-col overflow-hidden border"
    >
      {/* Prompt Text Header with Copy / Paste */}
      <div
        style={{
          backgroundColor: theme.colors.legendBackground,
          borderColor: theme.colors.editorBorder,
        }}
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5"
      >
        <div className="flex items-center gap-2">
          <FileText className="h-3.5 w-3.5" style={{ color: theme.colors.instructions }} aria-hidden="true" />
          <span className="text-xs font-semibold" style={{ color: theme.colors.defaultText }}>
            Prompt Text
          </span>
          <span className="font-mono text-[10px]" style={{ color: theme.colors.lineNumbers }}>
            {lineCount} {lineCount === 1 ? 'line' : 'lines'} · {text.length.toLocaleString()} chars
          </span>
          {clipboardNotice && (
            <span className="text-[11px] font-medium text-amber-400" role="status">
              {clipboardNotice}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!text.trim()}
            onClick={() => void handleCopy()}
            title="Copy raw prompt text to clipboard"
            style={{
              borderColor: theme.colors.editorBorder,
              backgroundColor: theme.colors.editorBackground,
              color: theme.colors.defaultText,
            }}
            className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePaste()}
            title="Paste text from clipboard into Prompt Text"
            style={{
              borderColor: theme.colors.editorBorder,
              backgroundColor: theme.colors.editorBackground,
              color: theme.colors.instructions,
            }}
            className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold hover:opacity-90 cursor-pointer"
          >
            {pasted ? (
              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            ) : (
              <ClipboardPaste className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{pasted ? 'Pasted' : 'Paste'}</span>
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {preferences.showLineNumbers && (
          <div
            aria-hidden="true"
            style={{
              color: theme.colors.lineNumbers,
              borderColor: theme.colors.editorBorder,
              fontFamily: preferences.fontFamily,
              fontSize: '12px',
              lineHeight: preferences.lineHeight,
            }}
            className="hidden select-none overflow-hidden border-r px-2.5 py-5 text-right sm:block"
          >
            {Array.from({ length: Math.min(lineCount, 600) }).map((_, idx) => (
              <div
                key={idx}
                style={
                  activeLineNumber === idx + 1
                    ? { color: theme.colors.cursor, fontWeight: 700 }
                    : undefined
                }
              >
                {idx + 1}
              </div>
            ))}
          </div>
        )}
        <textarea
          ref={fullScreenTextareaRef}
          value={text}
          onChange={(e) => {
            onChange?.(e.target.value);
            handleFullScreenCursorUpdate(e.target);
          }}
          onClick={(e) => handleFullScreenCursorUpdate(e.currentTarget)}
          onKeyUp={(e) => handleFullScreenCursorUpdate(e.currentTarget)}
          placeholder="Write or paste your prompt text here..."
          aria-label="Full screen Prompt Text"
          style={{
            color: theme.colors.defaultText,
            caretColor: theme.colors.cursor,
            fontFamily: preferences.fontFamily,
            fontSize: `${preferences.fontSize}px`,
            lineHeight: preferences.lineHeight,
            padding: '20px',
          }}
          className={`h-full w-full flex-1 resize-none bg-transparent focus:outline-none ${
            preferences.wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
          }`}
        />
      </div>
    </div>
  );

  const renderViewerBody = (fullHeight: boolean) => {
    const showNav = fullHeight ? navOpen && !zenHideChrome : navOpen;
    const showCompact = showLegend && preferences.showCompactLegend && !(fullHeight && zenHideChrome);

    return (
      <div className={`flex flex-col gap-2 ${fullHeight ? 'min-h-0 flex-1' : ''}`}>
        {showCompact && (
          <PromptCompactLegend
            entries={doc.legendEntries}
            theme={theme}
            activeCategoryId={activeCategoryId}
            disabledCategories={disabledCategorySet}
            showCounts={preferences.showOccurrenceCounts}
            onSelectCategory={(catId) => handleSelectCategory(catId, 'first')}
            onHoverCategory={setHoveredCategoryId}
            onOpenFullLegend={() => {
              setActiveTab('legend');
              setNavOpen(true);
            }}
            extraActions={
              !fullHeight ? (
                <div className="flex items-center gap-1.5">
                  {showCopyButton && (
                    <button
                      type="button"
                      disabled={!text.trim()}
                      onClick={() => void handleCopy()}
                      title="Copy raw prompt text"
                      style={{
                        borderColor: theme.colors.editorBorder,
                        color: theme.colors.defaultText,
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                    >
                      {copied ? (
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  )}
                  {isEditable && (
                    <button
                      type="button"
                      onClick={() => void handlePaste()}
                      title="Paste prompt text from clipboard"
                      style={{
                        borderColor: theme.colors.editorBorder,
                        color: theme.colors.instructions,
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold hover:opacity-90 cursor-pointer"
                    >
                      {pasted ? (
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ClipboardPaste className="h-3 w-3" aria-hidden="true" />
                      )}
                      {pasted ? 'Pasted' : 'Paste'}
                    </button>
                  )}
                  {fullScreenButton}
                </div>
              ) : undefined
            }
          />
        )}

        {(!showLegend || !preferences.showCompactLegend) && !fullHeight && (
          <div className="flex items-center justify-end gap-1.5">
            {showCopyButton && (
              <button
                type="button"
                disabled={!text.trim()}
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            )}
            {isEditable && (
              <button
                type="button"
                onClick={() => void handlePaste()}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                {pasted ? <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" /> : <ClipboardPaste className="h-3 w-3" aria-hidden="true" />}
                {pasted ? 'Pasted' : 'Paste'}
              </button>
            )}
            {fullScreenButton}
            {showLegend && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('legend');
                  setNavOpen(!navOpen);
                }}
                style={{
                  borderColor: navOpen ? theme.colors.activeLegendBorder : theme.colors.editorBorder,
                  backgroundColor: theme.colors.legendBackground,
                  color: theme.colors.instructions,
                }}
                className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                Color Legend
              </button>
            )}
          </div>
        )}

        {/* Main Editable / Semantic Canvas + Dockable Prompt Navigator */}
        <div className={`flex min-w-0 items-stretch gap-3 ${fullHeight ? 'min-h-0 flex-1' : ''}`}>
          {fullHeight && isEditable && fullScreenMode === 'edit' ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {renderFullScreenEditablePane()}
            </div>
          ) : fullHeight && isEditable && fullScreenMode === 'split' ? (
            <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
              {renderFullScreenEditablePane()}
              <div className="flex min-h-0 min-w-0 flex-col">
                <PromptSemanticCanvas
                  doc={doc}
                  theme={theme}
                  preferences={preferences}
                  disabledCategories={disabledCategorySet}
                  collapsedSectionIds={collapsedSections}
                  activeLineNumber={activeLineNumber}
                  hoveredCategoryId={hoveredCategoryId}
                  emphasizedLineNumber={emphasizedLine}
                  emphasizedCategoryId={emphasizedCategory}
                  isSynthesizedFromMetadata={isSynthesizedFromMetadata}
                  maxHeightClass="flex-1 h-full max-h-none"
                  emptyMessage={emptyMessage}
                  onSelectLine={(lineNo, catId) => {
                    setActiveLineNumber(lineNo);
                    jumpCursorInFullScreenTextarea(lineNo);
                    if (preferences.autoHighlightActiveCategory && catId) {
                      setActiveCategoryId(catId);
                    }
                  }}
                  onToggleCollapseSection={handleToggleCollapseSection}
                />
              </div>
            </div>
          ) : (
            <div className={`min-w-0 flex-1 ${fullHeight ? 'flex flex-col min-h-0' : ''}`}>
              <PromptSemanticCanvas
                doc={doc}
                theme={theme}
                preferences={preferences}
                disabledCategories={disabledCategorySet}
                collapsedSectionIds={collapsedSections}
                activeLineNumber={activeLineNumber}
                hoveredCategoryId={hoveredCategoryId}
                emphasizedLineNumber={emphasizedLine}
                emphasizedCategoryId={emphasizedCategory}
                isSynthesizedFromMetadata={isSynthesizedFromMetadata}
                maxHeightClass={fullHeight ? 'flex-1 h-full max-h-none' : maxHeightClass}
                emptyMessage={emptyMessage}
                onSelectLine={(lineNo, catId) => {
                  setActiveLineNumber(lineNo);
                  if (preferences.autoHighlightActiveCategory && catId) {
                    setActiveCategoryId(catId);
                  }
                }}
                onToggleCollapseSection={handleToggleCollapseSection}
              />
            </div>
          )}

          <PromptNavigator
            open={showNav}
            pinned={preferences.navigatorPinned}
            width={preferences.navigatorWidth}
            fullHeight={fullHeight}
            activeTab={activeTab}
            theme={theme}
            sections={doc.sections}
            legendEntries={doc.legendEntries}
            insights={insights}
            activeCategoryId={activeCategoryId}
            activeLineNumber={activeLineNumber}
            selectedOccurrenceIndex={selectedOccIndex}
            disabledCategories={disabledCategorySet}
            collapsedSectionIds={collapsedSections}
            showOccurrenceCounts={preferences.showOccurrenceCounts}
            hasTemplateRequiredSections={Boolean(expectedRequiredSections?.length)}
            onChangeTab={setActiveTab}
            onTogglePin={() => updatePreferences({ navigatorPinned: !preferences.navigatorPinned })}
            onResizeWidth={(w) => updatePreferences({ navigatorWidth: w })}
            onOpenSettings={openPromptThemeSettings}
            onClose={() => setNavOpen(false)}
            onSelectCategory={handleSelectCategory}
            onHoverCategory={setHoveredCategoryId}
            onToggleCategoryEnabled={toggleCategoryEnabled}
            onJumpToLine={(lineNo, catId) => flashLine(lineNo, catId)}
            onToggleCollapseSection={handleToggleCollapseSection}
          />
        </div>
      </div>
    );
  };

  return (
    <>
      {renderViewerBody(false)}

      {/* Full Screen Editable Prompt Workspace (temporarily hides all other app components) */}
      {isFullScreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full screen editable prompt viewer"
          style={{
            backgroundColor: theme.colors.legendBackground,
            color: theme.colors.defaultText,
          }}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden"
        >
          {zenHideChrome ? (
            /* Minimal floating restore bar when temporarily hiding all panels & header */
            <div className="fixed right-4 top-3 z-50 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZenHideChrome(false)}
                style={{
                  borderColor: theme.colors.activeLegendBorder,
                  backgroundColor: theme.colors.legendBackground,
                  color: theme.colors.instructions,
                }}
                className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold shadow-lg hover:opacity-95 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Show Toolbars
              </button>
              <button
                type="button"
                onClick={() => setFullScreen(false)}
                aria-label="Exit full screen"
                style={{
                  borderColor: theme.colors.editorBorder,
                  backgroundColor: theme.colors.legendBackground,
                  color: theme.colors.defaultText,
                }}
                className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold shadow-lg hover:opacity-95 cursor-pointer"
              >
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Exit
              </button>
            </div>
          ) : (
            <header
              style={{
                backgroundColor: theme.colors.legendBackground,
                borderColor: theme.colors.editorBorder,
              }}
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold" style={{ color: theme.colors.defaultText }}>
                    {title || 'Full Screen Prompt Workspace'}
                  </h2>
                  <div
                    className="flex flex-wrap items-center gap-2 font-mono text-[11px]"
                    style={{ color: theme.colors.lineNumbers }}
                  >
                    <span>~{insights.totalEstimatedTokens.toLocaleString()} est. tokens</span>
                    <span>·</span>
                    <span>{insights.totalWords.toLocaleString()} words</span>
                    <span>·</span>
                    <span>{insights.totalSections} sections</span>
                    <span>·</span>
                    <span>{isEditable ? 'Editable' : 'Read-Only'}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isEditable && (
                  <div
                    role="tablist"
                    aria-label="Full screen editor view mode"
                    style={{
                      borderColor: theme.colors.editorBorder,
                      backgroundColor: theme.colors.editorBackground,
                    }}
                    className="inline-flex rounded-md border p-0.5 text-[11px]"
                  >
                    {(
                      [
                        { id: 'edit', label: 'Edit', Icon: Pencil },
                        { id: 'split', label: 'Split', Icon: Columns2 },
                        { id: 'review', label: 'Color View', Icon: Eye },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = fullScreenMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setFullScreenMode(id)}
                          style={{
                            backgroundColor: active ? theme.colors.activeLineBackground : 'transparent',
                            color: active ? theme.colors.activeLegendBorder : theme.colors.lineNumbers,
                          }}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 font-semibold cursor-pointer"
                        >
                          <Icon className="h-3 w-3" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setZenHideChrome(true)}
                  title="Temporarily hide header, legend, and navigator panels (Esc to restore)"
                  style={{
                    borderColor: theme.colors.editorBorder,
                    backgroundColor: theme.colors.editorBackground,
                    color: theme.colors.defaultText,
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Hide Panels</span>
                </button>

                <button
                  type="button"
                  disabled={!text.trim()}
                  onClick={() => void handleCopy()}
                  style={{
                    borderColor: theme.colors.editorBorder,
                    backgroundColor: theme.colors.editorBackground,
                    color: theme.colors.defaultText,
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>

                {isEditable && (
                  <button
                    type="button"
                    onClick={() => void handlePaste()}
                    style={{
                      borderColor: theme.colors.editorBorder,
                      backgroundColor: theme.colors.editorBackground,
                      color: theme.colors.instructions,
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    {pasted ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{pasted ? 'Pasted' : 'Paste'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('legend');
                    setNavOpen(!navOpen);
                  }}
                  aria-pressed={navOpen}
                  style={{
                    borderColor: navOpen ? theme.colors.activeLegendBorder : theme.colors.editorBorder,
                    backgroundColor: theme.colors.editorBackground,
                    color: theme.colors.instructions,
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">{navOpen ? 'Hide Legend' : 'Color Legend'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFullScreen(false)}
                  aria-label="Exit full screen prompt workspace"
                  style={{
                    borderColor: theme.colors.activeLegendBorder,
                    backgroundColor: theme.colors.activeLineBackground,
                    color: theme.colors.defaultText,
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exit Full Screen</span>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </header>
          )}

          {/* Full Viewport Editable / Review Canvas */}
          <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${zenHideChrome ? 'p-2' : 'p-3 sm:p-4'}`}>
            {renderViewerBody(true)}
          </div>
        </div>
      )}
    </>
  );
}
