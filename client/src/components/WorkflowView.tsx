import { Fragment, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  FolderGit2,
  Layers,
  ListChecks,
  Settings2,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  STEP_DEFINITIONS,
  type StepId,
  type WorkflowEvaluation,
  type WorkflowState,
} from '@glider/shared';
import { STATUS_META, StatusBadge } from './StatusBadge';

const STEP_ICONS: Record<StepId, typeof Settings2> = {
  project_setup: Settings2,
  stack_architecture: Layers,
  workspace_git: FolderGit2,
  story_feature: ListChecks,
  prompt: Sparkles,
  verify_results: ShieldCheck,
};

interface WorkflowViewProps {
  workflow: WorkflowState;
  evaluation: WorkflowEvaluation;
  onOpenStep: (stepId: StepId) => void;
  onNotify: (message: string) => void;
}

export function WorkflowView({ workflow, evaluation, onOpenStep, onNotify }: WorkflowViewProps) {
  const [selectedStepId, setSelectedStepId] = useState<StepId>(workflow.currentStepId);
  const [copiedArtifactKey, setCopiedArtifactKey] = useState<string | null>(null);

  const selectedEval = evaluation.steps[selectedStepId] || evaluation.orderedSteps[0];
  const selectedDef = STEP_DEFINITIONS.find((d) => d.id === selectedEval.stepId)!;

  const { promptGeneration, implementationVerification } = evaluation.milestones;

  const copyArtifact = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedArtifactKey(key);
    onNotify('Copied artifact content to clipboard');
    setTimeout(() => setCopiedArtifactKey(null), 1600);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      {/* Read-only visual map banner + separate milestone tracker */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/65 lg:col-span-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
              <Eye className="h-3 w-3 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
              Read-Only Visual Map
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
              {workflow.projectSetup.name.trim() || 'Untitled Project'} Workflow Map
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              Select any stage below to inspect decisions, blockers, and generated files or prompts. Use{' '}
              <strong className="text-slate-900 dark:text-white">Open step</strong> to edit in Interactive Workflow.
            </p>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-600 dark:bg-slate-400" aria-hidden="true" /> Not Started
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-600 dark:bg-amber-400" aria-hidden="true" /> In Progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-600 dark:bg-rose-400" aria-hidden="true" /> Blocked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" /> Complete
            </span>
          </div>
        </div>

        {/* Separate Milestones Card */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
          {/* Milestone 1: Prompt Generation */}
          <div className="flex flex-col justify-between rounded-2xl border border-indigo-300 bg-indigo-50/70 p-4 dark:border-indigo-500/40 dark:bg-indigo-950/30">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Milestone 1: Prompt Generation
                </span>
                <StatusBadge status={promptGeneration.status} size="xs" />
              </div>
              <p className="mt-2 text-xs text-slate-800 dark:text-slate-200">
                {promptGeneration.completed
                  ? `Coding prompt generated (~${promptGeneration.tokenEstimate.toLocaleString()} tokens).`
                  : promptGeneration.stale
                    ? 'Workflow changed since last prompt generation — needs refresh.'
                    : 'Prompt not yet generated.'}
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-700 dark:text-slate-300">
              <span>
                {promptGeneration.generatedAt
                  ? `Generated ${new Date(promptGeneration.generatedAt).toLocaleString()}`
                  : 'Step 5: Prompt'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedStepId('prompt')}
                className="font-bold text-indigo-800 hover:underline dark:text-indigo-300 cursor-pointer"
              >
                Inspect
              </button>
            </div>
          </div>

          {/* Milestone 2: Implementation Verification */}
          <div className="flex flex-col justify-between rounded-2xl border border-emerald-400 bg-emerald-50/70 p-4 dark:border-emerald-500/40 dark:bg-emerald-950/30">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950 dark:text-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Milestone 2: Verification
                </span>
                <StatusBadge status={implementationVerification.status} size="xs" />
              </div>
              <p className="mt-2 text-xs text-slate-800 dark:text-slate-200">
                {implementationVerification.completed
                  ? `Verified (${implementationVerification.outcome?.replace(/_/g, ' ')}) with recorded result.`
                  : implementationVerification.outcome === 'failed' ||
                      implementationVerification.outcome === 'blocked'
                    ? `Blocked — latest recorded verification was ${implementationVerification.outcome}.`
                    : 'Complete only when a passing verification result is recorded.'}
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-700 dark:text-slate-300">
              <span>
                {implementationVerification.recordedAt
                  ? `Recorded ${new Date(implementationVerification.recordedAt).toLocaleString()}`
                  : `${implementationVerification.recordCount} results recorded`}
              </span>
              <button
                type="button"
                onClick={() => setSelectedStepId('verify_results')}
                className="font-bold text-emerald-800 hover:underline dark:text-emerald-300 cursor-pointer"
              >
                Inspect
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Connected Pipeline Map */}
      <div
        role="region"
        aria-label="Visual workflow pipeline"
        className="rounded-2xl border border-slate-300 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/85 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:flex xl:items-stretch xl:gap-2">
          {evaluation.orderedSteps.map((step, idx) => {
            const meta = STATUS_META[step.status];
            const Icon = STEP_ICONS[step.stepId];
            const isSelected = step.stepId === selectedEval.stepId;
            const isMilestoneBridge = step.stepId === 'verify_results';

            return (
              <Fragment key={step.stepId}>
                {idx > 0 && (
                  <div className="hidden flex-col items-center justify-center px-0.5 xl:flex">
                    {isMilestoneBridge && (
                      <span className="mb-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        Handoff
                      </span>
                    )}
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 ${
                        evaluation.orderedSteps[idx - 1].status === 'complete'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                )}

                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedStepId(step.stepId)}
                  className={`flex flex-1 flex-col justify-between rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-indigo-700 bg-indigo-50 shadow-sm dark:border-indigo-400 dark:bg-indigo-500/20'
                      : `${meta.ringClass} bg-white hover:bg-slate-50 dark:bg-slate-900/80 dark:hover:bg-slate-900`
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-slate-300 bg-slate-100 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                        {step.order}
                      </span>
                      <Icon className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                    </div>

                    <div className="mt-2.5 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                      {step.title}
                    </div>

                    <div className="mt-2">
                      <StatusBadge status={step.status} size="xs" />
                    </div>

                    <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                      {step.summary}
                    </p>
                  </div>

                  <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                    {step.milestone && (
                      <div
                        className={`text-[10px] font-bold uppercase tracking-wide ${
                          step.milestone === 'prompt_generation'
                            ? 'text-indigo-800 dark:text-indigo-300'
                            : 'text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {step.milestone === 'prompt_generation' ? '★ Prompt Milestone' : '★ Verify Milestone'}
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                      <span>{step.decisions.length} decisions</span>
                      {step.blockers.length > 0 ? (
                        <span className="text-rose-800 dark:text-rose-300">{step.blockers.length} blocked</span>
                      ) : step.missingInfo.length > 0 ? (
                        <span className="text-amber-900 dark:text-amber-300">{step.missingInfo.length} missing</span>
                      ) : (
                        <span className="text-emerald-800 dark:text-emerald-300">Synced</span>
                      )}
                    </div>
                  </div>
                </button>
              </Fragment>
            );
          })}
        </div>
      </div>

      {/* Selected Step Read-Only Summary Panel */}
      <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 dark:shadow-none sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Step {selectedEval.order}
              </span>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">{selectedEval.title}</h3>
              <StatusBadge status={selectedEval.status} />
            </div>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{selectedDef.description}</p>
          </div>

          <button
            type="button"
            onClick={() => onOpenStep(selectedEval.stepId)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 sm:w-auto cursor-pointer"
          >
            Open step
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Decisions */}
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/75 lg:col-span-6">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              Decisions ({selectedEval.decisions.length})
            </div>
            {selectedEval.decisions.length === 0 ? (
              <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">No decisions recorded for this step yet.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs text-slate-900 dark:text-slate-100">
                {selectedEval.decisions.map((decision, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 leading-relaxed dark:border-slate-800 dark:bg-slate-900"
                  >
                    {decision}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Blockers & Missing Information */}
          <div className="space-y-4 rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/75 lg:col-span-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
                <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                Blockers ({selectedEval.blockers.length})
              </div>
              {selectedEval.blockers.length === 0 ? (
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">No active blockers on this step.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs font-medium text-rose-900 dark:text-rose-100">
                  {selectedEval.blockers.map((blocker, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-rose-400 bg-rose-50 px-3 py-2 dark:border-rose-500/40 dark:bg-rose-950/40"
                    >
                      {blocker}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Missing Information ({selectedEval.missingInfo.length})
              </div>
              {selectedEval.missingInfo.length === 0 ? (
                <p className="mt-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  All required information for this step is filled in.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs font-medium text-amber-950 dark:text-amber-100">
                  {selectedEval.missingInfo.map((info, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 dark:border-amber-500/35 dark:bg-amber-950/35"
                    >
                      {info}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Generated Files, Commands, Prompts & Verification Artifacts */}
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/75 lg:col-span-12">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-900 dark:text-cyan-300">
              <FileCode2 className="h-4 w-4" aria-hidden="true" />
              Generated Files, Prompts &amp; Artifacts ({selectedEval.artifacts.length})
            </div>

            {selectedEval.artifacts.length === 0 ? (
              <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                No files, prompts, or recorded outputs generated for this step yet.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {selectedEval.artifacts.map((art, idx) => {
                  const key = `${selectedEval.stepId}-${idx}`;
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-slate-300 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {art.kind === 'command' ? (
                            <Terminal className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                          ) : art.kind === 'prompt' ? (
                            <Sparkles className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                          ) : (
                            <FileCode2 className="h-4 w-4 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                          )}
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{art.label}</span>
                          {art.meta && (
                            <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              {art.meta}
                            </span>
                          )}
                        </div>
                        {art.preview && (
                          <button
                            type="button"
                            onClick={() => copyArtifact(key, art.preview!)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-400 cursor-pointer"
                          >
                            {copiedArtifactKey === key ? (
                              <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3 w-3" aria-hidden="true" />
                            )}
                            {copiedArtifactKey === key ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </div>
                      {art.preview && (
                        <pre className="mt-2.5 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-300 bg-slate-100 p-3 font-mono text-[11px] leading-relaxed text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                          {art.preview}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
