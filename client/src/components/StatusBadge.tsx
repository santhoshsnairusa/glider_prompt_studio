import { useState } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Circle, Clock, Plus, X } from 'lucide-react';
import type { StepStatus } from '@glider/shared';

export const STATUS_META: Record<
  StepStatus,
  {
    label: string;
    badgeClass: string;
    ringClass: string;
    dotClass: string;
    Icon: typeof Circle;
  }
> = {
  not_started: {
    label: 'Not Started',
    badgeClass:
      'bg-slate-100 text-slate-800 border-slate-400 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
    ringClass: 'border-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-600 dark:bg-slate-400',
    Icon: Circle,
  },
  in_progress: {
    label: 'In Progress',
    badgeClass:
      'bg-amber-100 text-amber-950 border-amber-500 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/50',
    ringClass: 'border-amber-500/70 dark:border-amber-400/60',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: Clock,
  },
  blocked: {
    label: 'Blocked',
    badgeClass:
      'bg-rose-100 text-rose-950 border-rose-500 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/55',
    ringClass: 'border-rose-500/80 dark:border-rose-500/70',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
    Icon: AlertOctagon,
  },
  complete: {
    label: 'Complete',
    badgeClass:
      'bg-emerald-100 text-emerald-950 border-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/50',
    ringClass: 'border-emerald-600/70 dark:border-emerald-400/60',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ status, size = 'sm' }: { status: StepStatus; size?: 'xs' | 'sm' }) {
  const meta = STATUS_META[status];
  const Icon = meta.Icon;
  const padding = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${padding} ${meta.badgeClass}`}>
      <Icon className={size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function MissingInfoCallout({
  missingInfo,
  blockers,
}: {
  missingInfo: string[];
  blockers: string[];
}) {
  if (missingInfo.length === 0 && blockers.length === 0) return null;

  return (
    <div className="space-y-2.5" role="region" aria-label="Step alerts">
      {blockers.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400 bg-rose-50 p-3.5 text-sm dark:border-rose-500/50 dark:bg-rose-950/45"
        >
          <div className="flex items-center gap-2 font-semibold text-rose-900 dark:text-rose-200">
            <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Step Blocked ({blockers.length})</span>
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-6 text-rose-900 dark:text-rose-100">
            {blockers.map((b, idx) => (
              <li key={idx}>{b}</li>
            ))}
          </ul>
        </div>
      )}
      {missingInfo.length > 0 && (
        <div className="rounded-xl border border-amber-400 bg-amber-50 p-3.5 text-sm dark:border-amber-500/45 dark:bg-amber-950/35">
          <div className="flex items-center gap-2 font-semibold text-amber-950 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Missing Information ({missingInfo.length})</span>
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-6 text-amber-950 dark:text-amber-100">
            {missingInfo.map((m, idx) => (
              <li key={idx}>{m}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function BlockerManager({
  blockers,
  onChange,
}: {
  blockers: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  const add = () => {
    const val = draft.trim();
    if (!val) return;
    onChange([...blockers, val]);
    setDraft('');
  };

  return (
    <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Step Blockers</h4>
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Adding a blocker marks this step as{' '}
            <span className="font-semibold text-rose-800 dark:text-rose-300">Blocked</span> across both tabs.
          </p>
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={draft}
          aria-label="Describe a blocker for this step"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder="e.g., Waiting on API credentials or schema approval..."
          className="flex-1 rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-rose-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-rose-400"
        />
        <button
          type="button"
          onClick={add}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-600 bg-rose-700 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-800 dark:border-rose-500/60 dark:bg-rose-600 dark:hover:bg-rose-500 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Flag Blocker
        </button>
      </div>

      {blockers.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {blockers.map((b, idx) => (
            <li
              key={idx}
              className="flex items-center justify-between gap-2 rounded-lg border border-rose-400 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-100"
            >
              <span>{b}</span>
              <button
                type="button"
                onClick={() => onChange(blockers.filter((_, i) => i !== idx))}
                className="rounded p-1 text-rose-800 hover:bg-rose-200 dark:text-rose-200 dark:hover:bg-rose-500/25 cursor-pointer"
                aria-label={`Resolve blocker: ${b}`}
                title="Resolve blocker"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
