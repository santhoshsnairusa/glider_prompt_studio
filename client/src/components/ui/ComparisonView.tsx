import type { ReactNode } from 'react';
import { Columns2, GitCompareArrows } from 'lucide-react';

export interface DiffLineItem {
  type: 'unchanged' | 'added' | 'removed';
  text: string;
}

export interface ComparisonViewProps {
  leftTitle: string;
  rightTitle: string;
  leftMeta?: ReactNode;
  rightMeta?: ReactNode;
  leftContent: ReactNode;
  rightContent: ReactNode;
  diffLines?: DiffLineItem[];
  mode?: 'side_by_side' | 'diff';
  onModeChange?: (mode: 'side_by_side' | 'diff') => void;
}

export function ComparisonView({
  leftTitle,
  rightTitle,
  leftMeta,
  rightMeta,
  leftContent,
  rightContent,
  diffLines,
  mode = 'side_by_side',
  onModeChange,
}: ComparisonViewProps) {
  return (
    <div className="space-y-2.5">
      {diffLines && onModeChange && (
        <div className="flex justify-end">
          <div
            role="tablist"
            aria-label="Comparison view mode"
            className="inline-flex rounded-md border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'side_by_side'}
              onClick={() => onModeChange('side_by_side')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                mode === 'side_by_side'
                  ? 'bg-cyan-700 text-white dark:bg-cyan-600'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              Side by Side
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'diff'}
              onClick={() => onModeChange('diff')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                mode === 'diff'
                  ? 'bg-cyan-700 text-white dark:bg-cyan-600'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
              Line Diff
            </button>
          </div>
        </div>
      )}

      {mode === 'diff' && diffLines ? (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white font-mono text-xs dark:border-slate-800 dark:bg-slate-950">
          {diffLines.map((line, idx) => (
            <div
              key={idx}
              className={`flex gap-2 px-3 py-0.5 leading-5 ${
                line.type === 'added'
                  ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/45 dark:text-emerald-200'
                  : line.type === 'removed'
                    ? 'bg-red-50 text-red-950 line-through decoration-red-400/70 dark:bg-red-950/45 dark:text-red-200'
                    : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <span className="w-4 shrink-0 select-none font-bold opacity-70">
                {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
              </span>
              <span className="whitespace-pre-wrap break-words">{line.text || ' '}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex flex-col rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">{leftTitle}</h3>
              {leftMeta}
            </div>
            <div className="flex-1 p-3.5">{leftContent}</div>
          </div>

          <div className="flex flex-col rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">{rightTitle}</h3>
              {rightMeta}
            </div>
            <div className="flex-1 p-3.5">{rightContent}</div>
          </div>
        </div>
      )}
    </div>
  );
}
