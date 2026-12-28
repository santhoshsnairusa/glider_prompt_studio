import { ArrowUpRight, Lock, Sparkles } from 'lucide-react';
import type { EditionDescriptor } from '../../design-system/entitlements';

export interface UpgradeNoticeProps {
  featureName: string;
  requiredEdition: EditionDescriptor;
  currentEdition: EditionDescriptor;
  description?: string;
  onViewSubscription?: () => void;
  compact?: boolean;
}

export function UpgradeNotice({
  featureName,
  requiredEdition,
  currentEdition,
  description,
  onViewSubscription,
  compact = false,
}: UpgradeNoticeProps) {
  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-300 bg-violet-50 px-3 py-2 text-xs dark:border-violet-500/40 dark:bg-violet-950/35">
        <div className="flex items-center gap-2 text-violet-950 dark:text-violet-100">
          <Lock className="h-3.5 w-3.5 shrink-0 text-violet-700 dark:text-violet-300" aria-hidden="true" />
          <span>
            <strong>{featureName}</strong> requires the{' '}
            <strong>{requiredEdition.label}</strong> (currently on {currentEdition.shortLabel}).
          </span>
        </div>
        {onViewSubscription && (
          <button
            type="button"
            onClick={onViewSubscription}
            className="inline-flex items-center gap-1 rounded-md bg-violet-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-800 dark:bg-violet-600 dark:hover:bg-violet-500 cursor-pointer"
          >
            View Editions
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/40 dark:bg-violet-950/60 dark:text-violet-300">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{featureName}</h2>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${requiredEdition.badgeClass}`}
              >
                {requiredEdition.label}
              </span>
            </div>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {description || requiredEdition.description}
            </p>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              Current workspace entitlement:{' '}
              <strong className="text-slate-900 dark:text-slate-100">{currentEdition.label}</strong>.
              Entitlements are managed centrally via Nexa Application Manager.
            </p>
          </div>
        </div>

        {onViewSubscription && (
          <button
            type="button"
            onClick={onViewSubscription}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 dark:bg-violet-600 dark:hover:bg-violet-500 cursor-pointer"
          >
            Compare Editions
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
