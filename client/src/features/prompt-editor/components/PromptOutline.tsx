import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import {
  SEMANTIC_CATEGORY_MAP,
  type PromptSection,
  type PromptTheme,
} from '@glider/shared';
import { SemanticIcon } from './SemanticIcon';

export interface PromptOutlineProps {
  sections: PromptSection[];
  theme: PromptTheme;
  collapsedSectionIds: ReadonlySet<string>;
  missingRequiredSections: string[];
  activeLineNumber: number | null;
  onJumpToLine: (lineNumber: number, categoryId: string) => void;
  onToggleCollapseSection: (sectionId: string) => void;
}

export function PromptOutline({
  sections,
  theme,
  collapsedSectionIds,
  missingRequiredSections,
  activeLineNumber,
  onJumpToLine,
  onToggleCollapseSection,
}: PromptOutlineProps) {
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto text-xs">
      {missingRequiredSections.length > 0 && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Missing Required Sections ({missingRequiredSections.length})
          </div>
          <ul className="mt-1 list-disc pl-4 text-[11px] text-amber-200">
            {missingRequiredSections.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {sections.length === 0 ? (
        <p style={{ color: theme.colors.lineNumbers }} className="py-6 text-center text-xs">
          No headings or numbered sections detected yet. Add Markdown headings (e.g., ## Architecture) to build an outline.
        </p>
      ) : (
        <ul className="space-y-1">
          {sections.map((sec) => {
            const cat = SEMANTIC_CATEGORY_MAP.get(sec.categoryId);
            const hex = theme.categoryColors[sec.categoryId] || cat?.darkColor || theme.colors.sectionHeading;
            const collapsed = collapsedSectionIds.has(sec.id);
            const isActive =
              activeLineNumber !== null &&
              activeLineNumber >= sec.startLine &&
              activeLineNumber <= sec.endLine;

            return (
              <li
                key={sec.id}
                style={{
                  borderColor: isActive ? theme.colors.activeLegendBorder : theme.colors.editorBorder,
                  backgroundColor: isActive ? theme.colors.legendHoverBackground : 'transparent',
                  paddingLeft: `${(sec.level - 1) * 10 + 6}px`,
                }}
                className="flex items-center justify-between gap-1.5 rounded-md border py-1.5 pr-2 transition"
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={collapsed ? `Expand ${sec.title}` : `Collapse ${sec.title}`}
                    onClick={() => onToggleCollapseSection(sec.id)}
                    style={{ color: theme.colors.lineNumbers }}
                    className="rounded p-0.5 hover:opacity-100 cursor-pointer"
                  >
                    {collapsed ? (
                      <ChevronRight className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3 w-3" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToLine(sec.startLine, sec.categoryId)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                  >
                    <SemanticIcon name={cat?.icon || 'Heading'} color={hex} className="h-3.5 w-3.5 shrink-0" />
                    <span
                      style={{ color: hex }}
                      className="truncate text-[11px] font-semibold"
                      title={`${sec.title} (L${sec.startLine}–L${sec.endLine})`}
                    >
                      {sec.title}
                    </span>
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {sec.isIncomplete && (
                    <span
                      title="Section has minimal or empty body content"
                      className="rounded bg-amber-500/20 px-1 py-0.2 text-[9px] font-bold text-amber-300"
                    >
                      Empty
                    </span>
                  )}
                  <span
                    style={{ color: theme.colors.lineNumbers }}
                    className="font-mono text-[10px]"
                    title="Estimated tokens for this section"
                  >
                    ~{sec.estimatedTokens}t
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
