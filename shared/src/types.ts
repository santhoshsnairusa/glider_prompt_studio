export type StepId =
  | 'project_setup'
  | 'stack_architecture'
  | 'workspace_git'
  | 'story_feature'
  | 'prompt'
  | 'verify_results';

export type StepStatus = 'not_started' | 'in_progress' | 'blocked' | 'complete';

export type WorkspaceTab = 'interactive' | 'workflow_view';

export interface StepDefinition {
  id: StepId;
  order: number;
  title: string;
  shortTitle: string;
  description: string;
  milestone?: 'prompt_generation' | 'implementation_verification';
}

export const STEP_DEFINITIONS: readonly StepDefinition[] = [
  {
    id: 'project_setup',
    order: 1,
    title: 'Project setup',
    shortTitle: 'Project setup',
    description: 'Define project identity, goals, local workspace path, and constraints.',
  },
  {
    id: 'stack_architecture',
    order: 2,
    title: 'Stack and architecture',
    shortTitle: 'Stack & architecture',
    description: 'Select a preset or manually configure stack, architecture pattern, and databases.',
  },
  {
    id: 'workspace_git',
    order: 3,
    title: 'Workspace and Git',
    shortTitle: 'Workspace & Git',
    description: 'Preview folder structure, scaffold the local workspace, and generate Git setup commands.',
  },
  {
    id: 'story_feature',
    order: 4,
    title: 'Story or feature',
    shortTitle: 'Story or feature',
    description: 'Add a story, feature, or bug fix with clear acceptance criteria.',
  },
  {
    id: 'prompt',
    order: 5,
    title: 'Prompt',
    shortTitle: 'Prompt',
    description: 'Generate, edit, and copy the coding prompt with token estimate, drafts, and cloud export.',
    milestone: 'prompt_generation',
  },
  {
    id: 'verify_results',
    order: 6,
    title: 'Verify results',
    shortTitle: 'Verify results',
    description: 'Record implementation verification results against acceptance criteria.',
    milestone: 'implementation_verification',
  },
] as const;

export const STEP_ORDER: readonly StepId[] = STEP_DEFINITIONS.map((s) => s.id);

export interface ProjectSetupData {
  name: string;
  slug: string;
  description: string;
  goals: string;
  localWorkspacePath: string;
  owner: string;
  targetEnvironment: 'web' | 'api' | 'fullstack' | 'mobile' | 'desktop' | 'cli' | 'library';
  visibility: 'private' | 'internal' | 'public';
  blockers: string[];
}

export interface DatabaseConfig {
  id: string;
  engine: string;
  role: 'primary' | 'cache' | 'search' | 'analytics' | 'queue' | 'vector' | 'other';
  ormOrDriver: string;
  notes: string;
}

export interface StackArchitectureData {
  mode: 'preset' | 'manual';
  presetId: string;
  frontend: string;
  frontendLanguage: string;
  styling: string;
  stateManagement: string;
  backend: string;
  backendLanguage: string;
  apiStyle: string;
  architecturePattern: string;
  databases: DatabaseConfig[];
  noDatabaseRequired: boolean;
  authentication: string;
  testingStrategy: string;
  deploymentTarget: string;
  architectureNotes: string;
  blockers: string[];
}

export interface FolderTreeItem {
  path: string;
  kind: 'dir' | 'file';
  description?: string;
  content?: string;
  custom?: boolean;
}

export interface ScaffoldLog {
  scaffoldedAt: string;
  targetPath: string;
  createdPaths: string[];
  skippedPaths: string[];
  errors: string[];
}

export interface WorkspaceGitData {
  customPaths: FolderTreeItem[];
  excludedPaths: string[];
  gitRemoteUrl: string;
  defaultBranch: string;
  featureBranchPrefix: string;
  commitConvention: 'conventional' | 'simple' | 'ticket-prefix';
  gitignorePreset: string;
  gitInitialized: boolean;
  gitCommandsCopiedAt?: string;
  scaffoldStatus: 'not_scaffolded' | 'scaffolded' | 'error';
  lastScaffold?: ScaffoldLog;
  blockers: string[];
}

export type WorkItemKind = 'story' | 'feature' | 'bugfix';
export type WorkItemPriority = 'low' | 'medium' | 'high' | 'critical';

export interface AcceptanceCriterion {
  id: string;
  text: string;
  verified: boolean;
}

export interface WorkItem {
  id: string;
  kind: WorkItemKind;
  title: string;
  priority: WorkItemPriority;
  summary: string;
  impactedAreas: string;
  technicalConstraints: string;
  nonGoals: string;
  acceptanceCriteria: AcceptanceCriterion[];
  createdAt: string;
  updatedAt: string;
}

export interface StoryFeatureData {
  items: WorkItem[];
  activeItemId: string;
  blockers: string[];
}

export type PromptStyle = 'detailed' | 'plan_first' | 'tdd' | 'bug_triage';

export interface PromptDraft {
  id: string;
  title: string;
  content: string;
  style: PromptStyle;
  tokenEstimate: number;
  savedAt: string;
  notes?: string;
}

export type CloudProvider = 'google_drive' | 'onedrive' | 'local';

export interface CloudExportRecord {
  id: string;
  provider: CloudProvider;
  fileName: string;
  format: 'json' | 'markdown';
  status: 'exported' | 'downloaded_fallback' | 'failed';
  exportedAt: string;
  externalUrl?: string;
  message?: string;
}

export interface TokenOptimizationSuggestion {
  id: string;
  category:
    | 'whitespace'
    | 'filler'
    | 'structure'
    | 'folder_tree'
    | 'git_section'
    | 'redundancy'
    | 'verification';
  title: string;
  reason: string;
  impact: 'high' | 'medium' | 'low';
  risk: 'safe' | 'review';
  estimatedSavings: number;
  recommended: boolean;
}

export interface TokenOptimizationReport {
  originalTokens: number;
  optimizedTokens: number;
  potentialSavings: number;
  potentialSavingsPct: number;
  efficiencyGrade: 'A' | 'B' | 'C' | 'D';
  suggestions: TokenOptimizationSuggestion[];
}

export interface DataSafetyFinding {
  id: string;
  kind:
    | 'private_key'
    | 'db_credentials'
    | 'api_key'
    | 'jwt_token'
    | 'bearer_token'
    | 'env_secret'
    | 'local_path'
    | 'email';
  severity: 'high' | 'medium' | 'low';
  label: string;
  maskedSnippet: string;
  line: number;
  replacement: string;
}

export interface DataSafetyReport {
  status: 'safe' | 'warning' | 'critical';
  highCount: number;
  mediumCount: number;
  lowCount: number;
  findings: DataSafetyFinding[];
}

export interface AppliedOptimizationRecord {
  beforeTokens: number;
  afterTokens: number;
  savedTokens: number;
  savedPct: number;
  appliedSuggestions: string[];
  optimizedAt: string;
  previousPrompt?: string;
}

export interface PromptData {
  style: PromptStyle;
  includeFolderStructure: boolean;
  includeGitInstructions: boolean;
  includeVerificationChecklist: boolean;
  customInstructions: string;
  generatedPrompt: string;
  editedPrompt: string;
  isManuallyEdited: boolean;
  tokenEstimate: number;
  characterCount: number;
  wordCount: number;
  sourceFingerprint: string;
  generatedAt?: string;
  lastCopiedAt?: string;
  lastOptimization?: AppliedOptimizationRecord;
  drafts: PromptDraft[];
  exports: CloudExportRecord[];
  blockers: string[];
}

export type VerificationOutcome = 'passed' | 'passed_with_notes' | 'failed' | 'blocked';

export interface VerificationRecord {
  id: string;
  outcome: VerificationOutcome;
  summary: string;
  testsRun: string;
  evidenceNotes: string;
  commitOrPrRef: string;
  verifiedBy: string;
  criteriaPassedCount: number;
  criteriaTotalCount: number;
  recordedAt: string;
}

export interface VerificationData {
  draftOutcome: VerificationOutcome;
  draftSummary: string;
  draftTestsRun: string;
  draftEvidenceNotes: string;
  draftCommitOrPrRef: string;
  draftVerifiedBy: string;
  records: VerificationRecord[];
  latestRecord?: VerificationRecord;
  blockers: string[];
}

export interface WorkflowState {
  currentStepId: StepId;
  activeTab: WorkspaceTab;
  projectSetup: ProjectSetupData;
  stackArchitecture: StackArchitectureData;
  workspaceGit: WorkspaceGitData;
  storyFeature: StoryFeatureData;
  prompt: PromptData;
  verification: VerificationData;
}

export type UserPlan = 'free' | 'team' | 'enterprise';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  plan: UserPlan;
  createdAt: string;
}

export interface ProjectShareEntry {
  email: string;
  role: 'viewer' | 'editor';
  sharedAt: string;
}

export interface ProjectWorkspace {
  id: string;
  ownerUserId?: string;
  ownerEmail?: string;
  sharedWith?: ProjectShareEntry[];
  accessRole?: 'owner' | 'editor' | 'viewer';
  createdAt: string;
  updatedAt: string;
  workflow: WorkflowState;
}

export interface StepArtifact {
  label: string;
  kind: 'file' | 'command' | 'prompt' | 'draft' | 'export' | 'verification';
  preview?: string;
  meta?: string;
}

export interface StepEvaluation {
  stepId: StepId;
  title: string;
  shortTitle: string;
  order: number;
  status: StepStatus;
  milestone?: 'prompt_generation' | 'implementation_verification';
  summary: string;
  decisions: string[];
  missingInfo: string[];
  blockers: string[];
  artifacts: StepArtifact[];
  metrics: { label: string; value: string }[];
}

export interface WorkflowEvaluation {
  steps: Record<StepId, StepEvaluation>;
  orderedSteps: StepEvaluation[];
  completedCount: number;
  totalSteps: number;
  progressPercent: number;
  hasBlockers: boolean;
  promptIsStale: boolean;
  currentFingerprint: string;
  milestones: {
    promptGeneration: {
      status: StepStatus;
      completed: boolean;
      generatedAt?: string;
      stale: boolean;
      tokenEstimate: number;
    };
    implementationVerification: {
      status: StepStatus;
      completed: boolean;
      outcome?: VerificationOutcome;
      recordedAt?: string;
      recordCount: number;
    };
  };
}

export interface TokenEstimateResult {
  tokens: number;
  characters: number;
  words: number;
  lines: number;
  budget32kPct: number;
  budget128kPct: number;
  budget200kPct: number;
}

export type StackCatalogCategory =
  | 'frontendFrameworks'
  | 'frontendLanguages'
  | 'stylingOptions'
  | 'stateManagementOptions'
  | 'backendFrameworks'
  | 'backendLanguages'
  | 'apiStyles'
  | 'architecturePatterns'
  | 'databaseEngines'
  | 'ormOrDrivers'
  | 'authenticationOptions'
  | 'testingStrategies'
  | 'deploymentTargets';

export type StackCatalog = Record<StackCatalogCategory, string[]>;

export interface StackCatalogCategoryMeta {
  key: StackCatalogCategory;
  label: string;
  group: 'Frontend' | 'Backend & API' | 'Architecture & Data' | 'Quality & Ops';
  placeholder: string;
}

export interface StackCatalogResponse {
  catalog: StackCatalog;
  customItems: StackCatalog;
  updatedAt: string;
}

export interface GitCommandBundle {
  branchName: string;
  initCommands: string;
  remoteCommands: string;
  firstCommitCommands: string;
  featureBranchCommands: string;
  fullScript: string;
}

// =============================================================================
// Standalone Prompt Optimizer & Advanced Token Analysis
// =============================================================================

export type OptimizationStrategy = 'conservative' | 'balanced' | 'aggressive';

export type TargetAiModelId =
  | 'gpt-4o'
  | 'gpt-4.1'
  | 'claude-3.7-sonnet'
  | 'claude-3.5-haiku'
  | 'gemini-2.5-pro'
  | 'gemini-2.5-flash'
  | 'deepseek-v3'
  | 'generic-llm';

export interface TargetAiModelProfile {
  id: TargetAiModelId;
  label: string;
  provider: string;
  tokenizerName: string;
  /** Calibrated average chars per token for heuristic estimation */
  charsPerToken: number;
  /** Input token price in USD per 1,000,000 tokens (null if unknown/local) */
  inputPricePer1M: number | null;
  contextWindow: number;
  /** False for heuristic estimation so UI always labels values clearly as estimated */
  isExactTokenizer: boolean;
}

export type PromptIssueCategory =
  | 'redundancy'
  | 'ambiguity'
  | 'conflicting_instructions'
  | 'missing_requirements'
  | 'unnecessary_context'
  | 'sensitive_data'
  | 'token_reduction';

export interface PromptSectionTokenBreakdown {
  id: string;
  title: string;
  tokens: number;
  characters: number;
  lines: number;
  percentage: number;
  startLine: number;
  endLine: number;
}

export interface StandaloneOptimizationSuggestion {
  id: string;
  category: PromptIssueCategory;
  title: string;
  reason: string;
  impact: 'high' | 'medium' | 'low';
  risk: 'safe' | 'review';
  estimatedSavings: number;
  /** Strategies that automatically enable this suggestion by default */
  strategies: OptimizationStrategy[];
  /** True when the suggestion provides a deterministic automated rewrite */
  autoTransformable: boolean;
  /** Optional line numbers or snippet hints for diagnostic-only items */
  evidence?: string;
}

export interface StandalonePromptAnalysisReport {
  model: TargetAiModelProfile;
  strategy: OptimizationStrategy;
  isEstimated: boolean;
  originalTokens: number;
  optimizedTokens: number;
  tokensSaved: number;
  reductionPct: number;
  estimatedCostOriginalUsd: number | null;
  estimatedCostOptimizedUsd: number | null;
  estimatedCostSavingsUsd: number | null;
  /** Savings projected over 1,000 prompt runs for practical visibility */
  estimatedCostSavingsPer1kRunsUsd: number | null;
  efficiencyGrade: 'A' | 'B' | 'C' | 'D';
  sections: PromptSectionTokenBreakdown[];
  suggestions: StandaloneOptimizationSuggestion[];
  safetyReport: DataSafetyReport;
}

export interface PromptDiffLine {
  kind: 'unchanged' | 'removed' | 'added';
  text: string;
}

export interface PromptOptimizationVersion {
  versionNumber: number;
  optimizedPrompt: string;
  strategy: OptimizationStrategy;
  targetModel: TargetAiModelId;
  originalTokens: number;
  optimizedTokens: number;
  tokensSaved: number;
  reductionPct: number;
  estimatedCostSavingsUsd: number | null;
  acceptedSuggestionIds: string[];
  rejectedSuggestionIds: string[];
  notes?: string;
  createdAt: string;
}

export interface StandalonePromptSession {
  id: string;
  ownerUserId?: string;
  title: string;
  sourceType: 'paste' | 'file' | 'project_prompt';
  sourceLabel?: string;
  projectId?: string;
  projectName?: string;
  /** Immutable original prompt preserved across all optimization versions */
  originalPrompt: string;
  targetModel: TargetAiModelId;
  strategy: OptimizationStrategy;
  versions: PromptOptimizationVersion[];
  createdAt: string;
  updatedAt: string;
}

// =============================================================================
// Existing Project Discovery & Reverse Engineering
// =============================================================================

export type DiscoveryClassification = 'discovered' | 'inferred' | 'needs_review' | 'not_available';

export interface DiscoveredField<T = string> {
  key: string;
  label: string;
  value: T;
  classification: DiscoveryClassification;
  sources: string[];
  notes?: string;
}

export interface DiscoveredModule {
  id: string;
  name: string;
  path: string;
  layer: 'frontend' | 'backend' | 'shared' | 'database' | 'infra' | 'tests' | 'other';
  summary: string;
  keyFiles: string[];
  classification: DiscoveryClassification;
}

export interface DiscoveredApiEndpoint {
  method: string;
  path: string;
  sourceFile: string;
  line?: number;
  authProtected: boolean;
  classification: DiscoveryClassification;
}

export interface DiscoveredDatabaseEntity {
  name: string;
  collectionOrTable: string;
  engine: string;
  fields: string[];
  sourceFile: string;
  classification: DiscoveryClassification;
}

export interface DiscoveredBusinessRule {
  id: string;
  title: string;
  description: string;
  sourceFile: string;
  classification: DiscoveryClassification;
}

export interface DiscoveredStoryCandidate {
  id: string;
  epic: string;
  feature: string;
  title: string;
  kind: WorkItemKind;
  priority: WorkItemPriority;
  inferredUserStory: string;
  implementedBehavior: string;
  acceptanceCriteria: string[];
  sources: string[];
  classification: DiscoveryClassification;
  missingOrAmbiguous: string[];
  approved: boolean;
}

export interface ReverseEngineeringSnapshotFile {
  relativePath: string;
  content: string;
}

export interface ReverseEngineeringResult {
  analyzedAt: string;
  sourceType: 'local' | 'git' | 'snapshot';
  sourceLocation: string;
  hasExistingGliderMetadata: boolean;
  filesScannedCount: number;
  directoriesScannedCount: number;
  readOnlyVerified: true;
  summaryCounts: {
    discovered: number;
    inferred: number;
    needsReview: number;
    notAvailable: number;
  };
  fields: {
    projectName: DiscoveredField<string>;
    description: DiscoveredField<string>;
    targetEnvironment: DiscoveredField<ProjectSetupData['targetEnvironment']>;
    frontend: DiscoveredField<string>;
    frontendLanguage: DiscoveredField<string>;
    styling: DiscoveredField<string>;
    stateManagement: DiscoveredField<string>;
    backend: DiscoveredField<string>;
    backendLanguage: DiscoveredField<string>;
    apiStyle: DiscoveredField<string>;
    architecturePattern: DiscoveredField<string>;
    databases: DiscoveredField<string[]>;
    authentication: DiscoveredField<string>;
    testingStrategy: DiscoveredField<string>;
    deploymentTarget: DiscoveredField<string>;
    gitRemoteUrl: DiscoveredField<string>;
    defaultBranch: DiscoveredField<string>;
  };
  dependencies: { name: string; version: string; scope: 'runtime' | 'dev'; sourceFile: string }[];
  folderStructure: FolderTreeItem[];
  modules: DiscoveredModule[];
  apiEndpoints: DiscoveredApiEndpoint[];
  databaseEntities: DiscoveredDatabaseEntity[];
  authMechanisms: { mechanism: string; sources: string[]; classification: DiscoveryClassification }[];
  businessRules: DiscoveredBusinessRule[];
  stories: DiscoveredStoryCandidate[];
  technicalDebt: string[];
  unresolvedQuestions: string[];
  /** Pre-populated Glider WorkflowState ready for user review, editing, and approval (prompts intentionally empty) */
  populatedWorkflow: WorkflowState;
  /** Optional metadata when AI-assisted enrichment ran on top of read-only static discovery */
  aiEnrichment?: {
    used: boolean;
    provider?: ReverseEngineeringAiProvider;
    model?: string;
    shieldRedactionsApplied?: number;
    note?: string;
  };
}

// =============================================================================
// Reverse Engineering AI Engine Configuration (Optional BYOK / Any Engine)
// =============================================================================

export type ReverseEngineeringAiProvider =
  | 'none'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openrouter'
  | 'ollama'
  | 'custom_openai';

export interface ReverseEngineeringAiProviderMeta {
  id: ReverseEngineeringAiProvider;
  label: string;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresApiKey: boolean;
  description: string;
}

export interface ReverseEngineeringAiSettings {
  enabled: boolean;
  provider: ReverseEngineeringAiProvider;
  model: string;
  baseUrl: string;
  /** True when a secret key is stored encrypted server-side (plaintext key is never returned to client) */
  hasApiKey: boolean;
  apiKeyMasked: string;
  enforceDataSafetyShield: boolean;
  maxFilesContext: number;
  updatedAt?: string;
}

export interface ReverseEngineeringAiSettingsInput {
  enabled: boolean;
  provider: ReverseEngineeringAiProvider;
  model: string;
  baseUrl: string;
  /** Leave undefined to keep existing stored key; pass non-empty string to update; set clearApiKey: true to remove */
  apiKey?: string;
  clearApiKey?: boolean;
  enforceDataSafetyShield?: boolean;
  maxFilesContext?: number;
}
