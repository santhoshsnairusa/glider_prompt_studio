import { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  History,
  ShieldCheck,
  Square,
  XCircle,
} from 'lucide-react';
import {
  getActiveWorkItem,
  type StepEvaluation,
  type StoryFeatureData,
  type VerificationData,
  type VerificationOutcome,
  type WorkflowState,
} from '@glider/shared';
import { BlockerManager, MissingInfoCallout } from '../StatusBadge';

interface VerifyResultsStepProps {
  workflow: WorkflowState;
  evaluation: StepEvaluation;
  onChangeVerification: (next: VerificationData) => void;
  onChangeStoryFeature: (next: StoryFeatureData) => void;
  onRecordVerification: (payload: {
    outcome: VerificationOutcome;
    summary: string;
    testsRun: string;
    evidenceNotes: string;
    commitOrPrRef: string;
    verifiedBy: string;
  }) => Promise<void>;
}

const OUTCOME_OPTIONS: {
  value: VerificationOutcome;
  label: string;
  desc: string;
  activeClass: string;
  Icon: typeof CheckCircle2;
}[] = [
  {
    value: 'passed',
    label: 'Passed',
    desc: 'Marks Verify results Complete',
    activeClass:
      'border-emerald-600 bg-emerald-100 text-emerald-950 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-100',
    Icon: CheckCircle2,
  },
  {
    value: 'passed_with_notes',
    label: 'Passed w/ Notes',
    desc: 'Marks Complete with follow-up notes',
    activeClass:
      'border-teal-600 bg-teal-100 text-teal-950 dark:border-teal-400 dark:bg-teal-500/20 dark:text-teal-100',
    Icon: ClipboardCheck,
  },
  {
    value: 'failed',
    label: 'Failed',
    desc: 'Marks step Blocked until fixed',
    activeClass:
      'border-rose-600 bg-rose-100 text-rose-950 dark:border-rose-400 dark:bg-rose-500/20 dark:text-rose-100',
    Icon: XCircle,
  },
  {
    value: 'blocked',
    label: 'Blocked',
    desc: 'Cannot verify yet (env/dependency)',
    activeClass:
      'border-amber-600 bg-amber-100 text-amber-950 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-100',
    Icon: AlertOctagon,
  },
];

export function VerifyResultsStep({
  workflow,
  evaluation,
  onChangeVerification,
  onChangeStoryFeature,
  onRecordVerification,
}: VerifyResultsStepProps) {
  const data = workflow.verification;
  const activeItem = getActiveWorkItem(workflow);
  const criteria = (activeItem?.acceptanceCriteria || []).filter((c) => c.text.trim());
  const [submitting, setSubmitting] = useState(false);

  const update = <K extends keyof VerificationData>(key: K, value: VerificationData[K]) => {
    onChangeVerification({ ...data, [key]: value });
  };

  const toggleCriterion = (criterionId: string) => {
    if (!activeItem) return;
    const nextItems = workflow.storyFeature.items.map((item) =>
      item.id === activeItem.id
        ? {
            ...item,
            acceptanceCriteria: item.acceptanceCriteria.map((c) =>
              c.id === criterionId ? { ...c, verified: !c.verified } : c,
            ),
          }
        : item,
    );
    onChangeStoryFeature({ ...workflow.storyFeature, items: nextItems });
  };

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.draftSummary.trim()) return;
    setSubmitting(true);
    try {
      await onRecordVerification({
        outcome: data.draftOutcome,
        summary: data.draftSummary,
        testsRun: data.draftTestsRun,
        evidenceNotes: data.draftEvidenceNotes,
        commitOrPrRef: data.draftCommitOrPrRef,
        verifiedBy: data.draftVerifiedBy || workflow.projectSetup.owner || 'Developer',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const labelClass = 'block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300';
  const inputClass =
    'mt-1.5 w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-emerald-700 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-emerald-400';

  return (
    <div className="space-y-6">
      {/* Milestone 2 explicit separation banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500 bg-emerald-50 px-4 py-3 text-xs dark:border-emerald-500/45 dark:bg-emerald-950/35">
        <div className="flex items-center gap-2 text-emerald-950 dark:text-emerald-100">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
          <span>
            <strong>Milestone 2 — Implementation Verification:</strong> Separate from Prompt Generation. This step is
            marked <strong>Complete</strong> only when you record a passing verification result below.
          </span>
        </div>
      </div>

      <MissingInfoCallout missingInfo={evaluation.missingInfo} blockers={evaluation.blockers} />

      {/* Synced Acceptance Criteria Checklist */}
      <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Acceptance Criteria Verification ({criteria.filter((c) => c.verified).length}/{criteria.length})
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Check off each criterion from Step 4 ({activeItem?.title || 'Active work item'}) as you validate the
              implementation.
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {criteria.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
              No acceptance criteria defined in Step 4 yet. You can still record test &amp; verification results below.
            </div>
          )}
          {criteria.map((ac) => (
            <button
              key={ac.id}
              type="button"
              aria-pressed={ac.verified}
              onClick={() => toggleCriterion(ac.id)}
              className={`flex w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition cursor-pointer ${
                ac.verified
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500/45 dark:bg-emerald-950/35 dark:text-emerald-100'
                  : 'border-slate-300 bg-slate-50 text-slate-900 hover:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-500'
              }`}
            >
              {ac.verified ? (
                <CheckSquare className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <Square className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-400" aria-hidden="true" />
              )}
              <span className={ac.verified ? 'line-through opacity-85' : ''}>{ac.text}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Record Verification Result Form */}
      <form
        onSubmit={handleRecord}
        className="space-y-4 rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none"
      >
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Record Verification Result</h3>
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Log test output, build status, and verification outcome to save your verification record and update both tabs.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label="Verification outcome">
          {OUTCOME_OPTIONS.map((opt) => {
            const active = data.draftOutcome === opt.value;
            const Icon = opt.Icon;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => update('draftOutcome', opt.value)}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  active
                    ? opt.activeClass
                    : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-500'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {opt.label}
                </div>
                <div className="mt-1 text-[11px]">{opt.desc}</div>
              </button>
            );
          })}
        </div>

        <div>
          <label htmlFor="vr-summary" className={labelClass}>
            Result Summary <span className="text-rose-700 dark:text-rose-400">*</span>
          </label>
          <input
            id="vr-summary"
            type="text"
            required
            value={data.draftSummary}
            onChange={(e) => update('draftSummary', e.target.value)}
            placeholder="e.g., Typecheck, unit tests, and manual tab-sync verification all passed."
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="vr-tests" className={labelClass}>
              Tests / Commands Executed
            </label>
            <input
              id="vr-tests"
              type="text"
              value={data.draftTestsRun}
              onChange={(e) => update('draftTestsRun', e.target.value)}
              placeholder="npm run typecheck && npm test && npm run build"
              className={`${inputClass} font-mono text-xs`}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="vr-ref" className={labelClass}>
                Commit / PR Ref
              </label>
              <input
                id="vr-ref"
                type="text"
                value={data.draftCommitOrPrRef}
                onChange={(e) => update('draftCommitOrPrRef', e.target.value)}
                placeholder="PR #42 / abc123f"
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
            <div>
              <label htmlFor="vr-by" className={labelClass}>
                Verified By
              </label>
              <input
                id="vr-by"
                type="text"
                value={data.draftVerifiedBy}
                onChange={(e) => update('draftVerifiedBy', e.target.value)}
                placeholder={workflow.projectSetup.owner || 'Developer'}
                className={`${inputClass} text-xs`}
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="vr-evidence" className={labelClass}>
            Evidence &amp; Follow-Up Notes
          </label>
          <textarea
            id="vr-evidence"
            rows={3}
            value={data.draftEvidenceNotes}
            onChange={(e) => update('draftEvidenceNotes', e.target.value)}
            placeholder="Paste key test metrics, edge cases checked, or failure details if failed/blocked..."
            className={`${inputClass} text-xs`}
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || !data.draftSummary.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Recording...' : 'Record Verification Result'}
          </button>
        </div>
      </form>

      {/* Verification History Log */}
      <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-700 dark:text-slate-300" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Recorded Verification History ({data.records.length})
          </h3>
        </div>

        {data.records.length === 0 ? (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            No verification results have been recorded yet. Record a result above to complete verification.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {data.records.map((rec, idx) => {
              const isPass = rec.outcome === 'passed' || rec.outcome === 'passed_with_notes';
              return (
                <div
                  key={rec.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    isPass
                      ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-950/30'
                      : 'border-rose-400 bg-rose-50 dark:border-rose-500/45 dark:bg-rose-950/35'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isPass
                            ? 'border-emerald-500 bg-emerald-100 text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : 'border-rose-500 bg-rose-100 text-rose-950 dark:border-rose-400/50 dark:bg-rose-500/20 dark:text-rose-200'
                        }`}
                      >
                        {rec.outcome.replace(/_/g, ' ')}
                      </span>
                      {idx === 0 && (
                        <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          Latest
                        </span>
                      )}
                      <span className="font-bold text-slate-900 dark:text-white">{rec.summary}</span>
                    </div>
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      {rec.verifiedBy} • {new Date(rec.recordedAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-800 dark:text-slate-200">
                    <span>
                      Criteria passed: <strong>{rec.criteriaPassedCount}/{rec.criteriaTotalCount}</strong>
                    </span>
                    {rec.testsRun && (
                      <span>
                        Commands:{' '}
                        <code className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-950">
                          {rec.testsRun}
                        </code>
                      </span>
                    )}
                    {rec.commitOrPrRef && <span>Ref: {rec.commitOrPrRef}</span>}
                  </div>
                  {rec.evidenceNotes && (
                    <p className="mt-2 whitespace-pre-wrap rounded border border-slate-200 bg-white p-2 text-[11px] text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                      {rec.evidenceNotes}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <BlockerManager blockers={data.blockers} onChange={(blockers) => update('blockers', blockers)} />
    </div>
  );
}
