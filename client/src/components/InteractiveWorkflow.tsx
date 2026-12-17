import {
  ArrowLeft,
  ArrowRight,
  FolderGit2,
  Layers,
  ListChecks,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  STEP_DEFINITIONS,
  STEP_ORDER,
  type CloudProvider,
  type ProjectWorkspace,
  type ScaffoldLog,
  type StackCatalog,
  type StackCatalogCategory,
  type StepId,
  type VerificationOutcome,
  type WorkflowEvaluation,
  type WorkflowState,
} from '@glider/shared';
import type { CloudStatusResponse } from '../api';
import type { LocalFolderBinding, LocalSyncSummary } from '../services/localWorkspaceFs';
import { STATUS_META, StatusBadge } from './StatusBadge';
import { ProjectSetupStep } from './steps/ProjectSetupStep';
import { StackArchitectureStep } from './steps/StackArchitectureStep';
import { WorkspaceGitStep } from './steps/WorkspaceGitStep';
import { StoryFeatureStep } from './steps/StoryFeatureStep';
import { PromptStep } from './steps/PromptStep';
import { VerifyResultsStep } from './steps/VerifyResultsStep';

const STEP_ICONS: Record<StepId, typeof Settings2> = {
  project_setup: Settings2,
  stack_architecture: Layers,
  workspace_git: FolderGit2,
  story_feature: ListChecks,
  prompt: Sparkles,
  verify_results: ShieldCheck,
};

interface InteractiveWorkflowProps {
  project: ProjectWorkspace;
  workflow: WorkflowState;
  evaluation: WorkflowEvaluation;
  cloudStatus: CloudStatusResponse | null;
  stackCatalog: StackCatalog;
  serverLocalFsAvailable: boolean;
  localFolderBinding: LocalFolderBinding | null;
  lastLocalSync: LocalSyncSummary | null;
  syncingLocal: boolean;
  onUpdateWorkflow: (updater: (prev: WorkflowState) => WorkflowState) => void;
  onSelectStep: (stepId: StepId) => void;
  onOpenSettings: (category?: StackCatalogCategory) => void;
  onScaffold: (options: { dryRun: boolean; overwrite: boolean }) => Promise<ScaffoldLog | null>;
  onInitGit: () => Promise<void>;
  onConnectLocalFolder: () => Promise<void>;
  onDisconnectLocalFolder: () => Promise<void>;
  onSyncLocalFiles: () => Promise<void>;
  onSaveDraft: (title: string, content: string) => Promise<void>;
  onDeleteDraft: (draftId: string) => Promise<void>;
  onExportTemplate: (payload: {
    provider: CloudProvider;
    format: 'json' | 'markdown';
    accessToken?: string;
    sanitize?: boolean;
  }) => Promise<void>;
  onRecordVerification: (payload: {
    outcome: VerificationOutcome;
    summary: string;
    testsRun: string;
    evidenceNotes: string;
    commitOrPrRef: string;
    verifiedBy: string;
  }) => Promise<void>;
  onPromptGenerated: () => void;
  onNotify: (message: string) => void;
}

export function InteractiveWorkflow({
  project,
  workflow,
  evaluation,
  cloudStatus,
  stackCatalog,
  serverLocalFsAvailable,
  localFolderBinding,
  lastLocalSync,
  syncingLocal,
  onUpdateWorkflow,
  onSelectStep,
  onOpenSettings,
  onScaffold,
  onInitGit,
  onConnectLocalFolder,
  onDisconnectLocalFolder,
  onSyncLocalFiles,
  onSaveDraft,
  onDeleteDraft,
  onExportTemplate,
  onRecordVerification,
  onPromptGenerated,
  onNotify,
}: InteractiveWorkflowProps) {
  const currentStepId = workflow.currentStepId;
  const currentIndex = STEP_ORDER.indexOf(currentStepId);
  const currentDef = STEP_DEFINITIONS[currentIndex] || STEP_DEFINITIONS[0];
  const currentEval = evaluation.steps[currentStepId];

  const prevStepId = currentIndex > 0 ? STEP_ORDER[currentIndex - 1] : null;
  const nextStepId = currentIndex < STEP_ORDER.length - 1 ? STEP_ORDER[currentIndex + 1] : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      {/* Interactive Stepper Bar */}
      <nav
        aria-label="Workflow steps"
        className="rounded-2xl border border-slate-300 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/65 sm:p-3"
      >
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2 lg:grid-cols-6">
          {STEP_DEFINITIONS.map((def) => {
            const ev = evaluation.steps[def.id];
            const meta = STATUS_META[ev.status];
            const Icon = STEP_ICONS[def.id];
            const isCurrent = def.id === currentStepId;
            const missingCount = ev.missingInfo.length;
            const blockerCount = ev.blockers.length;

            return (
              <button
                key={def.id}
                type="button"
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onSelectStep(def.id)}
                className={`relative flex flex-col rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  isCurrent
                    ? 'border-indigo-600 bg-indigo-50 shadow-xs dark:border-indigo-400 dark:bg-indigo-500/20'
                    : 'border-slate-300 bg-white hover:border-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/80 dark:hover:border-slate-600 dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                    Step {def.order}
                  </span>
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      isCurrent ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                </div>

                <div className="mt-1.5 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                  {def.shortTitle}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1">
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                  {blockerCount > 0 ? (
                    <span className="rounded border border-rose-400 bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/20 dark:text-rose-200">
                      {blockerCount} blk
                    </span>
                  ) : missingCount > 0 ? (
                    <span className="rounded border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200">
                      {missingCount} missing
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Step Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              Step {currentDef.order} of {STEP_DEFINITIONS.length}
            </span>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl">{currentDef.title}</h2>
            <StatusBadge status={currentEval.status} />
            {currentDef.milestone === 'prompt_generation' && (
              <span className="rounded-full border border-indigo-400 bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200">
                Milestone 1: Prompt Generation
              </span>
            )}
            {currentDef.milestone === 'implementation_verification' && (
              <span className="rounded-full border border-emerald-500 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-200">
                Milestone 2: Implementation Verification
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{currentDef.description}</p>
        </div>
      </div>

      {/* Active Step Body */}
      <div>
        {currentStepId === 'project_setup' && (
          <ProjectSetupStep
            data={workflow.projectSetup}
            evaluation={currentEval}
            serverLocalFsAvailable={serverLocalFsAvailable}
            localFolderBinding={localFolderBinding}
            lastLocalSync={lastLocalSync}
            syncingLocal={syncingLocal}
            onConnectLocalFolder={onConnectLocalFolder}
            onDisconnectLocalFolder={onDisconnectLocalFolder}
            onSyncLocalFiles={onSyncLocalFiles}
            onChange={(next) =>
              onUpdateWorkflow((prev) => ({
                ...prev,
                projectSetup: next,
              }))
            }
          />
        )}

        {currentStepId === 'stack_architecture' && (
          <StackArchitectureStep
            data={workflow.stackArchitecture}
            evaluation={currentEval}
            catalog={stackCatalog}
            onChange={(next) =>
              onUpdateWorkflow((prev) => ({
                ...prev,
                stackArchitecture: next,
              }))
            }
            onOpenSettings={onOpenSettings}
          />
        )}

        {currentStepId === 'workspace_git' && (
          <WorkspaceGitStep
            project={project}
            workflow={workflow}
            evaluation={currentEval}
            serverLocalFsAvailable={serverLocalFsAvailable}
            localFolderBinding={localFolderBinding}
            lastLocalSync={lastLocalSync}
            syncingLocal={syncingLocal}
            onChange={(next) =>
              onUpdateWorkflow((prev) => ({
                ...prev,
                workspaceGit: next,
              }))
            }
            onScaffold={onScaffold}
            onInitGit={onInitGit}
            onConnectLocalFolder={onConnectLocalFolder}
            onSyncLocalFiles={onSyncLocalFiles}
            onNotify={onNotify}
          />
        )}

        {currentStepId === 'story_feature' && (
          <StoryFeatureStep
            workflow={workflow}
            evaluation={currentEval}
            onChange={(next) =>
              onUpdateWorkflow((prev) => ({
                ...prev,
                storyFeature: next,
              }))
            }
          />
        )}

        {currentStepId === 'prompt' && (
          <PromptStep
            workflow={workflow}
            evaluation={currentEval}
            promptIsStale={evaluation.promptIsStale}
            cloudStatus={cloudStatus}
            onChange={(next) =>
              onUpdateWorkflow((prev) => ({
                ...prev,
                prompt: next,
              }))
            }
            onSaveDraft={onSaveDraft}
            onDeleteDraft={onDeleteDraft}
            onExportTemplate={onExportTemplate}
            onPromptGenerated={onPromptGenerated}
            onNotify={onNotify}
          />
        )}

        {currentStepId === 'verify_results' && (
          <VerifyResultsStep
            workflow={workflow}
            evaluation={currentEval}
            onChangeVerification={(next) =>
              onUpdateWorkflow((prev) => ({
                ...prev,
                verification: next,
              }))
            }
            onChangeStoryFeature={(next) =>
              onUpdateWorkflow((prev) => ({
                ...prev,
                storyFeature: next,
              }))
            }
            onRecordVerification={onRecordVerification}
          />
        )}
      </div>

      {/* Step Navigation Footer */}
      <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          disabled={!prevStepId}
          onClick={() => prevStepId && onSelectStep(prevStepId)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-400 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 transition hover:border-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-400 sm:w-auto sm:py-2 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {prevStepId ? `Back: ${evaluation.steps[prevStepId].shortTitle}` : 'First Step'}
        </button>

        <span className="hidden text-center text-xs font-medium text-slate-600 dark:text-slate-300 md:inline">
          Revisit any step anytime — changes sync automatically to Workflow View
        </span>

        <button
          type="button"
          disabled={!nextStepId}
          onClick={() => nextStepId && onSelectStep(nextStepId)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500 sm:w-auto sm:py-2 cursor-pointer"
        >
          {nextStepId ? `Next: ${evaluation.steps[nextStepId].shortTitle}` : 'Final Step'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
