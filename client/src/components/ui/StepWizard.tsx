import type { ReactNode } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  PlayCircle,
  Save,
} from 'lucide-react';
import type { StepStatus } from '@glider/shared';
import { STATUS_META } from '../StatusBadge';

export interface WizardStepItem {
  id: string;
  order: number;
  label: string;
  shortLabel?: string;
  status: StepStatus;
  missingCount?: number;
  blockerCount?: number;
  icon?: ReactNode;
}

export interface StepWizardProps {
  steps: WizardStepItem[];
  activeStepId: string;
  onSelectStep: (stepId: string) => void;
  unsavedChanges?: boolean;
  validationSummary?: { blockers: string[]; missing: string[] };
  lastCompletedStepId?: string | null;
  onResumeLastCompleted?: () => void;
  onSaveDraft?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  prevLabel?: string;
  children: ReactNode;
}

export function StepWizard({
  steps,
  activeStepId,
  onSelectStep,
  unsavedChanges = false,
  validationSummary,
  lastCompletedStepId,
  onResumeLastCompleted,
  onSaveDraft,
  onPrevious,
  onNext,
  nextLabel = 'Save & Continue',
  prevLabel = 'Previous',
  children,
}: StepWizardProps) {
  const activeIndex = steps.findIndex((s) => s.id === activeStepId);
  const completedCount = steps.filter((s) => s.status === 'complete').length;

  return (
    <div className="space-y-5">
      {/* Compact Stepper Strip */}
      <nav
        aria-label="Guided workflow steps"
        className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Stage {activeIndex >= 0 ? activeIndex + 1 : 1} of {steps.length}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {completedCount}/{steps.length} done
            </span>
            {unsavedChanges && (
              <span className="rounded border border-amber-500/40 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                Unsaved changes
              </span>
            )}
          </div>

          {lastCompletedStepId && onResumeLastCompleted && (
            <button
              type="button"
              onClick={onResumeLastCompleted}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-cyan-950/50 cursor-pointer"
            >
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Resume Next Step
            </button>
          )}
        </div>

        <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-7">
          {steps.map((step) => {
            const meta = STATUS_META[step.status];
            const isActive = step.id === activeStepId;
            return (
              <li key={step.id}>
                <button
                  type="button"
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => onSelectStep(step.id)}
                  className={`flex h-full w-full flex-col justify-between rounded-md border px-2.5 py-2 text-left transition cursor-pointer ${
                    isActive
                      ? 'border-cyan-600 bg-cyan-50/70 dark:border-cyan-400 dark:bg-cyan-950/45'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                      {step.order}
                    </span>
                    {step.status === 'complete' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      step.icon
                    )}
                  </div>
                  <span className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {step.shortLabel || step.label}
                  </span>
                  <div className="mt-1.5 flex items-center gap-1 text-[10px]">
                    <span className="text-slate-600 dark:text-slate-400">{meta.label}</span>
                    {(step.blockerCount || 0) > 0 && (
                      <span className="font-bold text-red-700 dark:text-red-400">
                        · {step.blockerCount} blk
                      </span>
                    )}
                    {!(step.blockerCount || 0) && (step.missingCount || 0) > 0 && (
                      <span className="font-semibold text-amber-700 dark:text-amber-300">
                        · {step.missingCount}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Active Step Content */}
      <div>{children}</div>

      {/* Validation Summary + Sticky Footer Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {validationSummary && validationSummary.blockers.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-red-700 dark:text-red-400">
              <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
              {validationSummary.blockers.length} blocker(s)
            </span>
          ) : validationSummary && validationSummary.missing.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {validationSummary.missing.length} item(s) remaining for completion
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Stage requirements satisfied
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onPrevious && (
            <button
              type="button"
              onClick={onPrevious}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {prevLabel}
            </button>
          )}
          {onSaveDraft && (
            <button
              type="button"
              onClick={onSaveDraft}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-cyan-400 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Draft
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 dark:hover:bg-cyan-500 cursor-pointer"
            >
              <span>{nextLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
