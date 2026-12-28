import type { StepId, UserPlan } from '@glider/shared';

export type EditionId = 'basic' | 'advanced' | 'transform';

export type FeatureKey =
  | 'project_workspace'
  | 'templates_and_blueprints'
  | 'static_reverse_engineering'
  | 'external_ai_export'
  | 'prompt_optimizer_basic'
  | 'basic_verification'
  | 'brainstorm_studio'
  | 'ai_reverse_engineering'
  | 'dynamic_prompt_generation'
  | 'intelligent_optimization'
  | 'project_knowledge'
  | 'advanced_verification'
  | 'team_management'
  | 'usage_analytics'
  | 'ai_engine_local_cloud'
  | 'project_transformation'
  | 'migration_roadmap'
  | 'functional_equivalence';

export interface EditionDescriptor {
  id: EditionId;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  planMatch: UserPlan;
  entitlements: readonly FeatureKey[];
}

const BASIC_FEATURES: readonly FeatureKey[] = [
  'project_workspace',
  'templates_and_blueprints',
  'static_reverse_engineering',
  'external_ai_export',
  'prompt_optimizer_basic',
  'basic_verification',
];

const ADVANCED_FEATURES: readonly FeatureKey[] = [
  ...BASIC_FEATURES,
  'brainstorm_studio',
  'ai_reverse_engineering',
  'dynamic_prompt_generation',
  'intelligent_optimization',
  'project_knowledge',
  'advanced_verification',
  'team_management',
  'usage_analytics',
  'ai_engine_local_cloud',
];

const TRANSFORM_FEATURES: readonly FeatureKey[] = [
  ...ADVANCED_FEATURES,
  'project_transformation',
  'migration_roadmap',
  'functional_equivalence',
];

export const EDITIONS: Record<EditionId, EditionDescriptor> = {
  basic: {
    id: 'basic',
    label: 'Basic Edition',
    shortLabel: 'Basic',
    description:
      'Free prompt engineering, project templates, manual configuration, static analysis, external AI prompt export, and basic verification.',
    badgeClass:
      'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
    planMatch: 'free',
    entitlements: BASIC_FEATURES,
  },
  advanced: {
    id: 'advanced',
    label: 'Advanced Edition',
    shortLabel: 'Advanced',
    description:
      'Includes Basic plus AI-assisted reverse engineering, Brainstorm Studio, intelligent optimization, project knowledge, team sharing, and analytics.',
    badgeClass:
      'border-cyan-600/40 bg-cyan-50 text-cyan-900 dark:border-cyan-400/50 dark:bg-cyan-950/60 dark:text-cyan-200',
    planMatch: 'team',
    entitlements: ADVANCED_FEATURES,
  },
  transform: {
    id: 'transform',
    label: 'Transform Edition',
    shortLabel: 'Transform',
    description:
      'Includes Advanced plus technology migration, modernization, architecture transformation, compatibility assessment, migration roadmap, and equivalence verification.',
    badgeClass:
      'border-violet-600/40 bg-violet-50 text-violet-900 dark:border-violet-400/50 dark:bg-violet-950/60 dark:text-violet-200',
    planMatch: 'enterprise',
    entitlements: TRANSFORM_FEATURES,
  },
};

export function resolveEditionFromPlan(plan?: UserPlan): EditionDescriptor {
  if (plan === 'enterprise') return EDITIONS.transform;
  if (plan === 'team') return EDITIONS.advanced;
  return EDITIONS.basic;
}

export function hasEntitlement(plan: UserPlan | undefined, feature: FeatureKey): boolean {
  const edition = resolveEditionFromPlan(plan);
  return edition.entitlements.includes(feature);
}

export function getRequiredEditionForFeature(feature: FeatureKey): EditionDescriptor {
  if (BASIC_FEATURES.includes(feature)) return EDITIONS.basic;
  if (ADVANCED_FEATURES.includes(feature)) return EDITIONS.advanced;
  return EDITIONS.transform;
}

export type AppRouteId =
  | 'dashboard'
  | 'new_project'
  | 'open_project'
  | 'recent_projects'
  | 'reverse_engineering'
  | 'project_transformation'
  | 'brainstorm_studio'
  | 'workspace_project_setup'
  | 'workspace_tech_stack'
  | 'workspace_architecture'
  | 'workspace_git'
  | 'workspace_stories'
  | 'workspace_prompt'
  | 'prompt_optimizer'
  | 'workspace_verification'
  | 'templates'
  | 'blueprints'
  | 'prompt_library'
  | 'project_knowledge'
  | 'documentation'
  | 'settings'
  | 'settings_ai_engine'
  | 'usage_analytics'
  | 'subscription'
  | 'team_management'
  | 'help';

export type NavSectionId = 'workspace' | 'engineering' | 'resources' | 'administration';

export interface NavItemConfig {
  id: AppRouteId;
  section: NavSectionId;
  label: string;
  shortDescription: string;
  iconName:
    | 'LayoutDashboard'
    | 'FolderPlus'
    | 'FolderOpen'
    | 'Clock'
    | 'ScanSearch'
    | 'ArrowLeftRight'
    | 'Lightbulb'
    | 'Settings2'
    | 'Cpu'
    | 'Layers'
    | 'FolderGit2'
    | 'ListChecks'
    | 'Sparkles'
    | 'Wand2'
    | 'ShieldCheck'
    | 'FileCode2'
    | 'Compass'
    | 'BookMarked'
    | 'Database'
    | 'BookOpen'
    | 'Settings'
    | 'Bot'
    | 'BarChart3'
    | 'CreditCard'
    | 'Users'
    | 'HelpCircle';
  feature?: FeatureKey;
  requiresProject?: boolean;
  workflowStepId?: StepId;
}

export const NAV_SECTIONS: readonly { id: NavSectionId; label: string }[] = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'resources', label: 'Resources' },
  { id: 'administration', label: 'Administration' },
] as const;

export const NAVIGATION_ITEMS: readonly NavItemConfig[] = [
  // Workspace
  {
    id: 'dashboard',
    section: 'workspace',
    label: 'Dashboard',
    shortDescription: 'Workspace overview, primary actions, and recent activity',
    iconName: 'LayoutDashboard',
  },
  {
    id: 'new_project',
    section: 'workspace',
    label: 'New Project',
    shortDescription: 'Create a new structured project workspace',
    iconName: 'FolderPlus',
  },
  {
    id: 'open_project',
    section: 'workspace',
    label: 'Open Project',
    shortDescription: 'Open a registered or local workspace project',
    iconName: 'FolderOpen',
  },
  {
    id: 'recent_projects',
    section: 'workspace',
    label: 'Recent Projects',
    shortDescription: 'Browse recently updated projects',
    iconName: 'Clock',
  },
  {
    id: 'reverse_engineering',
    section: 'workspace',
    label: 'Reverse Engineering',
    shortDescription: 'Read-only codebase discovery into structured project blueprints',
    iconName: 'ScanSearch',
    feature: 'static_reverse_engineering',
  },
  {
    id: 'project_transformation',
    section: 'workspace',
    label: 'Project Transformation',
    shortDescription: 'Modernization, technology migration, and architecture transformation',
    iconName: 'ArrowLeftRight',
    feature: 'project_transformation',
  },

  // Engineering
  {
    id: 'brainstorm_studio',
    section: 'engineering',
    label: 'Brainstorm Studio',
    shortDescription: 'Capture ideas, scope trade-offs, and convert to stories',
    iconName: 'Lightbulb',
    feature: 'brainstorm_studio',
  },
  {
    id: 'workspace_project_setup',
    section: 'engineering',
    label: 'Project Setup',
    shortDescription: 'Project identity, goals, target environment, and local path',
    iconName: 'Settings2',
    requiresProject: true,
    workflowStepId: 'project_setup',
  },
  {
    id: 'workspace_tech_stack',
    section: 'engineering',
    label: 'Technology Stack',
    shortDescription: 'Frontend, backend, languages, and stack presets',
    iconName: 'Cpu',
    requiresProject: true,
    workflowStepId: 'stack_architecture',
  },
  {
    id: 'workspace_architecture',
    section: 'engineering',
    label: 'Architecture',
    shortDescription: 'Architecture pattern, API style, databases, auth, and deployment',
    iconName: 'Layers',
    requiresProject: true,
    workflowStepId: 'stack_architecture',
  },
  {
    id: 'workspace_git',
    section: 'engineering',
    label: 'Workspace and Git',
    shortDescription: 'Folder blueprint, local scaffolding, and Git repository setup',
    iconName: 'FolderGit2',
    requiresProject: true,
    workflowStepId: 'workspace_git',
  },
  {
    id: 'workspace_stories',
    section: 'engineering',
    label: 'Features and Stories',
    shortDescription: 'Work items, constraints, and acceptance criteria',
    iconName: 'ListChecks',
    requiresProject: true,
    workflowStepId: 'story_feature',
  },
  {
    id: 'workspace_prompt',
    section: 'engineering',
    label: 'Prompt Builder',
    shortDescription: 'Synthesize, refine, scan, and export coding prompts',
    iconName: 'Sparkles',
    requiresProject: true,
    workflowStepId: 'prompt',
  },
  {
    id: 'prompt_optimizer',
    section: 'engineering',
    label: 'Prompt Optimizer',
    shortDescription: 'Side-by-side token & cost optimization for any prompt',
    iconName: 'Wand2',
    feature: 'prompt_optimizer_basic',
  },
  {
    id: 'workspace_verification',
    section: 'engineering',
    label: 'Verification',
    shortDescription: 'Verify acceptance criteria and record implementation outcomes',
    iconName: 'ShieldCheck',
    requiresProject: true,
    workflowStepId: 'verify_results',
  },

  // Resources
  {
    id: 'templates',
    section: 'resources',
    label: 'Templates',
    shortDescription: 'Reusable workflow templates and JSON/Markdown imports',
    iconName: 'FileCode2',
    feature: 'templates_and_blueprints',
  },
  {
    id: 'blueprints',
    section: 'resources',
    label: 'Blueprints',
    shortDescription: 'Curated full-stack and service architecture presets',
    iconName: 'Compass',
    feature: 'templates_and_blueprints',
  },
  {
    id: 'prompt_library',
    section: 'resources',
    label: 'Prompt Library',
    shortDescription: 'Saved prompts and drafts across all registered projects',
    iconName: 'BookMarked',
  },
  {
    id: 'project_knowledge',
    section: 'resources',
    label: 'Project Knowledge',
    shortDescription: 'Architecture decisions, constraints, and discovered project context',
    iconName: 'Database',
    feature: 'project_knowledge',
  },
  {
    id: 'documentation',
    section: 'resources',
    label: 'Documentation',
    shortDescription: 'Workflow guide, security practices, and keyboard shortcuts',
    iconName: 'BookOpen',
  },

  // Administration
  {
    id: 'settings',
    section: 'administration',
    label: 'Settings',
    shortDescription: 'Workspace preferences, appearance, stack catalogs, and sync',
    iconName: 'Settings',
  },
  {
    id: 'settings_ai_engine',
    section: 'administration',
    label: 'AI Engine Configuration',
    shortDescription: 'Configure Static, External AI, Local AI, or Cloud AI execution',
    iconName: 'Bot',
  },
  {
    id: 'usage_analytics',
    section: 'administration',
    label: 'Usage and Analytics',
    shortDescription: 'Project completion, token estimates, and verification metrics',
    iconName: 'BarChart3',
    feature: 'usage_analytics',
  },
  {
    id: 'subscription',
    section: 'administration',
    label: 'Subscription',
    shortDescription: 'Edition entitlements and Nexa Application Manager plan status',
    iconName: 'CreditCard',
  },
  {
    id: 'team_management',
    section: 'administration',
    label: 'Team Management',
    shortDescription: 'Project sharing and collaborator roles',
    iconName: 'Users',
    feature: 'team_management',
  },
  {
    id: 'help',
    section: 'administration',
    label: 'Help',
    shortDescription: 'Interactive help guide and support feedback',
    iconName: 'HelpCircle',
  },
];
