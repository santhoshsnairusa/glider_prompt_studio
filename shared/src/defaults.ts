import type { ProjectWorkspace, StackArchitectureData, WorkflowState, WorkItem } from './types.js';
import { STACK_PRESETS } from './presets.js';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'untitled-project';
}

export function createWorkItem(partial?: Partial<WorkItem>): WorkItem {
  const now = new Date().toISOString();
  return {
    id: partial?.id || `wi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: partial?.kind || 'feature',
    title: partial?.title || '',
    priority: partial?.priority || 'medium',
    summary: partial?.summary || '',
    impactedAreas: partial?.impactedAreas || '',
    technicalConstraints: partial?.technicalConstraints || '',
    nonGoals: partial?.nonGoals || '',
    acceptanceCriteria: partial?.acceptanceCriteria || [],
    createdAt: partial?.createdAt || now,
    updatedAt: partial?.updatedAt || now,
  };
}

export function applyPresetToStack(presetId: string): Partial<StackArchitectureData> {
  const preset = STACK_PRESETS.find((p) => p.id === presetId);
  if (!preset) return {};
  return {
    mode: 'preset',
    presetId: preset.id,
    frontend: preset.frontend,
    frontendLanguage: preset.frontendLanguage,
    styling: preset.styling,
    stateManagement: preset.stateManagement,
    backend: preset.backend,
    backendLanguage: preset.backendLanguage,
    apiStyle: preset.apiStyle,
    architecturePattern: preset.architecturePattern,
    databases: preset.databases.map((db, idx) => ({
      ...db,
      id: `db-${preset.id}-${idx + 1}`,
    })),
    noDatabaseRequired: false,
    authentication: preset.authentication,
    testingStrategy: preset.testingStrategy,
    deploymentTarget: preset.deploymentTarget,
  };
}

export function createBlankWorkflow(name = '', localWorkspacePath = ''): WorkflowState {
  const item = createWorkItem({ id: 'wi-initial' });
  return {
    currentStepId: 'project_setup',
    activeTab: 'interactive',
    projectSetup: {
      name,
      slug: name ? slugify(name) : '',
      description: '',
      goals: '',
      localWorkspacePath,
      owner: '',
      targetEnvironment: 'fullstack',
      visibility: 'private',
      blockers: [],
    },
    stackArchitecture: {
      mode: 'preset',
      presetId: '',
      frontend: '',
      frontendLanguage: 'TypeScript',
      styling: '',
      stateManagement: '',
      backend: '',
      backendLanguage: 'TypeScript',
      apiStyle: '',
      architecturePattern: '',
      databases: [],
      noDatabaseRequired: false,
      authentication: '',
      testingStrategy: '',
      deploymentTarget: '',
      architectureNotes: '',
      blockers: [],
    },
    workspaceGit: {
      customPaths: [],
      excludedPaths: [],
      gitRemoteUrl: '',
      defaultBranch: 'main',
      featureBranchPrefix: 'feat/',
      commitConvention: 'conventional',
      gitignorePreset: 'node-typescript',
      gitInitialized: false,
      scaffoldStatus: 'not_scaffolded',
      blockers: [],
    },
    storyFeature: {
      items: [item],
      activeItemId: item.id,
      blockers: [],
    },
    prompt: {
      style: 'detailed',
      includeFolderStructure: true,
      includeGitInstructions: true,
      includeVerificationChecklist: true,
      customInstructions: '',
      generatedPrompt: '',
      editedPrompt: '',
      isManuallyEdited: false,
      tokenEstimate: 0,
      characterCount: 0,
      wordCount: 0,
      sourceFingerprint: '',
      drafts: [],
      exports: [],
      blockers: [],
    },
    verification: {
      draftOutcome: 'passed',
      draftSummary: '',
      draftTestsRun: '',
      draftEvidenceNotes: '',
      draftCommitOrPrRef: '',
      draftVerifiedBy: '',
      records: [],
      blockers: [],
    },
  };
}

export function createSampleProject(id = 'sample-glider-workspace'): ProjectWorkspace {
  const now = new Date().toISOString();
  const base = createBlankWorkflow('Nexa Order Portal', 'C:\\WorkSpace\\Samples\\nexa-order-portal');
  base.currentStepId = 'story_feature';
  base.projectSetup = {
    ...base.projectSetup,
    name: 'Nexa Order Portal',
    slug: 'nexa-order-portal',
    description: 'Internal B2B order tracking and fulfillment portal with real-time status updates.',
    goals: 'Reduce order triage latency by 40% and provide audit-logged workflow visibility for operations teams.',
    localWorkspacePath: 'C:\\WorkSpace\\Samples\\nexa-order-portal',
    owner: 'Platform Engineering',
    targetEnvironment: 'fullstack',
    visibility: 'private',
    blockers: [],
  };
  base.stackArchitecture = {
    ...base.stackArchitecture,
    ...applyPresetToStack('mern-ts'),
    architectureNotes: 'Keep shared domain types and validators in a shared workspace package so API and UI stay synchronized.',
    blockers: [],
  };
  base.workspaceGit = {
    ...base.workspaceGit,
    gitRemoteUrl: 'https://github.com/nexaware/nexa-order-portal.git',
    defaultBranch: 'main',
    featureBranchPrefix: 'feat/',
    commitConvention: 'conventional',
    gitignorePreset: 'node-typescript',
    gitInitialized: false,
    scaffoldStatus: 'not_scaffolded',
    blockers: [],
  };
  const workItem = createWorkItem({
    id: 'wi-order-timeline',
    kind: 'feature',
    title: 'Real-time order status timeline and exception alerts',
    priority: 'high',
    summary: 'Display chronological fulfillment milestones for each order and flag stalled shipments with actionable blocker details.',
    impactedAreas: 'client/src/pages/OrderDetail.tsx, server/src/routes/orders.ts, shared/src/orderStatus.ts',
    technicalConstraints: 'Must persist status snapshots in MongoDB and remain readable offline or on slow connections.',
    nonGoals: 'Carrier webhook retry infrastructure is handled in a separate billing service.',
    acceptanceCriteria: [
      { id: 'ac-1', text: 'Users can view all 5 fulfillment stages with clear status badges.', verified: false },
      { id: 'ac-2', text: 'Blocked orders display the exact blocker reason and owner.', verified: false },
      { id: 'ac-3', text: 'Timeline state persists to MongoDB and survives page reloads.', verified: false },
    ],
  });
  base.storyFeature = {
    items: [workItem],
    activeItemId: workItem.id,
    blockers: [],
  };

  return {
    id,
    createdAt: now,
    updatedAt: now,
    workflow: base,
  };
}
