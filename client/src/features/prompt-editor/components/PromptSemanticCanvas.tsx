import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import type {
  CodeBlockToken,
  ParsedPromptDocument,
  ParsedPromptLine,
  PromptEditorPreferences,
  PromptTheme,
} from '@glider/shared';

export interface PromptSemanticCanvasProps {
  doc: ParsedPromptDocument;
  theme: PromptTheme;
  preferences: PromptEditorPreferences;
  disabledCategories: ReadonlySet<string>;
  collapsedSectionIds: ReadonlySet<string>;
  activeLineNumber: number | null;
  hoveredCategoryId: string | null;
  emphasizedLineNumber: number | null;
  emphasizedCategoryId: string | null;
  isSynthesizedFromMetadata?: boolean;
  maxHeightClass?: string;
  emptyMessage?: string;
  onSelectLine: (lineNumber: number, categoryId: string | null) => void;
  onToggleCollapseSection: (sectionId: string) => void;
}

function renderCodeTokens(tokens: CodeBlockToken[], theme: PromptTheme): ReactNode[] {
  const isDark = theme.mode === 'dark';
  return tokens.map((tok, i) => {
    let color = theme.colors.defaultText;
    if (tok.role === 'keyword') color = isDark ? '#C084FC' : '#7E22CE';
    else if (tok.role === 'string') color = isDark ? '#4ADE80' : '#15803D';
    else if (tok.role === 'number') color = isDark ? '#FBBF24' : '#B45309';
    else if (tok.role === 'comment') color = theme.colors.lineNumbers;
    else if (tok.role === 'type') color = isDark ? '#67E8F9' : '#0E7490';
    return (
      <span key={i} style={{ color, fontStyle: tok.role === 'comment' ? 'italic' : undefined }}>
        {tok.text}
      </span>
    );
  });
}

function renderHighlightedSegments(
  line: ParsedPromptLine,
  theme: PromptTheme,
  semanticEnabled: boolean,
  disabledCategories: ReadonlySet<string>,
  hoveredCategoryId: string | null,
  emphasizedCategoryId: string | null,
  isEmphasizedLine: boolean,
): ReactNode {
  if (!semanticEnabled || line.highlights.length === 0) {
    return line.raw || '\u00A0';
  }

  const pieces: ReactNode[] = [];
  let cursor = 0;

  for (let i = 0; i < line.highlights.length; i += 1) {
    const h = line.highlights[i];
    if (h.start > cursor) {
      pieces.push(line.raw.slice(cursor, h.start));
    }

    const isDisabled = disabledCategories.has(h.categoryId);
    const color = isDisabled
      ? theme.colors.defaultText
      : theme.categoryColors[h.categoryId] || theme.colors.defaultText;

    const isHovered = !isDisabled && hoveredCategoryId === h.categoryId;
    const isFlashed = !isDisabled && isEmphasizedLine && emphasizedCategoryId === h.categoryId;

    pieces.push(
      <span
        key={`${line.lineNumber}-${i}`}
        data-semantic-category={h.categoryId}
        style={{
          color,
          backgroundColor:
            isFlashed || isHovered
              ? `${color}28`
              : h.tokenKind === 'placeholder' || h.tokenKind === 'keyword'
                ? `${color}16`
                : undefined,
          outline: isFlashed ? `1px solid ${color}` : undefined,
        }}
        className={`rounded-xs transition-colors ${
          h.tokenKind === 'keyword' || h.tokenKind === 'placeholder' ? 'px-0.5 font-semibold' : ''
        }`}
      >
        {line.raw.slice(h.start, h.end)}
      </span>,
    );
    cursor = h.end;
  }

  if (cursor < line.raw.length) {
    pieces.push(line.raw.slice(cursor));
  }

  return pieces;
}

export function PromptSemanticCanvas({
  doc,
  theme,
  preferences,
  disabledCategories,
  collapsedSectionIds,
  activeLineNumber,
  hoveredCategoryId,
  emphasizedLineNumber,
  emphasizedCategoryId,
  isSynthesizedFromMetadata = false,
  maxHeightClass = 'max-h-[540px]',
  emptyMessage = 'No prompt content yet. Generate or enter a prompt to inspect semantic highlighting.',
  onSelectLine,
  onToggleCollapseSection,
}: PromptSemanticCanvasProps) {
  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Smooth scroll when navigating to a specific occurrence/section line
  useEffect(() => {
    if (!emphasizedLineNumber) return;
    const el = lineRefs.current[emphasizedLineNumber];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [emphasizedLineNumber]);

  const hasContent = doc.lines.some((l) => l.raw.trim().length > 0);
  if (!hasContent) {
    return (
      <div
        style={{
          backgroundColor: theme.colors.editorBackground,
          borderColor: theme.colors.editorBorder,
          color: theme.colors.placeholderText,
        }}
        className="flex min-h-[260px] items-center justify-center rounded-lg border p-6 text-xs"
      >
        {emptyMessage}
      </div>
    );
  }

  const generatedEnabled =
    isSynthesizedFromMetadata &&
    preferences.generatedIndicators &&
    preferences.semanticHighlighting &&
    !disabledCategories.has('generated_content');

  return (
    <div
      role="region"
      aria-label="Semantic highlighted prompt canvas"
      style={{
        backgroundColor: theme.colors.editorBackground,
        borderColor: theme.colors.editorBorder,
        color: theme.colors.defaultText,
        fontFamily: preferences.fontFamily,
        fontSize: `${preferences.fontSize}px`,
        lineHeight: preferences.lineHeight,
        padding: '20px',
        borderRadius: '8px',
      }}
      className={`${maxHeightClass} min-h-[300px] overflow-auto border`}
    >
      {generatedEnabled && (
        <div
          style={{
            borderColor: `${theme.colors.generatedIndicator}55`,
            backgroundColor: `${theme.colors.generatedIndicator}14`,
            color: theme.colors.generatedIndicator,
          }}
          className="mb-3 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-sans text-[11px] font-semibold"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Synthesized from Project Workflow Metadata
        </div>
      )}

      <div>
        {doc.lines.map((line) => {
          // Hide non-heading lines belonging to a collapsed section
          if (
            preferences.sectionFolding &&
            !line.isHeading &&
            line.sectionId &&
            collapsedSectionIds.has(line.sectionId)
          ) {
            return null;
          }

          const isActive = activeLineNumber === line.lineNumber;
          const isEmphasized = emphasizedLineNumber === line.lineNumber;
          const secCat = line.sectionCategoryId;
          const secDisabled = secCat ? disabledCategories.has(secCat) : true;
          const secColor =
            preferences.semanticHighlighting && preferences.sectionBorders && secCat && !secDisabled
              ? theme.categoryColors[secCat] || theme.colors.sectionHeading
              : 'transparent';

          const isHoverSection =
            preferences.semanticHighlighting &&
            hoveredCategoryId !== null &&
            !disabledCategories.has(hoveredCategoryId) &&
            (line.lineCategoryId === hoveredCategoryId ||
              line.sectionCategoryId === hoveredCategoryId ||
              line.highlights.some((h) => h.categoryId === hoveredCategoryId));

          const headingStyle =
            line.isHeading && line.headingLevel === 1
              ? { fontSize: '20px', fontWeight: 700 }
              : line.isHeading
                ? { fontSize: '17px', fontWeight: 600 }
                : undefined;

          const isCollapsedHeading =
            line.isHeading && line.sectionId && collapsedSectionIds.has(line.sectionId);

          return (
            <div
              key={line.lineNumber}
              ref={(el) => {
                lineRefs.current[line.lineNumber] = el;
              }}
              onClick={() =>
                onSelectLine(
                  line.lineNumber,
                  line.highlights[0]?.categoryId || line.lineCategoryId || line.sectionCategoryId,
                )
              }
              style={{
                backgroundColor: isEmphasized
                  ? `${theme.colors.activeLegendBorder}22`
                  : isActive
                    ? theme.colors.activeLineBackground
                    : isHoverSection
                      ? `${theme.colors.legendHoverBackground}99`
                      : line.isInsideCodeBlock || line.isCodeFence
                        ? theme.mode === 'dark'
                          ? 'rgba(2, 6, 23, 0.55)'
                          : 'rgba(15, 23, 42, 0.05)'
                        : undefined,
                borderLeft: preferences.sectionBorders ? `3px solid ${secColor}` : undefined,
              }}
              className="group flex items-start rounded-xs px-2 transition-colors cursor-text"
            >
              {preferences.showLineNumbers && (
                <span
                  aria-hidden="true"
                  style={{ color: theme.colors.lineNumbers }}
                  className="mr-3 w-8 shrink-0 select-none text-right text-[12px]"
                >
                  {line.lineNumber}
                </span>
              )}

              {preferences.sectionFolding && line.isHeading && line.sectionId ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCollapseSection(line.sectionId!);
                  }}
                  aria-label={isCollapsedHeading ? 'Expand section' : 'Collapse section'}
                  style={{ color: theme.colors.lineNumbers }}
                  className="mr-1 mt-1 shrink-0 rounded p-0.5 hover:opacity-100 cursor-pointer"
                >
                  {isCollapsedHeading ? (
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              ) : null}

              <div
                style={headingStyle}
                className={`min-w-0 flex-1 ${
                  preferences.wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                }`}
              >
                {line.isCodeFence ? (
                  <span style={{ color: theme.colors.lineNumbers }} className="text-xs font-semibold">
                    {line.raw}
                  </span>
                ) : line.isInsideCodeBlock && line.codeTokens ? (
                  renderCodeTokens(line.codeTokens, theme)
                ) : (
                  renderHighlightedSegments(
                    line,
                    theme,
                    preferences.semanticHighlighting,
                    disabledCategories,
                    hoveredCategoryId,
                    emphasizedCategoryId,
                    isEmphasized,
                  )
                )}
                {isCollapsedHeading && (
                  <span
                    style={{ color: theme.colors.lineNumbers }}
                    className="ml-2 rounded border border-current/30 px-1.5 py-0.5 font-mono text-[10px]"
                  >
                    collapsed
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
