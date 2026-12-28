import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
} from 'lucide-react';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { SearchFilterBar, type FilterControl } from './SearchFilterBar';

export interface DataGridColumn<T> {
  id: string;
  header: string;
  accessor: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  searchValue?: (row: T) => string;
  exportValue?: (row: T) => string | number;
  widthPx?: number;
  minWidthPx?: number;
  align?: 'left' | 'right' | 'center';
  defaultHidden?: boolean;
}

export interface DataGridBulkAction<T> {
  id: string;
  label: string;
  variant?: 'default' | 'danger';
  onAction: (selectedRows: T[]) => void;
}

export interface StandardDataGridProps<T> {
  rows: T[];
  columns: DataGridColumn<T>[];
  getRowId: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  searchPlaceholder?: string;
  filters?: FilterControl[];
  selectable?: boolean;
  bulkActions?: DataGridBulkAction<T>[];
  renderRowActions?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  exportFileName?: string;
  allowColumnConfig?: boolean;
  ariaLabel?: string;
}

export function StandardDataGrid<T>({
  rows,
  columns,
  getRowId,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  emptyAction,
  searchPlaceholder = 'Search table...',
  filters = [],
  selectable = false,
  bulkActions = [],
  renderRowActions,
  onRowClick,
  pageSize = 10,
  exportFileName,
  allowColumnConfig = true,
  ariaLabel = 'Data table',
}: StandardDataGridProps<T>) {
  const [search, setSearch] = useState('');
  const [sortColId, setSortColId] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.id)),
  );
  const [colWidths, setColWidths] = useState<Record<string, number>>({});
  const [showColMenu, setShowColMenu] = useState(false);

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.has(c.id)),
    [columns, hiddenCols],
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((col) => {
        if (col.searchValue) return col.searchValue(row).toLowerCase().includes(q);
        if (col.sortValue) return String(col.sortValue(row)).toLowerCase().includes(q);
        const val = col.accessor(row);
        return typeof val === 'string' || typeof val === 'number'
          ? String(val).toLowerCase().includes(q)
          : false;
      }),
    );
  }, [rows, columns, search]);

  const sortedRows = useMemo(() => {
    if (!sortColId) return filteredRows;
    const col = columns.find((c) => c.id === sortColId);
    if (!col?.sortValue) return filteredRows;
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv), undefined, { sensitivity: 'base' });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredRows, columns, sortColId, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, safePage, pageSize]);

  const selectedRows = useMemo(
    () => sortedRows.filter((r) => selectedIds.has(getRowId(r))),
    [sortedRows, selectedIds, getRowId],
  );

  const toggleSort = (colId: string) => {
    if (sortColId === colId) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColId(colId);
      setSortDir('asc');
    }
  };

  const toggleAllVisible = () => {
    const pageIds = pagedRows.map(getRowId);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startResize = (colId: string, startX: number, initialWidth: number) => {
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(80, initialWidth + (ev.clientX - startX));
      setColWidths((prev) => ({ ...prev, [colId]: next }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleExportCsv = () => {
    const header = visibleColumns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(',');
    const lines = sortedRows.map((row) =>
      visibleColumns
        .map((col) => {
          const raw = col.exportValue
            ? col.exportValue(row)
            : col.sortValue
              ? col.sortValue(row)
              : col.searchValue
                ? col.searchValue(row)
                : '';
          return `"${String(raw).replace(/"/g, '""')}"`;
        })
        .join(','),
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFileName || 'export'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <LoadingSkeleton variant="table" rows={Math.min(pageSize, 6)} />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  const allOnPageSelected =
    pagedRows.length > 0 && pagedRows.every((r) => selectedIds.has(getRowId(r)));

  return (
    <div className="space-y-3">
      <SearchFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder={searchPlaceholder}
        filters={filters}
        rightSlot={
          <div className="relative flex items-center gap-1.5">
            {allowColumnConfig && (
              <button
                type="button"
                onClick={() => setShowColMenu((v) => !v)}
                aria-expanded={showColMenu}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                Columns
              </button>
            )}
            {exportFileName && sortedRows.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </button>
            )}

            {showColMenu && (
              <div className="absolute right-0 top-9 z-30 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Visible Columns
                </div>
                <div className="space-y-1">
                  {columns.map((col) => {
                    const checked = !hiddenCols.has(col.id);
                    return (
                      <label
                        key={col.id}
                        className="flex items-center gap-2 rounded px-1.5 py-1 text-xs text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setHiddenCols((prev) => {
                              const next = new Set(prev);
                              if (next.has(col.id)) next.delete(col.id);
                              else if (visibleColumns.length > 1) next.add(col.id);
                              return next;
                            });
                          }}
                          className="accent-cyan-700"
                        />
                        <span>{col.header}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        }
      />

      {selectable && selectedRows.length > 0 && bulkActions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-cyan-500/40 bg-cyan-50 px-3 py-2 text-xs dark:bg-cyan-950/40">
          <span className="font-semibold text-cyan-950 dark:text-cyan-100">
            {selectedRows.length} selected
          </span>
          <div className="flex items-center gap-2">
            {bulkActions.map((ba) => (
              <button
                key={ba.id}
                type="button"
                onClick={() => {
                  ba.onAction(selectedRows);
                  setSelectedIds(new Set());
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  ba.variant === 'danger'
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-cyan-700 text-white hover:bg-cyan-800'
                }`}
              >
                {ba.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {sortedRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} compact />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table aria-label={ariaLabel} className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <tr>
                {selectable && (
                  <th className="w-9 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={toggleAllVisible}
                      aria-label="Select all rows on this page"
                      className="accent-cyan-700"
                    />
                  </th>
                )}
                {visibleColumns.map((col) => {
                  const isSorted = sortColId === col.id;
                  const width = colWidths[col.id] || col.widthPx;
                  return (
                    <th
                      key={col.id}
                      style={width ? { width: `${width}px`, minWidth: `${col.minWidthPx || 80}px` } : undefined}
                      className={`relative select-none px-3 py-2.5 ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                      }`}
                    >
                      {col.sortValue ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.id)}
                          className="inline-flex items-center gap-1 hover:text-cyan-800 dark:hover:text-cyan-300 cursor-pointer"
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <ArrowDown className="h-3 w-3" aria-hidden="true" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        <span>{col.header}</span>
                      )}
                      <span
                        aria-hidden="true"
                        onMouseDown={(e) =>
                          startResize(col.id, e.clientX, (e.currentTarget.parentElement?.offsetWidth || 140))
                        }
                        className="absolute right-0 top-1 bottom-1 w-1.5 cursor-col-resize hover:bg-cyan-500/50"
                      />
                    </th>
                  );
                })}
                {renderRowActions && <th className="px-3 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {pagedRows.map((row) => {
                const rowId = getRowId(row);
                const selected = selectedIds.has(rowId);
                return (
                  <tr
                    key={rowId}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`transition ${
                      onRowClick ? 'cursor-pointer' : ''
                    } ${
                      selected
                        ? 'bg-cyan-50/60 dark:bg-cyan-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    {selectable && (
                      <td
                        className="px-3 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleRow(rowId)}
                          aria-label={`Select row ${rowId}`}
                          className="accent-cyan-700"
                        />
                      </td>
                    )}
                    {visibleColumns.map((col) => (
                      <td
                        key={col.id}
                        className={`px-3 py-2.5 text-slate-800 dark:text-slate-200 ${
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                        }`}
                      >
                        {col.accessor(row)}
                      </td>
                    ))}
                    {renderRowActions && (
                      <td
                        className="px-3 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {renderRowActions(row)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {sortedRows.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedRows.length)} of{' '}
            {sortedRows.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </button>
            <span className="px-1 font-mono text-[11px]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
