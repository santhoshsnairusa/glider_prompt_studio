import { useState } from 'react';
import {
  Cpu,
  FolderGit2,
  Layers,
  ListChecks,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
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
import type { AiRequestOverride, AiStatusResponse, CloudStatusResponse } from '../api';
import type { LocalFolderBinding, LocalSyncSummary } from '../services/localWorkspaceFs';
import { StatusIndicator, StepWizard, type WizardStepItem } from './ui';
import { ProjectSetupStep } from './steps/ProjectSetupStep';
import { StackArchitectureStep } from './steps/StackArchitectureStep';
import { WorkspaceGitStep } from './steps/WorkspaceGitStep';
import { StoryFeatureStep } from './steps/StoryFeatureStep';
import { PromptStep } from './steps/PromptStep';
import { VerifyResultsStep } from './steps/VerifyResultsStep';

export type WorkspaceStageId =
  | 'project_setup'
  | 'tech_stack'
  | 'architecture'
  | 'workspace_git'
  | 'story_feature'
  | 'prompt'
  | 'verify_results';

const STAGE_ORDER: readonly WorkspaceStageId[] = [
  'project_setup',
  'tech_stack',
  'architecture',
  'workspace_git',
  'story_feature',
  'prompt',
  'verify_results',
];

function stageToStepId(stage: WorkspaceStageId): StepId {
  if (stage === 'tech_stack' || stage === 'architecture') return 'stack_architecture';
  return stage;
}

function stepIdToDefaultStage(stepId: StepId, currentSub: 'tech_stack' | 'architecture'): WorkspaceStageId {
  if (stepId === 'stack_architecture') return currentSub;
  return stepId;
}

interface InteractiveWorkflowProps {
  project: ProjectWorkspace;
  workflow: WorkflowState;
  evaluation: WorkflowEvaluation;
  cloudStatus: CloudStatusResponse | null;
  aiStatus?: AiStatusResponse | null;
  aiOverride?: AiRequestOverride;
  stackCatalog: StackCatalog;
  serverLocalFsAvailable: boolean;
  localFolderBinding: LocalFolderBinding | null;
  lastLocalSync: LocalSyncSummary | null;
  syncingLocal: boolean;
  unsavedChanges?: boolean;
  stackStageHint?: 'tech_stack' | 'architecture';
  onSaveDraftNow?: () => void;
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
  aiStatus,
  aiOverride,
  stackCatalog,
  serverLocalFsAvailable,
  localFolderBinding,
  lastLocalSync,
  syncingLocal,
  unsavedChanges = false,
  stackStageHint = 'tech_stack',
  onSaveDraftNow,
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
  const [stackSubStage, setStackSubStage] = useState<'tech_stack' | 'architecture'>(stackStageHint);

  const activeStage: WorkspaceStageId = stepIdToDefaultStage(workflow.currentStepId, stackSubStage);
  const currentStepId = stageToStepId(activeStage);
  const currentEval = evaluation.steps[currentStepId];
  const stageIndex = STAGE_ORDER.indexOf(activeStage);

  const selectStage = (stage: WorkspaceStageId) => {
    if (stage === 'tech_stack' || stage === 'architecture') {
      setStackSubStage(stage);
      onSelectStep('stack_architecture');
    } else {
      onSelectStep(stage);
    }
  };

  const stackEval = evaluation.steps.stack_architecture;

  const wizardSteps: WizardStepItem[] = [
    {
      id: 'project_setup',
      order: 1,
      label: 'Project Setup',
      shortLabel: 'Project Setup',
      status: evaluation.steps.project_setup.status,
      missingCount: evaluation.steps.project_setup.missingInfo.length,
      blockerCount: evaluation.steps.project_setup.blockers.length,
      icon: <Settings2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />,
    },
    {
      id: 'tech_stack',
      order: 2,
      label: 'Technology Stack',
      shortLabel: 'Tech Stack',
      status: stackEval.status,
      missingCount: stackEval.missingInfo.length,
      blockerCount: stackEval.blockers.length,
      icon: <Cpu className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />,
    },
    {
      id: 'architecture',
      order: 3,
      label: 'Architecture',
      shortLabel: 'Architecture',
      status: stackEval.status,
      missingCount: stackEval.missingInfo.length,
      blockerCount: stackEval.blockers.length,
      icon: <Layers className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />,
    },
    {
      id: 'workspace_git',
      order: 4,
      label: 'Workspace and Git',
      shortLabel: 'Workspace & Git',
      status: evaluation.steps.workspace_git.status,
      missingCount: evaluation.steps.workspace_git.missingInfo.length,
      blockerCount: evaluation.steps.workspace_git.blockers.length,
      icon: <FolderGit2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />,
    },
    {
      id: 'story_feature',
      order: 5,
      label: 'Features and Stories',
      shortLabel: 'Stories',
      status: evaluation.steps.story_feature.status,
      missingCount: evaluation.steps.story_feature.missingInfo.length,
      blockerCount: evaluation.steps.story_feature.blockers.length,
      icon: <ListChecks className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />,
    },
    {
      id: 'prompt',
      order: 6,
      label: 'Prompt Generation',
      shortLabel: 'Prompt',
      status: evaluation.steps.prompt.status,
      missingCount: evaluation.steps.prompt.missingInfo.length,
      blockerCount: evaluation.steps.prompt.blockers.length,
      icon: <Sparkles className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />,
    },
    {
      id: 'verify_results',
      order: 7,
      label: 'Implementation Verification',
      shortLabel: 'Verification',
      status: evaluation.steps.verify_results.status,
      missingCount: evaluation.steps.verify_results.missingInfo.length,
      blockerCount: evaluation.steps.verify_results.blockers.length,
      icon: <ShieldCheck className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />,
    },
  ];

  // Determine first incomplete stage for "Resume Next Step"
  const nextIncompleteStage = wizardSteps.find((s) => s.status !== 'complete')?.id as
    | WorkspaceStageId
    | undefined;
  const showResume = nextIncompleteStage && nextIncompleteStage !== activeStage;

  const activeStageMeta = wizardSteps[stageIndex] || wizardSteps[0];

  return (
    <div className="space-y-4 pb-8">
      <StepWizard
        steps={wizardSteps}
        activeStepId={activeStage}
        onSelectStep={(id) => selectStage(id as WorkspaceStageId)}
        unsavedChanges={unsavedChanges}
        validationSummary={{
          blockers: currentEval.blockers,
          missing: currentEval.missingInfo,
        }}
        lastCompletedStepId={showResume ? nextIncompleteStage : null}
        onResumeLastCompleted={
          showResume && nextIncompleteStage ? () => selectStage(nextIncompleteStage) : undefined
        }
        onSaveDraft={onSaveDraftNow}
        onPrevious={stageIndex > 0 ? () => selectStage(STAGE_ORDER[stageIndex - 1]) : undefined}
        onNext={
          stageIndex < STAGE_ORDER.length - 1
            ? () => {
                onSaveDraftNow?.();
                selectStage(STAGE_ORDER[stageIndex + 1]);
              }
            : undefined
        }
        prevLabel={stageIndex > 0 ? `Back: ${wizardSteps[stageIndex - 1].shortLabel}` : 'Previous'}
        nextLabel={
          stageIndex < STAGE_ORDER.length - 1
            ? `Save & Continue: ${wizardSteps[stageIndex + 1].shortLabel}`
            : 'Save & Continue'
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Stage {activeStageMeta.order} of {wizardSteps.length}
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                {activeStageMeta.label}
              </h2>
              <StatusIndicator stepStatus={currentEval.status} size="xs" />
              {currentStepId === 'prompt' && (
                <StatusIndicator tone="info" size="xs" label="Milestone 1: Prompt Generation" />
              )}
              {currentStepId === 'verify_results' && (
                <StatusIndicator tone="success" size="xs" label="Milestone 2: Verification" />
              )}
            </div>
            {currentStepId === 'stack_architecture' && (
              <div className="text-xs text-slate-600 dark:text-slate-400">
                {activeStage === 'tech_stack'
                  ? 'Focus: Presets, Frontend & Backend Stack'
                  : 'Focus: Architecture Pattern, Databases, Auth & Deployment'}
              </div>
            )}
          </div>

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
              aiStatus={aiStatus}
              aiOverride={aiOverride}
              onNotify={onNotify}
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
              aiStatus={aiStatus}
              aiOverride={aiOverride}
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
      </StepWizard>
    </div>
  );
}
