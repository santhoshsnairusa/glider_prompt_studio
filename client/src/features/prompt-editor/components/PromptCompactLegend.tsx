import type { ReactNode } from 'react';
import { Palette } from 'lucide-react';
import type { LegendEntry, PromptTheme } from '@glider/shared';
import { SemanticIcon } from './SemanticIcon';

export interface PromptCompactLegendProps {
  entries: LegendEntry[];
  theme: PromptTheme;
  activeCategoryId: string | null;
  disabledCategories: ReadonlySet<string>;
  showCounts: boolean;
  onSelectCategory: (categoryId: string) => void;
  onHoverCategory: (categoryId: string | null) => void;
  onOpenFullLegend: () => void;
  extraActions?: ReactNode;
}

/**
 * Compact horizontal semantic legend bar positioned beneath the editor toolbar.
 * Synchronized with the full Color Legend panel.
 */
export function PromptCompactLegend({
  entries,
  theme,
  activeCategoryId,
  disabledCategories,
  showCounts,
  onSelectCategory,
  onHoverCategory,
  onOpenFullLegend,
  extraActions,
}: PromptCompactLegendProps) {
  const compactEntries = entries.filter((e) => e.category.showInCompactLegend);

  return (
    <div
      role="region"
      aria-label="Compact semantic color legend"
      style={{
        backgroundColor: theme.colors.legendBackground,
        borderColor: theme.colors.editorBorder,
      }}
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {compactEntries.map((entry) => {
          const color = theme.categoryColors[entry.category.id] || entry.category.darkColor;
          const isActive = activeCategoryId === entry.category.id;
          const isDisabled = disabledCategories.has(entry.category.id);
          const isUnused = entry.count === 0;

          return (
            <button
              key={entry.category.id}
              type="button"
              onClick={() => onSelectCategory(entry.category.id)}
              onMouseEnter={() => onHoverCategory(entry.category.id)}
              onMouseLeave={() => onHoverCategory(null)}
              title={`${entry.category.label} (${color}) — ${entry.category.description}. Click to jump to occurrence.`}
              style={{
                borderColor: isActive ? theme.colors.activeLegendBorder : theme.colors.editorBorder,
                backgroundColor: isActive ? theme.colors.legendHoverBackground : 'transparent',
                color: theme.colors.defaultText,
              }}
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-medium transition cursor-pointer ${
                isDisabled ? 'opacity-40 line-through' : isUnused ? 'opacity-55 hover:opacity-90' : 'opacity-100'
              }`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
              <SemanticIcon name={entry.category.icon} color={color} className="h-3 w-3 shrink-0" />
              <span>{entry.category.compactLabel || entry.category.label}</span>
              {showCounts && entry.count > 0 && (
                <span
                  style={{ color: theme.colors.lineNumbers }}
                  className="font-mono text-[10px] font-semibold"
                >
                  {entry.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {extraActions}
        <button
          type="button"
          onClick={onOpenFullLegend}
          style={{
            borderColor: theme.colors.editorBorder,
            color: theme.colors.instructions,
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold hover:opacity-90 cursor-pointer"
        >
          <Palette className="h-3 w-3" aria-hidden="true" />
          View All ({entries.length})
        </button>
      </div>
    </div>
  );
}
