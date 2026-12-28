import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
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
import { PromptViewer, StatusIndicator, WorkflowViewer, WorkspacePanel } from './ui';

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
    window.setTimeout(() => setCopiedArtifactKey(null), 1600);
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Milestone Summary Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
              Milestone 1: Prompt Generation
            </span>
            <StatusIndicator stepStatus={promptGeneration.status} size="xs" />
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {promptGeneration.completed
              ? `Coding prompt synthesized (~${promptGeneration.tokenEstimate.toLocaleString()} est. tokens).`
              : promptGeneration.stale
                ? 'Upstream workflow decisions changed since last generation — refresh recommended.'
                : 'Prompt has not been generated yet.'}
          </p>
          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {promptGeneration.generatedAt
                ? `Generated ${new Date(promptGeneration.generatedAt).toLocaleString()}`
                : 'Stage 6: Prompt Generation'}
            </span>
            <button
              type="button"
              onClick={() => onOpenStep('prompt')}
              className="font-semibold text-cyan-800 hover:underline dark:text-cyan-300 cursor-pointer"
            >
              Open Prompt Builder
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              Milestone 2: Implementation Verification
            </span>
            <StatusIndicator stepStatus={implementationVerification.status} size="xs" />
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {implementationVerification.completed
              ? `Verified (${implementationVerification.outcome?.replace(/_/g, ' ')}) with recorded outcome.`
              : implementationVerification.outcome === 'failed' ||
                  implementationVerification.outcome === 'blocked'
                ? `Blocked — latest recorded verification was ${implementationVerification.outcome}.`
                : 'Marked Complete only after a passing verification result is recorded.'}
          </p>
          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {implementationVerification.recordedAt
                ? `Recorded ${new Date(implementationVerification.recordedAt).toLocaleString()}`
                : `${implementationVerification.recordCount} result(s) recorded`}
            </span>
            <button
              type="button"
              onClick={() => onOpenStep('verify_results')}
              className="font-semibold text-emerald-800 hover:underline dark:text-emerald-300 cursor-pointer"
            >
              Open Verification
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Zoomable & Pannable Visual Map */}
      <WorkflowViewer
        workflow={workflow}
        evaluation={evaluation}
        selectedStepId={selectedEval.stepId}
        onSelectStep={setSelectedStepId}
        onOpenStep={onOpenStep}
      />

      {/* Selected Step Inspector */}
      <WorkspacePanel
        title={`Stage ${selectedEval.order}: ${selectedEval.title}`}
        subtitle={selectedDef.description}
        headerRight={
          <div className="flex items-center gap-2">
            <StatusIndicator stepStatus={selectedEval.status} size="xs" />
            <button
              type="button"
              onClick={() => onOpenStep(selectedEval.stepId)}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 dark:hover:bg-cyan-500 cursor-pointer"
            >
              Open in Interactive Workspace
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Decisions */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70 lg:col-span-6">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Decisions ({selectedEval.decisions.length})
            </div>
            {selectedEval.decisions.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No decisions recorded for this stage yet.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-800 dark:text-slate-200">
                {selectedEval.decisions.map((decision, idx) => (
                  <li
                    key={idx}
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    {decision}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Blockers & Missing Info */}
          <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70 lg:col-span-6">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              Blockers &amp; Missing Information
            </div>

            {selectedEval.blockers.length === 0 && selectedEval.missingInfo.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                No blockers or missing required fields on this stage.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedEval.blockers.map((b, i) => (
                  <div
                    key={`blk-${i}`}
                    className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs text-red-900 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200"
                  >
                    <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{b}</span>
                  </div>
                ))}
                {selectedEval.missingInfo.map((m, i) => (
                  <div
                    key={`mis-${i}`}
                    className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{m}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Generated Artifacts */}
          {selectedEval.artifacts.length > 0 && (
            <div className="space-y-2.5 lg:col-span-12">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Generated Artifacts ({selectedEval.artifacts.length})
              </div>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {selectedEval.artifacts.map((art, idx) => {
                  const key = `${selectedEval.stepId}-${idx}`;
                  return (
                    <div
                      key={key}
                      className="rounded-md border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {art.kind === 'command' ? (
                            <Terminal className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                          ) : (
                            <FileCode2 className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                          )}
                          {art.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyArtifact(key, art.preview || '')}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                        >
                          {copiedArtifactKey === key ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      {art.kind === 'prompt' || art.kind === 'draft' ? (
                        <div className="p-2">
                          <PromptViewer
                            text={art.preview || ''}
                            showLineNumbers
                            showLegend
                            maxHeightClass="max-h-56"
                            ariaLabel={`${art.label} color-coded viewer`}
                          />
                        </div>
                      ) : (
                        <pre className="max-h-48 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
                          {art.preview}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </WorkspacePanel>
    </div>
  );
}
