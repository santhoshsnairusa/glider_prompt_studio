import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ClipboardPaste, Columns2, Copy, Expand, Eye, FileText, Maximize2, Minimize2, Palette } from 'lucide-react';
import { getSemanticCategoryAtCursor, parsePromptDocument } from '@glider/shared';
import { usePromptTheme } from '../../features/prompt-editor/hooks/usePromptTheme';
import { ActionToolbar, type ToolbarAction } from './ActionToolbar';
import { PromptViewer } from './PromptViewer';

export interface PromptEditorProps {
  title: string;
  onTitleChange?: (next: string) => void;
  value: string;
  onChange: (next: string) => void;
  toolbarActions: ToolbarAction[];
  toolbarRightSlot?: ReactNode;
  leftPanel?: ReactNode;
  rightPanel?: ReactNode;
  placeholder?: string;
  readOnly?: boolean;
  expectedRequiredSections?: string[];
  isSynthesizedFromMetadata?: boolean;
}

/**
 * Standardized 3-panel Prompt Editor workspace (Section 9 + GPS-UI-001)
 * Includes top-right "Color Legend" palette trigger, Glider Midnight styled editor,
 * bidirectional cursor-to-legend sync, and Split / Edit / Color View modes.
 */
export function PromptEditor({
  title,
  onTitleChange,
  value,
  onChange,
  toolbarActions,
  toolbarRightSlot,
  leftPanel,
  rightPanel,
  placeholder = 'Generate or write your coding prompt here...',
  readOnly = false,
  expectedRequiredSections,
  isSynthesizedFromMetadata = false,
}: PromptEditorProps) {
  const { preferences, theme, updatePreferences } = usePromptTheme();
  const [editorMode, setEditorMode] = useState<'markdown' | 'split' | 'plain' | 'preview'>('markdown');
  const [distractionFree, setDistractionFree] = useState(false);
  const [fullScreenReviewOpen, setFullScreenReviewOpen] = useState(false);
  const [navigatorOpen, setNavigatorOpen] = useState(
    () => (preferences.rememberPanelVisibility ? preferences.navigatorOpen : false),
  );
  const [cursorLine, setCursorLine] = useState<number | null>(null);
  const [cursorCategory, setCursorCategory] = useState<string | null>(null);
  const [copiedLocal, setCopiedLocal] = useState(false);
  const [pastedLocal, setPastedLocal] = useState(false);
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const parsedDoc = useMemo(
    () => parsePromptDocument(value, { expectedRequiredSections, isSynthesizedFromMetadata }),
    [value, expectedRequiredSections, isSynthesizedFromMetadata],
  );

  const handleCursorUpdate = (el: HTMLTextAreaElement) => {
    const pos = el.selectionStart || 0;
    const before = el.value.slice(0, pos);
    const linesBefore = before.split(/\r?\n/);
    const lineNumber = linesBefore.length;
    const col = linesBefore[linesBefore.length - 1]?.length || 0;
    setCursorLine(lineNumber);
    setCursorCategory(getSemanticCategoryAtCursor(parsedDoc, lineNumber, col));
  };

  const handleJumpToLineInTextarea = (lineNumber: number) => {
    const el = textareaRef.current;
    if (!el) return;
    const lines = value.split(/\r?\n/);
    let offset = 0;
    for (let i = 0; i < Math.min(lineNumber - 1, lines.length); i += 1) {
      offset += lines[i].length + 1;
    }
    el.setSelectionRange(offset, offset);
  };

  const toggleNavigator = (next: boolean) => {
    setNavigatorOpen(next);
    if (preferences.rememberPanelVisibility) {
      updatePreferences({ navigatorOpen: next });
    }
  };

  const handleCopyPromptText = async () => {
    if (!value.trim()) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedLocal(true);
      setClipboardNotice(null);
      window.setTimeout(() => setCopiedLocal(false), 1600);
    } catch {
      setClipboardNotice('Clipboard copy blocked — press Ctrl+C');
      window.setTimeout(() => setClipboardNotice(null), 2500);
    }
  };

  const handlePastePromptText = async () => {
    if (readOnly) return;
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText) {
        setClipboardNotice('Clipboard is empty');
        window.setTimeout(() => setClipboardNotice(null), 2000);
        return;
      }
      const el = textareaRef.current;
      if (el && value.length > 0) {
        const start = el.selectionStart ?? value.length;
        const end = el.selectionEnd ?? start;
        const nextVal = value.slice(0, start) + clipText + value.slice(end);
        onChange(nextVal);
        window.requestAnimationFrame(() => {
          el.focus();
          const nextPos = start + clipText.length;
          el.setSelectionRange(nextPos, nextPos);
          handleCursorUpdate(el);
        });
      } else {
        onChange(clipText);
        window.requestAnimationFrame(() => {
          el?.focus();
        });
      }
      setPastedLocal(true);
      setClipboardNotice(null);
      window.setTimeout(() => setPastedLocal(false), 1600);
    } catch {
      textareaRef.current?.focus();
      setClipboardNotice('Press Ctrl+V in Prompt Text to paste');
      window.setTimeout(() => setClipboardNotice(null), 2800);
    }
  };

  const lineCount = Math.max(1, value.split(/\r?\n/).length);

  const renderIdeTextarea = (minHeight: string) => (
    <div
      style={{
        backgroundColor: theme.colors.editorBackground,
        borderColor: theme.colors.editorBorder,
        borderRadius: '8px',
      }}
      className="flex flex-col overflow-hidden border"
    >
      {/* Prompt Text Header with Copy / Paste Actions */}
      <div
        style={{
          backgroundColor: theme.colors.legendBackground,
          borderColor: theme.colors.editorBorder,
        }}
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5"
      >
        <div className="flex items-center gap-2">
          <FileText className="h-3.5 w-3.5" style={{ color: theme.colors.instructions }} aria-hidden="true" />
          <span
            className="text-xs font-semibold"
            style={{ color: theme.colors.defaultText }}
          >
            Prompt Text
          </span>
          <span
            className="font-mono text-[10px]"
            style={{ color: theme.colors.lineNumbers }}
          >
            {lineCount} {lineCount === 1 ? 'line' : 'lines'} · {value.length.toLocaleString()} chars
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
            disabled={!value.trim()}
            onClick={() => void handleCopyPromptText()}
            title="Copy raw prompt text to clipboard"
            style={{
              borderColor: theme.colors.editorBorder,
              backgroundColor: theme.colors.editorBackground,
              color: theme.colors.defaultText,
            }}
            className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            {copiedLocal ? (
              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{copiedLocal ? 'Copied' : 'Copy'}</span>
          </button>

          {!readOnly && (
            <button
              type="button"
              onClick={() => void handlePastePromptText()}
              title="Paste text from clipboard into Prompt Text"
              style={{
                borderColor: theme.colors.editorBorder,
                backgroundColor: theme.colors.editorBackground,
                color: theme.colors.instructions,
              }}
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold hover:opacity-90 cursor-pointer"
            >
              {pastedLocal ? (
                <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              ) : (
                <ClipboardPaste className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{pastedLocal ? 'Pasted' : 'Paste'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1">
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
            className="hidden select-none border-r px-2.5 py-5 text-right sm:block"
          >
            {Array.from({ length: Math.min(lineCount, 400) }).map((_, idx) => (
              <div
                key={idx}
                style={
                  cursorLine === idx + 1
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
          ref={textareaRef}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            handleCursorUpdate(e.target);
          }}
          onClick={(e) => handleCursorUpdate(e.currentTarget)}
          onKeyUp={(e) => handleCursorUpdate(e.currentTarget)}
          placeholder={placeholder}
          readOnly={readOnly}
          spellCheck={editorMode === 'markdown' || editorMode === 'plain'}
          aria-label="Prompt Text"
          style={{
            color: theme.colors.defaultText,
            caretColor: theme.colors.cursor,
            fontFamily: preferences.fontFamily,
            fontSize: `${preferences.fontSize}px`,
            lineHeight: preferences.lineHeight,
            padding: '20px',
          }}
          className={`w-full flex-1 resize-y bg-transparent focus:outline-none ${minHeight} ${
            preferences.wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
          }`}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <ActionToolbar
        ariaLabel="Prompt editor actions"
        actions={toolbarActions}
        rightSlot={
          <div className="flex flex-wrap items-center gap-1.5">
            {toolbarRightSlot}
            <button
              type="button"
              onClick={() => setFullScreenReviewOpen(true)}
              title="Open editable prompt in full screen (temporarily hides other components)"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
            >
              <Expand className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Full Screen</span>
            </button>
            <button
              type="button"
              onClick={() => toggleNavigator(!navigatorOpen)}
              aria-pressed={navigatorOpen}
              title={`Toggle Color Legend & Prompt Navigator (${preferences.shortcutToggleLegend})`}
              style={
                navigatorOpen
                  ? {
                      borderColor: theme.colors.activeLegendBorder,
                      backgroundColor: theme.colors.legendBackground,
                      color: theme.colors.instructions,
                    }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                navigatorOpen
                  ? ''
                  : 'border-slate-300 bg-white text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
              }`}
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Color Legend</span>
            </button>
            <button
              type="button"
              onClick={() => setDistractionFree((d) => !d)}
              aria-pressed={distractionFree}
              title={distractionFree ? 'Exit distraction-free mode' : 'Enter distraction-free editor mode'}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              {distractionFree ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{distractionFree ? 'Show Panels' : 'Focus Mode'}</span>
            </button>
          </div>
        }
      />

      <div
        className={`grid grid-cols-1 gap-4 ${
          distractionFree
            ? ''
            : leftPanel && rightPanel
              ? 'xl:grid-cols-12'
              : leftPanel || rightPanel
                ? 'lg:grid-cols-12'
                : ''
        }`}
      >
        {!distractionFree && leftPanel && (
          <aside
            aria-label="Prompt context panel"
            className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-3 lg:col-span-4"
          >
            {leftPanel}
          </aside>
        )}

        <div
          className={`space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 ${
            distractionFree
              ? ''
              : leftPanel && rightPanel
                ? 'xl:col-span-6'
                : leftPanel || rightPanel
                  ? 'lg:col-span-8'
                  : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
            {onTitleChange ? (
              <input
                type="text"
                aria-label="Prompt title"
                value={title}
                onChange={(e) => onTitleChange(e.target.value)}
                placeholder="Prompt title..."
                className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm font-semibold text-slate-900 hover:border-slate-300 focus:border-cyan-600 focus:bg-white focus:outline-none dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-950"
              />
            ) : (
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            )}

            <div
              role="tablist"
              aria-label="Editor display mode"
              className="inline-flex rounded-md border border-slate-300 bg-slate-100 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-950"
            >
              {(
                [
                  { id: 'markdown', label: 'Edit', Icon: FileText },
                  { id: 'split', label: 'Split', Icon: Columns2 },
                  { id: 'plain', label: 'Plain', Icon: FileText },
                  { id: 'preview', label: 'Color View', Icon: Eye },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={editorMode === id}
                  onClick={() => setEditorMode(id)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 font-semibold cursor-pointer ${
                    editorMode === id
                      ? 'bg-cyan-700 text-white dark:bg-cyan-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {editorMode === 'preview' ? (
            <PromptViewer
              text={value}
              onChange={onChange}
              readOnly={readOnly}
              title={title}
              showLegend
              fullScreenOpen={fullScreenReviewOpen}
              onFullScreenOpenChange={setFullScreenReviewOpen}
              maxHeightClass={distractionFree ? 'max-h-[680px]' : 'max-h-[540px]'}
              expectedRequiredSections={expectedRequiredSections}
              isSynthesizedFromMetadata={isSynthesizedFromMetadata}
              navigatorOpen={navigatorOpen}
              onNavigatorOpenChange={toggleNavigator}
              externalActiveLine={cursorLine}
              externalActiveCategory={cursorCategory}
              onJumpToLineExternal={handleJumpToLineInTextarea}
            />
          ) : editorMode === 'split' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {renderIdeTextarea(distractionFree ? 'min-h-[440px]' : 'min-h-[360px]')}
                <PromptViewer
                  text={value}
                  onChange={onChange}
                  readOnly={readOnly}
                  title={title}
                  showLegend
                  fullScreenOpen={fullScreenReviewOpen}
                  onFullScreenOpenChange={setFullScreenReviewOpen}
                  maxHeightClass={distractionFree ? 'max-h-[520px]' : 'max-h-[420px]'}
                  expectedRequiredSections={expectedRequiredSections}
                  isSynthesizedFromMetadata={isSynthesizedFromMetadata}
                  navigatorOpen={navigatorOpen}
                  onNavigatorOpenChange={toggleNavigator}
                  externalActiveLine={cursorLine}
                  externalActiveCategory={cursorCategory}
                  onJumpToLineExternal={handleJumpToLineInTextarea}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {renderIdeTextarea(distractionFree ? 'min-h-[460px]' : 'min-h-[360px]')}
              {(navigatorOpen || fullScreenReviewOpen) && (
                <PromptViewer
                  text={value}
                  onChange={onChange}
                  readOnly={readOnly}
                  title={title}
                  showLegend={false}
                  fullScreenOpen={fullScreenReviewOpen}
                  onFullScreenOpenChange={setFullScreenReviewOpen}
                  maxHeightClass="max-h-64"
                  expectedRequiredSections={expectedRequiredSections}
                  isSynthesizedFromMetadata={isSynthesizedFromMetadata}
                  navigatorOpen={navigatorOpen}
                  onNavigatorOpenChange={toggleNavigator}
                  externalActiveLine={cursorLine}
                  externalActiveCategory={cursorCategory}
                  onJumpToLineExternal={handleJumpToLineInTextarea}
                />
              )}
            </div>
          )}
        </div>

        {!distractionFree && rightPanel && (
          <aside
            aria-label="Prompt analysis and safety panel"
            className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-3"
          >
            {rightPanel}
          </aside>
        )}
      </div>
    </div>
  );
}
