import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Search,
} from 'lucide-react';
import {
  SEMANTIC_GROUPS,
  type LegendEntry,
  type PromptTheme,
  type SemanticGroupId,
} from '@glider/shared';
import { SemanticIcon } from './SemanticIcon';

export type LegendFilterMode = 'all' | 'used' | 'missing' | 'disabled';

export interface PromptLegendProps {
  entries: LegendEntry[];
  theme: PromptTheme;
  activeCategoryId: string | null;
  selectedOccurrenceIndex: number;
  disabledCategories: ReadonlySet<string>;
  showOccurrenceCounts: boolean;
  hasTemplateRequiredSections: boolean;
  onSelectCategory: (categoryId: string, direction?: 'first' | 'next' | 'prev') => void;
  onHoverCategory: (categoryId: string | null) => void;
  onToggleCategoryEnabled: (categoryId: string) => void;
}

export function PromptLegend({
  entries,
  theme,
  activeCategoryId,
  selectedOccurrenceIndex,
  disabledCategories,
  showOccurrenceCounts,
  hasTemplateRequiredSections,
  onSelectCategory,
  onHoverCategory,
  onToggleCategoryEnabled,
}: PromptLegendProps) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<LegendFilterMode>('all');
  const [expandedGroups, setExpandedGroups] = useState<Set<SemanticGroupId>>(
    () => new Set(['general', 'requirements', 'technical']),
  );

  // Automatically expand the group containing the active cursor category
  useEffect(() => {
    if (!activeCategoryId) return;
    const found = entries.find((e) => e.category.id === activeCategoryId);
    if (!found) return;
    setExpandedGroups((prev) => {
      if (prev.has(found.category.group)) return prev;
      const next = new Set(prev);
      next.add(found.category.group);
      return next;
    });
  }, [activeCategoryId, entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filterMode === 'used' && entry.count === 0) return false;
      if (filterMode === 'missing' && !entry.isMissingRequired) return false;
      if (filterMode === 'disabled' && !disabledCategories.has(entry.category.id)) return false;

      if (!q) return true;
      return (
        entry.category.label.toLowerCase().includes(q) ||
        entry.category.description.toLowerCase().includes(q) ||
        entry.category.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [entries, search, filterMode, disabledCategories]);

  const expandAll = () => setExpandedGroups(new Set(SEMANTIC_GROUPS.map((g) => g.id)));
  const collapseAll = () => setExpandedGroups(new Set());

  const toggleGroup = (id: SemanticGroupId) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="flex h-full flex-col gap-2.5 text-xs">
      {/* Search + Expand/Collapse */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5"
            style={{ color: theme.colors.lineNumbers }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            aria-label="Search semantic color categories"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories or aliases..."
            style={{
              backgroundColor: theme.colors.editorBackground,
              borderColor: theme.colors.editorBorder,
              color: theme.colors.defaultText,
            }}
            className="w-full rounded-md border py-1.5 pl-7 pr-2 text-xs focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={expandAll}
          title="Expand all groups"
          aria-label="Expand all legend groups"
          style={{ borderColor: theme.colors.editorBorder, color: theme.colors.defaultText }}
          className="rounded border p-1.5 hover:opacity-80 cursor-pointer"
        >
          <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={collapseAll}
          title="Collapse all groups"
          aria-label="Collapse all legend groups"
          style={{ borderColor: theme.colors.editorBorder, color: theme.colors.defaultText }}
          className="rounded border p-1.5 hover:opacity-80 cursor-pointer"
        >
          <ChevronsDownUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1">
        {(
          [
            { id: 'all', label: 'All Categories' },
            { id: 'used', label: 'Used in Prompt' },
            ...(hasTemplateRequiredSections ? [{ id: 'missing', label: 'Missing Sections' }] : []),
            { id: 'disabled', label: 'Disabled' },
          ] as { id: LegendFilterMode; label: string }[]
        ).map((f) => {
          const active = filterMode === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilterMode(f.id)}
              style={{
                borderColor: active ? theme.colors.activeLegendBorder : theme.colors.editorBorder,
                backgroundColor: active ? theme.colors.legendHoverBackground : 'transparent',
                color: active ? theme.colors.activeLegendBorder : theme.colors.lineNumbers,
              }}
              className="rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Accordion Groups */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
        {SEMANTIC_GROUPS.map((group) => {
          const groupItems = filteredEntries.filter((e) => e.category.group === group.id);
          if (groupItems.length === 0) return null;
          const isOpen = expandedGroups.has(group.id) || Boolean(search.trim());
          const usedInGroup = groupItems.filter((i) => i.count > 0).length;

          return (
            <div
              key={group.id}
              style={{ borderColor: theme.colors.editorBorder }}
              className="overflow-hidden rounded-md border"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.id)}
                style={{
                  backgroundColor: theme.colors.activeLineBackground,
                  color: theme.colors.defaultText,
                }}
                className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] font-bold cursor-pointer"
              >
                <span className="flex items-center gap-1.5 truncate">
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{group.label}</span>
                </span>
                <span style={{ color: theme.colors.lineNumbers }} className="font-mono text-[10px]">
                  {usedInGroup}/{groupItems.length}
                </span>
              </button>

              {isOpen && (
                <ul className="divide-y divide-slate-800/30 p-1 space-y-0.5">
                  {groupItems.map((entry) => {
                    const cat = entry.category;
                    const hex = theme.categoryColors[cat.id] || cat.darkColor;
                    const isDisabled = disabledCategories.has(cat.id);
                    const isActive = activeCategoryId === cat.id;
                    const isUnused = entry.count === 0;
                    const tooltip = `${cat.description}\nColor: ${hex}\nExample: ${cat.example}\nClick to navigate occurrences; use arrows for Prev/Next.`;

                    return (
                      <li
                        key={cat.id}
                        onMouseEnter={() => onHoverCategory(cat.id)}
                        onMouseLeave={() => onHoverCategory(null)}
                        style={{
                          borderColor: isActive ? theme.colors.activeLegendBorder : 'transparent',
                          backgroundColor: isActive ? theme.colors.legendHoverBackground : 'transparent',
                        }}
                        className="rounded border px-2 py-1.5 transition"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            title={tooltip}
                            onClick={() => onSelectCategory(cat.id, 'first')}
                            className={`flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer ${
                              isDisabled
                                ? 'opacity-45 line-through'
                                : isUnused
                                  ? 'opacity-60 hover:opacity-100'
                                  : 'opacity-100'
                            }`}
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded-xs border border-white/20"
                              style={{ backgroundColor: hex }}
                              aria-hidden="true"
                            />
                            <SemanticIcon name={cat.icon} color={hex} className="h-3.5 w-3.5 shrink-0" />
                            <span
                              style={{ color: theme.colors.defaultText }}
                              className="truncate text-[11px] font-semibold"
                            >
                              {cat.label}
                            </span>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            {showOccurrenceCounts && (
                              <span
                                style={{
                                  color: entry.count > 0 ? hex : theme.colors.lineNumbers,
                                  borderColor: theme.colors.editorBorder,
                                }}
                                className="rounded border px-1.5 py-0.2 font-mono text-[10px] font-bold"
                              >
                                {entry.count}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onToggleCategoryEnabled(cat.id)}
                              aria-label={isDisabled ? `Enable ${cat.label} highlighting` : `Disable ${cat.label} highlighting`}
                              title={isDisabled ? 'Enable highlighting for this category' : 'Hide highlighting (prompt text unchanged)'}
                              style={{ color: theme.colors.lineNumbers }}
                              className="rounded p-0.5 hover:opacity-100 cursor-pointer"
                            >
                              {isDisabled ? (
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Prev / Next Occurrence Navigation when active and count > 0 */}
                        {isActive && entry.count > 0 && (
                          <div className="mt-1.5 flex items-center justify-between gap-2 pl-5 text-[10px]">
                            <span style={{ color: theme.colors.lineNumbers }} className="font-mono">
                              Occurrence {(selectedOccurrenceIndex % entry.count) + 1} of {entry.count}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Previous ${cat.label} occurrence`}
                                onClick={() => onSelectCategory(cat.id, 'prev')}
                                style={{ borderColor: theme.colors.editorBorder, color: theme.colors.defaultText }}
                                className="rounded border p-0.5 hover:opacity-80 cursor-pointer"
                              >
                                <ChevronLeft className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Next ${cat.label} occurrence`}
                                onClick={() => onSelectCategory(cat.id, 'next')}
                                style={{ borderColor: theme.colors.editorBorder, color: theme.colors.defaultText }}
                                className="rounded border p-0.5 hover:opacity-80 cursor-pointer"
                              >
                                <ChevronRight className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        )}

                        {entry.isMissingRequired && (
                          <div className="mt-1 pl-5 text-[10px] font-semibold text-amber-400">
                            Missing required template section
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}

        {filteredEntries.length === 0 && (
          <p style={{ color: theme.colors.lineNumbers }} className="py-6 text-center text-xs">
            No semantic categories match your filter.
          </p>
        )}
      </div>
    </div>
  );
}
