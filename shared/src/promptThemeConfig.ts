/**
 * GPS-UI-001: Centralized Semantic Prompt Highlighting Registry & Theme Configuration
 * Single source of truth for categories, aliases, Glider Midnight & preset themes,
 * user editor preferences, and WCAG 2.1 AA/AAA contrast validation.
 */

export type SemanticGroupId =
  | 'general'
  | 'requirements'
  | 'technical'
  | 'database'
  | 'workspace'
  | 'development'
  | 'priority';

export type PromptThemeId =
  | 'glider_midnight'
  | 'glider_light'
  | 'developer_dark'
  | 'deep_ocean'
  | 'high_contrast_dark'
  | 'high_contrast_light'
  | 'custom';

export type NavigatorTabId = 'outline' | 'legend' | 'insights';

export interface SemanticGroupMeta {
  id: SemanticGroupId;
  label: string;
  order: number;
}

export const SEMANTIC_GROUPS: readonly SemanticGroupMeta[] = [
  { id: 'general', label: 'General Prompt Structure', order: 1 },
  { id: 'requirements', label: 'Requirements', order: 2 },
  { id: 'technical', label: 'Technical and Architecture', order: 3 },
  { id: 'database', label: 'Database and Configuration', order: 4 },
  { id: 'workspace', label: 'Workspace and Naming', order: 5 },
  { id: 'development', label: 'Development and Deployment', order: 6 },
  { id: 'priority', label: 'Priority and Status', order: 7 },
] as const;

export interface SemanticCategory {
  id: string;
  label: string;
  compactLabel?: string;
  group: SemanticGroupId;
  description: string;
  example: string;
  icon: string;
  darkColor: string;
  lightColor: string;
  aliases: string[];
  enabled: boolean;
  showInCompactLegend: boolean;
  displayOrder: number;
}

export const SEMANTIC_CATEGORIES: readonly SemanticCategory[] = [
  // 1. General Prompt Structure
  {
    id: 'prompt_title',
    label: 'Prompt Title',
    compactLabel: 'Headings',
    group: 'general',
    description: 'Primary document title and top-level prompt headings',
    example: '# Implement Customer Billing API',
    icon: 'Heading',
    darkColor: '#C084FC',
    lightColor: '#7E22CE',
    aliases: ['Prompt Title', 'Title', 'Objective', 'Goal', 'Overview'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 1,
  },
  {
    id: 'project_context',
    label: 'Project Context',
    group: 'general',
    description: 'Project identity, domain background, and workspace context',
    example: '## 1. Project Context',
    icon: 'FolderOpen',
    darkColor: '#38BDF8',
    lightColor: '#0369A1',
    aliases: ['Project Context', 'Context', 'Background', 'Project Overview', 'Project Setup'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 2,
  },
  {
    id: 'description',
    label: 'Description',
    group: 'general',
    description: 'General explanatory narrative and summary text',
    example: '## Description',
    icon: 'FileText',
    darkColor: '#E2E8F0',
    lightColor: '#1E293B',
    aliases: ['Description', 'Summary', 'Details', 'Problem Statement'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 3,
  },
  {
    id: 'instructions',
    label: 'Instructions',
    compactLabel: 'Instructions',
    group: 'general',
    description: 'Step-by-step directives and execution guidelines',
    example: '## Implementation Instructions',
    icon: 'ListChecks',
    darkColor: '#67E8F9',
    lightColor: '#0E7490',
    aliases: ['Instructions', 'Execution Instructions', 'Steps', 'Guidelines', 'Task', 'Tasks'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 4,
  },
  {
    id: 'generated_content',
    label: 'Generated Content',
    compactLabel: 'Generated',
    group: 'general',
    description: 'Content explicitly tagged by application metadata as synthesized/generated',
    example: '[Generated from workflow metadata]',
    icon: 'Sparkles',
    darkColor: '#4ADE80',
    lightColor: '#15803D',
    aliases: ['Generated Content', 'Synthesized Content'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 5,
  },
  {
    id: 'comments',
    label: 'Comments',
    group: 'general',
    description: 'Inline notes, blockquotes, and developer annotations',
    example: '> Note: Keep backward compatibility with v1 clients',
    icon: 'MessageSquare',
    darkColor: '#94A3B8',
    lightColor: '#475569',
    aliases: ['Comments', 'Notes', 'Annotations'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 6,
  },

  // 2. Requirements
  {
    id: 'business_requirements',
    label: 'Business Requirements',
    group: 'requirements',
    description: 'Business rules, commercial constraints, and domain policies',
    example: '## Business Requirements',
    icon: 'Briefcase',
    darkColor: '#FACC15',
    lightColor: '#A16207',
    aliases: ['Business Requirements', 'Business Rules', 'Domain Rules', 'Stakeholder Requirements'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 7,
  },
  {
    id: 'functional_requirements',
    label: 'Functional Requirements',
    group: 'requirements',
    description: 'Expected system behaviors, capabilities, and workflows',
    example: '## Functional Requirements',
    icon: 'ClipboardList',
    darkColor: '#4ADE80',
    lightColor: '#15803D',
    aliases: ['Functional Requirements', 'Requirements', 'Core Requirements', 'Scope'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 8,
  },
  {
    id: 'nonfunctional_requirements',
    label: 'Nonfunctional Requirements',
    group: 'requirements',
    description: 'Performance, scalability, availability, and accessibility targets',
    example: '## Nonfunctional Requirements',
    icon: 'Gauge',
    darkColor: '#A5B4FC',
    lightColor: '#4338CA',
    aliases: [
      'Nonfunctional Requirements',
      'Non-Functional Requirements',
      'NFR',
      'Performance',
      'Scalability',
      'Accessibility',
    ],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 9,
  },
  {
    id: 'user_stories',
    label: 'User Stories',
    group: 'requirements',
    description: 'User-centric stories and scenario definitions',
    example: '## User Stories',
    icon: 'Users',
    darkColor: '#F0ABFC',
    lightColor: '#A21CAF',
    aliases: ['User Stories', 'Story', 'Active Story', 'Stories'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 10,
  },
  {
    id: 'features',
    label: 'Features',
    group: 'requirements',
    description: 'Product features, modules, and functional capabilities',
    example: '## Features & Capabilities',
    icon: 'Blocks',
    darkColor: '#5EEAD4',
    lightColor: '#0F766E',
    aliases: ['Features', 'Feature', 'Capabilities', 'Modules'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 11,
  },
  {
    id: 'acceptance_criteria',
    label: 'Acceptance Criteria',
    group: 'requirements',
    description: 'Testable verification criteria and definition of done',
    example: '- [ ] AC-01: Returns HTTP 201 with created invoice ID',
    icon: 'CircleCheck',
    darkColor: '#86EFAC',
    lightColor: '#15803D',
    aliases: ['Acceptance Criteria', 'Definition of Done', 'Verification Criteria', 'Success Criteria'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 12,
  },

  // 3. Technical and Architecture
  {
    id: 'technical_specifications',
    label: 'Technical Specifications',
    compactLabel: 'Technical',
    group: 'technical',
    description: 'Technical constraints, contracts, and engineering specifications',
    example: '## Technical Specifications',
    icon: 'Code',
    darkColor: '#60A5FA',
    lightColor: '#1D4ED8',
    aliases: ['Technical Specifications', 'Technical Spec', 'Technical Constraints', 'Tech Specs', 'Implementation Details'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 13,
  },
  {
    id: 'architecture',
    label: 'Architecture',
    compactLabel: 'Architecture',
    group: 'technical',
    description: 'Architecture patterns, boundaries, and solution design',
    example: '## Solution Architecture',
    icon: 'Network',
    darkColor: '#A78BFA',
    lightColor: '#6D28D9',
    aliases: ['Architecture', 'Solution Architecture', 'Architecture Pattern', 'System Design', 'Stack & Architecture'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 14,
  },
  {
    id: 'technology_stack',
    label: 'Technology Stack',
    group: 'technical',
    description: 'Frontend, backend, runtime, and platform technology selections',
    example: '## Technology Stack',
    icon: 'Layers',
    darkColor: '#22D3EE',
    lightColor: '#0E7490',
    aliases: ['Technology Stack', 'Tech Stack', 'Technical Stack', 'Stack'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 15,
  },
  {
    id: 'design_patterns',
    label: 'Design Patterns',
    group: 'technical',
    description: 'Software design principles and architectural patterns (SOLID, DRY, CQRS)',
    example: 'SOLID, DRY, Clean Architecture, Repository Pattern',
    icon: 'Workflow',
    darkColor: '#D8B4FE',
    lightColor: '#7E22CE',
    aliases: ['Design Patterns', 'Patterns', 'Design Principles'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 16,
  },
  {
    id: 'frameworks',
    label: 'Frameworks',
    group: 'technical',
    description: 'Recognized application frameworks and libraries',
    example: 'React 19, Express, Next.js, FastAPI, ASP.NET Core',
    icon: 'Box',
    darkColor: '#93C5FD',
    lightColor: '#1D4ED8',
    aliases: ['Frameworks', 'Libraries', 'Dependencies'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 17,
  },
  {
    id: 'programming_languages',
    label: 'Programming Languages',
    group: 'technical',
    description: 'Programming and query languages referenced in the prompt',
    example: 'TypeScript, Python, C#, Go, Rust, SQL',
    icon: 'Braces',
    darkColor: '#C084FC',
    lightColor: '#7E22CE',
    aliases: ['Programming Languages', 'Languages'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 18,
  },
  {
    id: 'version_numbers',
    label: 'Version Numbers',
    group: 'technical',
    description: 'Semantic versions and runtime version targets',
    example: 'v2.4.0, Node 22.13.4, React 19.0',
    icon: 'Tag',
    darkColor: '#FBBF24',
    lightColor: '#B45309',
    aliases: ['Version Numbers', 'Versions'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 19,
  },

  // 4. Database and Configuration
  {
    id: 'database',
    label: 'Database',
    compactLabel: 'Database',
    group: 'database',
    description: 'Database engines, persistence layers, and data stores',
    example: '## Database Design (PostgreSQL, MongoDB, Redis)',
    icon: 'Database',
    darkColor: '#F472B6',
    lightColor: '#BE185D',
    aliases: ['Database', 'DB', 'Database Design', 'Data Layer', 'Persistence', 'Storage'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 20,
  },
  {
    id: 'database_schema',
    label: 'Database Schema',
    group: 'database',
    description: 'Schema definitions, migrations, indexes, and entity relationships',
    example: '## Database Schema',
    icon: 'Table',
    darkColor: '#F9A8D4',
    lightColor: '#9D174D',
    aliases: ['Database Schema', 'Schema', 'Data Model', 'Entities', 'Migrations'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 21,
  },
  {
    id: 'database_tables',
    label: 'Database Tables',
    group: 'database',
    description: 'Database table and collection identifiers',
    example: 'CREATE TABLE project_workspaces',
    icon: 'TableProperties',
    darkColor: '#FDA4AF',
    lightColor: '#BE123C',
    aliases: ['Database Tables', 'Tables', 'Collections'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 22,
  },
  {
    id: 'database_columns',
    label: 'Database Columns',
    group: 'database',
    description: 'Table columns, primary/foreign keys, and field definitions',
    example: 'owner_user_id, created_at, PRIMARY KEY',
    icon: 'Columns',
    darkColor: '#FBCFE8',
    lightColor: '#831843',
    aliases: ['Database Columns', 'Columns', 'Fields'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 23,
  },
  {
    id: 'configuration',
    label: 'Configuration',
    compactLabel: 'Configuration',
    group: 'database',
    description: 'Application settings, config files, and runtime parameters',
    example: '## Configuration & Settings',
    icon: 'Settings',
    darkColor: '#FB923C',
    lightColor: '#C2410C',
    aliases: ['Configuration', 'Config', 'Settings', 'Preferences'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 24,
  },
  {
    id: 'environment_variables',
    label: 'Environment Variables',
    group: 'database',
    description: 'UPPER_SNAKE_CASE environment keys and .env variables',
    example: 'MONGODB_URI, NODE_ENV, CLIENT_ORIGIN',
    icon: 'Sliders',
    darkColor: '#FDBA74',
    lightColor: '#9A3412',
    aliases: ['Environment Variables', 'Env Vars', 'Environment'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 25,
  },
  {
    id: 'connection_settings',
    label: 'Connection Settings',
    group: 'database',
    description: 'Connection strings, hosts, ports, and endpoint URLs',
    example: 'mongodb://127.0.0.1:27017, https://api.example.com',
    icon: 'Cable',
    darkColor: '#FDBA74',
    lightColor: '#9A3412',
    aliases: ['Connection Settings', 'Connections', 'Endpoints'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 26,
  },

  // 5. Workspace and Naming
  {
    id: 'folder_structure',
    label: 'Folder Structure',
    group: 'workspace',
    description: 'Project workspace directory layout and module tree',
    example: '## Target Workspace Structure',
    icon: 'FolderTree',
    darkColor: '#2DD4BF',
    lightColor: '#0F766E',
    aliases: ['Folder Structure', 'Directory Structure', 'Workspace Structure', 'Target Workspace Structure', 'Project Structure'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 27,
  },
  {
    id: 'directory_paths',
    label: 'Directory Paths',
    compactLabel: 'Paths',
    group: 'workspace',
    description: 'Windows, Linux, and macOS filesystem paths and folder references',
    example: 'src/features/prompt-editor/, C:\\WorkSpace\\App',
    icon: 'Folder',
    darkColor: '#34D399',
    lightColor: '#047857',
    aliases: ['Directory Paths', 'Paths', 'Directories'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 28,
  },
  {
    id: 'file_names',
    label: 'File Names',
    group: 'workspace',
    description: 'Source files, manifests, configs, and scripts with extensions',
    example: 'PromptEditor.tsx, package.json, Dockerfile',
    icon: 'FileCode',
    darkColor: '#6EE7B7',
    lightColor: '#047857',
    aliases: ['File Names', 'Files'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 29,
  },
  {
    id: 'naming_conventions',
    label: 'Naming Conventions',
    compactLabel: 'Naming',
    group: 'workspace',
    description: 'Identifier casing rules (camelCase, PascalCase, kebab-case, snake_case)',
    example: '## Naming Conventions (PascalCase, camelCase)',
    icon: 'CaseSensitive',
    darkColor: '#FBBF24',
    lightColor: '#B45309',
    aliases: ['Naming Conventions', 'Naming', 'Identifier Rules'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 30,
  },
  {
    id: 'class_names',
    label: 'Class Names',
    group: 'workspace',
    description: 'PascalCase class, service, and component identifiers',
    example: 'PromptParserService, ProjectStore, WorkflowViewer',
    icon: 'Box',
    darkColor: '#4EC9B0',
    lightColor: '#0F766E',
    aliases: ['Class Names', 'Classes', 'Components'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 31,
  },
  {
    id: 'interfaces',
    label: 'Interfaces',
    group: 'workspace',
    description: 'TypeScript/C# interfaces and type contracts',
    example: 'IPromptService, PromptTheme, SemanticCategory',
    icon: 'Puzzle',
    darkColor: '#67E8F9',
    lightColor: '#0E7490',
    aliases: ['Interfaces', 'Types', 'Contracts'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 32,
  },
  {
    id: 'methods',
    label: 'Methods',
    group: 'workspace',
    description: 'Function and method call identifiers',
    example: 'parsePromptDocument(), evaluateWorkflow()',
    icon: 'FunctionSquare',
    darkColor: '#DCDCAA',
    lightColor: '#854D0E',
    aliases: ['Methods', 'Functions', 'Operations'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 33,
  },
  {
    id: 'placeholders',
    label: 'Placeholders',
    group: 'workspace',
    description: 'Dynamic template tokens and unresolved variables',
    example: '{{ProjectName}}, <API_ENDPOINT>, [TBD]',
    icon: 'Brackets',
    darkColor: '#FACC15',
    lightColor: '#A16207',
    aliases: ['Placeholders', 'Template Variables', 'Variables'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 34,
  },

  // 6. Development and Deployment
  {
    id: 'api_specifications',
    label: 'API Specifications',
    group: 'development',
    description: 'REST/GraphQL endpoints, HTTP methods, and request/response contracts',
    example: 'POST /api/projects/:id/workflow, GET /api/health',
    icon: 'Globe',
    darkColor: '#818CF8',
    lightColor: '#4338CA',
    aliases: ['API Specifications', 'API', 'API Endpoints', 'REST API', 'Endpoints'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 35,
  },
  {
    id: 'security',
    label: 'Security',
    group: 'development',
    description: 'Authentication, authorization, encryption, sanitization, and Data Safety',
    example: '## Security & Data Integrity',
    icon: 'Shield',
    darkColor: '#FB7185',
    lightColor: '#BE123C',
    aliases: ['Security', 'Data Integrity and Security', 'Authentication', 'Authorization', 'Data Safety'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 36,
  },
  {
    id: 'ui_ux_requirements',
    label: 'UI/UX Requirements',
    group: 'development',
    description: 'Interface design, responsive layouts, themes, and UX guidelines',
    example: '## UI/UX & Responsive Design',
    icon: 'Palette',
    darkColor: '#E879F9',
    lightColor: '#A21CAF',
    aliases: ['UI/UX Requirements', 'UI/UX', 'Design System', 'Responsive Design', 'Theme', 'Appearance'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 37,
  },
  {
    id: 'coding_standards',
    label: 'Coding Standards',
    group: 'development',
    description: 'Style rules, linting, modularity, and code quality standards',
    example: '## Coding Standards',
    icon: 'BookOpen',
    darkColor: '#67E8F9',
    lightColor: '#0E7490',
    aliases: ['Coding Standards', 'Code Quality', 'Best Practices', 'Conventions'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 38,
  },
  {
    id: 'testing',
    label: 'Testing',
    group: 'development',
    description: 'Unit, integration, E2E, and verification testing directives',
    example: '## Verification & Testing Requirements',
    icon: 'FlaskConical',
    darkColor: '#A3E635',
    lightColor: '#3F6212',
    aliases: ['Testing', 'Tests', 'Verification Requirements', 'QA', 'Test Strategy'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 39,
  },
  {
    id: 'deployment',
    label: 'Deployment',
    group: 'development',
    description: 'Build pipelines, containers, CI/CD, and release rollout steps',
    example: '## Deployment & Rollback',
    icon: 'Rocket',
    darkColor: '#FCA17D',
    lightColor: '#C2410C',
    aliases: ['Deployment', 'Release', 'CI/CD', 'Docker', 'Infrastructure'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 40,
  },
  {
    id: 'git_commands',
    label: 'Git Commands',
    group: 'development',
    description: 'Git CLI commands, branching workflows, and commit conventions',
    example: 'git checkout -b feature/semantic-highlight',
    icon: 'GitBranch',
    darkColor: '#A3E635',
    lightColor: '#3F6212',
    aliases: ['Git Commands', 'Git & Branching Conventions', 'Git', 'Version Control'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 41,
  },
  {
    id: 'expected_output',
    label: 'Expected Output',
    group: 'development',
    description: 'Deliverables, response formatting, and output artifacts',
    example: '## Expected Deliverables',
    icon: 'Package',
    darkColor: '#93C5FD',
    lightColor: '#1D4ED8',
    aliases: ['Expected Output', 'Expected Deliverables', 'Deliverables', 'Output Format'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 42,
  },

  // 7. Priority and Status
  {
    id: 'required_must',
    label: 'Required / MUST',
    group: 'priority',
    description: 'Mandatory constraints and non-negotiable requirements',
    example: 'MUST, REQUIRED, MANDATORY, SHALL',
    icon: 'AlertCircle',
    darkColor: '#F87171',
    lightColor: '#B91C1C',
    aliases: ['Required', 'MUST', 'Mandatory'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 43,
  },
  {
    id: 'restricted_never',
    label: 'Restricted / NEVER',
    group: 'priority',
    description: 'Prohibited actions, guardrails, and redactions',
    example: 'MUST NOT, NEVER, DO NOT, FORBIDDEN, [REDACTED_SECRET]',
    icon: 'Ban',
    darkColor: '#FB7185',
    lightColor: '#BE123C',
    aliases: ['Restricted', 'NEVER', 'Prohibited', 'Non-Goals'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 44,
  },
  {
    id: 'recommended_should',
    label: 'Recommended / SHOULD',
    group: 'priority',
    description: 'Strongly advised practices and preferred approaches',
    example: 'SHOULD, RECOMMENDED, PREFER',
    icon: 'Lightbulb',
    darkColor: '#FB923C',
    lightColor: '#C2410C',
    aliases: ['Recommended', 'SHOULD'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 45,
  },
  {
    id: 'optional_may',
    label: 'Optional / MAY',
    group: 'priority',
    description: 'Optional enhancements and discretionary items',
    example: 'MAY, OPTIONAL',
    icon: 'Info',
    darkColor: '#60A5FA',
    lightColor: '#1D4ED8',
    aliases: ['Optional', 'MAY'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 46,
  },
  {
    id: 'important',
    label: 'Important',
    group: 'priority',
    description: 'High-attention callouts and critical context',
    example: 'IMPORTANT, CRITICAL, NOTE',
    icon: 'Star',
    darkColor: '#FACC15',
    lightColor: '#A16207',
    aliases: ['Important', 'Critical'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 47,
  },
  {
    id: 'warning',
    label: 'Warning',
    compactLabel: 'Warnings',
    group: 'priority',
    description: 'Warnings, caveats, and risky edge cases',
    example: 'WARNING, CAUTION, DEPRECATION NOTICE',
    icon: 'TriangleAlert',
    darkColor: '#FBBF24',
    lightColor: '#B45309',
    aliases: ['Warning', 'Caution', 'Risks'],
    enabled: true,
    showInCompactLegend: true,
    displayOrder: 48,
  },
  {
    id: 'error',
    label: 'Error',
    group: 'priority',
    description: 'Error conditions, failure modes, and blockers',
    example: 'ERROR, FAILED, BLOCKED, EXCEPTION',
    icon: 'CircleX',
    darkColor: '#F87171',
    lightColor: '#B91C1C',
    aliases: ['Error', 'Failure', 'Blocked'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 49,
  },
  {
    id: 'completed_verified',
    label: 'Completed / Verified',
    group: 'priority',
    description: 'Completed tasks, passing checks, and verified criteria',
    example: '- [x] Verified, DONE, PASSED, COMPLETE',
    icon: 'CheckCircle',
    darkColor: '#4ADE80',
    lightColor: '#15803D',
    aliases: ['Completed', 'Verified', 'Passed', 'Done'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 50,
  },
  {
    id: 'pending_todo',
    label: 'Pending / TODO',
    group: 'priority',
    description: 'Pending items, open checkboxes, and TODO markers',
    example: '- [ ] TODO, FIXME, PENDING, WIP',
    icon: 'Clock',
    darkColor: '#FBBF24',
    lightColor: '#B45309',
    aliases: ['Pending', 'TODO', 'Open Items'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 51,
  },
  {
    id: 'deprecated',
    label: 'Deprecated',
    group: 'priority',
    description: 'Deprecated APIs, legacy patterns, and superseded specs',
    example: 'DEPRECATED, LEGACY, OBSOLETE',
    icon: 'Archive',
    darkColor: '#94A3B8',
    lightColor: '#475569',
    aliases: ['Deprecated', 'Legacy'],
    enabled: true,
    showInCompactLegend: false,
    displayOrder: 52,
  },
] as const;

export const SEMANTIC_CATEGORY_MAP: ReadonlyMap<string, SemanticCategory> = new Map(
  SEMANTIC_CATEGORIES.map((c) => [c.id, c]),
);

export interface PromptThemeColors {
  editorBackground: string;
  defaultText: string;
  sectionHeading: string;
  instructions: string;
  generatedIndicator: string;
  editorBorder: string;
  activeLineBackground: string;
  selectionBackground: string;
  cursor: string;
  lineNumbers: string;
  placeholderText: string;
  legendBackground: string;
  legendHoverBackground: string;
  activeLegendBorder: string;
}

export interface PromptTheme {
  id: PromptThemeId;
  name: string;
  description: string;
  mode: 'dark' | 'light';
  isHighContrast?: boolean;
  colors: PromptThemeColors;
  categoryColors: Record<string, string>;
}

function buildCategoryColorMap(mode: 'dark' | 'light', overrides: Record<string, string> = {}): Record<string, string> {
  const map: Record<string, string> = {};
  for (const cat of SEMANTIC_CATEGORIES) {
    map[cat.id] = overrides[cat.id] || (mode === 'dark' ? cat.darkColor : cat.lightColor);
  }
  return map;
}

export const DEFAULT_PROMPT_THEMES: Record<PromptThemeId, PromptTheme> = {
  glider_midnight: {
    id: 'glider_midnight',
    name: 'Glider Midnight',
    description: 'Default developer dark theme with slate-900 surface and balanced semantic tokens.',
    mode: 'dark',
    colors: {
      editorBackground: '#0F172A',
      defaultText: '#E2E8F0',
      sectionHeading: '#C084FC',
      instructions: '#67E8F9',
      generatedIndicator: '#4ADE80',
      editorBorder: '#334155',
      activeLineBackground: '#1E293B',
      selectionBackground: '#334155',
      cursor: '#22D3EE',
      lineNumbers: '#94A3B8',
      placeholderText: '#94A3B8',
      legendBackground: '#111827',
      legendHoverBackground: '#1E293B',
      activeLegendBorder: '#22D3EE',
    },
    categoryColors: buildCategoryColorMap('dark'),
  },
  glider_light: {
    id: 'glider_light',
    name: 'Glider Light',
    description: 'Clean high-legibility light IDE surface tuned for WCAG AA/AAA contrast.',
    mode: 'light',
    colors: {
      editorBackground: '#FFFFFF',
      defaultText: '#0F172A',
      sectionHeading: '#7E22CE',
      instructions: '#0E7490',
      generatedIndicator: '#15803D',
      editorBorder: '#CBD5E1',
      activeLineBackground: '#F1F5F9',
      selectionBackground: '#BAE6FD',
      cursor: '#0891B2',
      lineNumbers: '#64748B',
      placeholderText: '#64748B',
      legendBackground: '#F8FAFC',
      legendHoverBackground: '#E2E8F0',
      activeLegendBorder: '#0891B2',
    },
    categoryColors: buildCategoryColorMap('light'),
  },
  developer_dark: {
    id: 'developer_dark',
    name: 'Developer Dark',
    description: 'Classic Visual Studio Code Dark+ inspired neutral charcoal workspace.',
    mode: 'dark',
    colors: {
      editorBackground: '#1E1E1E',
      defaultText: '#D4D4D4',
      sectionHeading: '#C586C0',
      instructions: '#9CDCFE',
      generatedIndicator: '#4EC9B0',
      editorBorder: '#3C3C3C',
      activeLineBackground: '#2A2D2E',
      selectionBackground: '#264F78',
      cursor: '#AEAFAD',
      lineNumbers: '#858585',
      placeholderText: '#858585',
      legendBackground: '#252526',
      legendHoverBackground: '#2A2D2E',
      activeLegendBorder: '#007ACC',
    },
    categoryColors: buildCategoryColorMap('dark', {
      prompt_title: '#C586C0',
      instructions: '#9CDCFE',
      technical_specifications: '#569CD6',
    }),
  },
  deep_ocean: {
    id: 'deep_ocean',
    name: 'Deep Ocean',
    description: 'Ultra-low-glare midnight navy editor with luminous cyan and teal accents.',
    mode: 'dark',
    colors: {
      editorBackground: '#0B1120',
      defaultText: '#E2E8F0',
      sectionHeading: '#D8B4FE',
      instructions: '#22D3EE',
      generatedIndicator: '#34D399',
      editorBorder: '#1E293B',
      activeLineBackground: '#172554',
      selectionBackground: '#1E3A8A',
      cursor: '#38BDF8',
      lineNumbers: '#64748B',
      placeholderText: '#64748B',
      legendBackground: '#090E1A',
      legendHoverBackground: '#172554',
      activeLegendBorder: '#38BDF8',
    },
    categoryColors: buildCategoryColorMap('dark'),
  },
  high_contrast_dark: {
    id: 'high_contrast_dark',
    name: 'High Contrast Dark',
    description: 'WCAG AAA enhanced dark theme with pure black background and bright tokens.',
    mode: 'dark',
    isHighContrast: true,
    colors: {
      editorBackground: '#000000',
      defaultText: '#FFFFFF',
      sectionHeading: '#E9D5FF',
      instructions: '#A5F3FC',
      generatedIndicator: '#86EFAC',
      editorBorder: '#94A3B8',
      activeLineBackground: '#18181B',
      selectionBackground: '#3730A3',
      cursor: '#67E8F9',
      lineNumbers: '#CBD5E1',
      placeholderText: '#CBD5E1',
      legendBackground: '#09090B',
      legendHoverBackground: '#27272A',
      activeLegendBorder: '#67E8F9',
    },
    categoryColors: buildCategoryColorMap('dark', {
      prompt_title: '#E9D5FF',
      project_context: '#7DD3FC',
      description: '#FFFFFF',
      comments: '#CBD5E1',
      deprecated: '#CBD5E1',
      required_must: '#FCA5A5',
      error: '#FCA5A5',
    }),
  },
  high_contrast_light: {
    id: 'high_contrast_light',
    name: 'High Contrast Light',
    description: 'WCAG AAA enhanced light theme with pure white surface and deep saturated ink.',
    mode: 'light',
    isHighContrast: true,
    colors: {
      editorBackground: '#FFFFFF',
      defaultText: '#000000',
      sectionHeading: '#581C87',
      instructions: '#155E75',
      generatedIndicator: '#14532D',
      editorBorder: '#475569',
      activeLineBackground: '#E2E8F0',
      selectionBackground: '#BAE6FD',
      cursor: '#000000',
      lineNumbers: '#334155',
      placeholderText: '#334155',
      legendBackground: '#F8FAFC',
      legendHoverBackground: '#E2E8F0',
      activeLegendBorder: '#0F172A',
    },
    categoryColors: buildCategoryColorMap('light', {
      prompt_title: '#581C87',
      project_context: '#0C4A6E',
      description: '#000000',
      comments: '#334155',
      deprecated: '#334155',
      required_must: '#991B1B',
      error: '#991B1B',
    }),
  },
  custom: {
    id: 'custom',
    name: 'Custom Theme',
    description: 'User-customized semantic palette based on Glider Midnight.',
    mode: 'dark',
    colors: {
      editorBackground: '#0F172A',
      defaultText: '#E2E8F0',
      sectionHeading: '#C084FC',
      instructions: '#67E8F9',
      generatedIndicator: '#4ADE80',
      editorBorder: '#334155',
      activeLineBackground: '#1E293B',
      selectionBackground: '#334155',
      cursor: '#22D3EE',
      lineNumbers: '#94A3B8',
      placeholderText: '#94A3B8',
      legendBackground: '#111827',
      legendHoverBackground: '#1E293B',
      activeLegendBorder: '#22D3EE',
    },
    categoryColors: buildCategoryColorMap('dark'),
  },
};

export interface PromptEditorPreferences {
  themeId: PromptThemeId;
  customColors: Record<string, string>;
  disabledCategories: string[];
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  wordWrap: boolean;
  showLineNumbers: boolean;
  sectionFolding: boolean;
  semanticHighlighting: boolean;
  sectionBorders: boolean;
  generatedIndicators: boolean;
  showCompactLegend: boolean;
  autoHighlightActiveCategory: boolean;
  showOccurrenceCounts: boolean;
  defaultNavigatorTab: NavigatorTabId;
  rememberPanelVisibility: boolean;
  navigatorOpen: boolean;
  navigatorPinned: boolean;
  navigatorWidth: number;
  aaaContrastMode: boolean;
  shortcutToggleLegend: string;
}

export const DEFAULT_PROMPT_EDITOR_PREFERENCES: PromptEditorPreferences = {
  themeId: 'glider_midnight',
  customColors: {},
  disabledCategories: [],
  fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
  fontSize: 15,
  lineHeight: 1.7,
  wordWrap: true,
  showLineNumbers: true,
  sectionFolding: true,
  semanticHighlighting: true,
  sectionBorders: true,
  generatedIndicators: true,
  showCompactLegend: true,
  autoHighlightActiveCategory: true,
  showOccurrenceCounts: true,
  defaultNavigatorTab: 'legend',
  rememberPanelVisibility: true,
  navigatorOpen: false,
  navigatorPinned: false,
  navigatorWidth: 300,
  aaaContrastMode: false,
  shortcutToggleLegend: 'Alt+L',
};

export function normalizePromptEditorPreferences(
  raw?: Partial<PromptEditorPreferences> | null,
): PromptEditorPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PROMPT_EDITOR_PREFERENCES, customColors: {}, disabledCategories: [] };
  }
  const themeId: PromptThemeId =
    raw.themeId && raw.themeId in DEFAULT_PROMPT_THEMES
      ? raw.themeId
      : DEFAULT_PROMPT_EDITOR_PREFERENCES.themeId;

  const customColors: Record<string, string> = {};
  if (raw.customColors && typeof raw.customColors === 'object') {
    for (const [k, v] of Object.entries(raw.customColors)) {
      if (SEMANTIC_CATEGORY_MAP.has(k) && typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim())) {
        customColors[k] = v.trim().toUpperCase();
      }
    }
  }

  const disabledCategories = Array.isArray(raw.disabledCategories)
    ? Array.from(new Set(raw.disabledCategories.filter((id) => typeof id === 'string' && SEMANTIC_CATEGORY_MAP.has(id))))
    : [];

  const fontSize =
    typeof raw.fontSize === 'number' && raw.fontSize >= 11 && raw.fontSize <= 24
      ? Math.round(raw.fontSize)
      : DEFAULT_PROMPT_EDITOR_PREFERENCES.fontSize;

  const lineHeight =
    typeof raw.lineHeight === 'number' && raw.lineHeight >= 1.2 && raw.lineHeight <= 2.4
      ? Number(raw.lineHeight.toFixed(2))
      : DEFAULT_PROMPT_EDITOR_PREFERENCES.lineHeight;

  const navigatorWidth =
    typeof raw.navigatorWidth === 'number' && raw.navigatorWidth >= 260 && raw.navigatorWidth <= 420
      ? Math.round(raw.navigatorWidth)
      : DEFAULT_PROMPT_EDITOR_PREFERENCES.navigatorWidth;

  const defaultNavigatorTab: NavigatorTabId =
    raw.defaultNavigatorTab === 'outline' ||
    raw.defaultNavigatorTab === 'legend' ||
    raw.defaultNavigatorTab === 'insights'
      ? raw.defaultNavigatorTab
      : DEFAULT_PROMPT_EDITOR_PREFERENCES.defaultNavigatorTab;

  return {
    themeId,
    customColors,
    disabledCategories,
    fontFamily:
      typeof raw.fontFamily === 'string' && raw.fontFamily.trim()
        ? raw.fontFamily.trim()
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.fontFamily,
    fontSize,
    lineHeight,
    wordWrap: typeof raw.wordWrap === 'boolean' ? raw.wordWrap : DEFAULT_PROMPT_EDITOR_PREFERENCES.wordWrap,
    showLineNumbers:
      typeof raw.showLineNumbers === 'boolean'
        ? raw.showLineNumbers
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.showLineNumbers,
    sectionFolding:
      typeof raw.sectionFolding === 'boolean'
        ? raw.sectionFolding
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.sectionFolding,
    semanticHighlighting:
      typeof raw.semanticHighlighting === 'boolean'
        ? raw.semanticHighlighting
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.semanticHighlighting,
    sectionBorders:
      typeof raw.sectionBorders === 'boolean'
        ? raw.sectionBorders
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.sectionBorders,
    generatedIndicators:
      typeof raw.generatedIndicators === 'boolean'
        ? raw.generatedIndicators
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.generatedIndicators,
    showCompactLegend:
      typeof raw.showCompactLegend === 'boolean'
        ? raw.showCompactLegend
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.showCompactLegend,
    autoHighlightActiveCategory:
      typeof raw.autoHighlightActiveCategory === 'boolean'
        ? raw.autoHighlightActiveCategory
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.autoHighlightActiveCategory,
    showOccurrenceCounts:
      typeof raw.showOccurrenceCounts === 'boolean'
        ? raw.showOccurrenceCounts
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.showOccurrenceCounts,
    defaultNavigatorTab,
    rememberPanelVisibility:
      typeof raw.rememberPanelVisibility === 'boolean'
        ? raw.rememberPanelVisibility
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.rememberPanelVisibility,
    navigatorOpen:
      typeof raw.navigatorOpen === 'boolean'
        ? raw.navigatorOpen
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.navigatorOpen,
    navigatorPinned:
      typeof raw.navigatorPinned === 'boolean'
        ? raw.navigatorPinned
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.navigatorPinned,
    navigatorWidth,
    aaaContrastMode:
      typeof raw.aaaContrastMode === 'boolean'
        ? raw.aaaContrastMode
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.aaaContrastMode,
    shortcutToggleLegend:
      typeof raw.shortcutToggleLegend === 'string' && raw.shortcutToggleLegend.trim()
        ? raw.shortcutToggleLegend.trim()
        : DEFAULT_PROMPT_EDITOR_PREFERENCES.shortcutToggleLegend,
  };
}

export function resolveEffectivePromptTheme(prefs: PromptEditorPreferences): PromptTheme {
  const effectiveId: PromptThemeId = prefs.aaaContrastMode
    ? DEFAULT_PROMPT_THEMES[prefs.themeId].mode === 'light'
      ? 'high_contrast_light'
      : 'high_contrast_dark'
    : prefs.themeId;

  const base = DEFAULT_PROMPT_THEMES[effectiveId] || DEFAULT_PROMPT_THEMES.glider_midnight;
  return {
    ...base,
    categoryColors: {
      ...base.categoryColors,
      ...prefs.customColors,
    },
  };
}

// --- WCAG 2.1 Contrast Utilities ---

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const fg = parseHex(foregroundHex);
  const bg = parseHex(backgroundHex);
  if (!fg || !bg) return 1;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastCheckResult {
  ratioOnDefault: number;
  ratioOnActiveLine: number;
  ratioOnSelection: number;
  ratioOnLegendHover: number;
  minRatio: number;
  passesAA: boolean;
  passesAAA: boolean;
}

export function validateColorContrastOnTheme(
  foregroundHex: string,
  theme: PromptTheme,
): ContrastCheckResult {
  const ratioOnDefault = getContrastRatio(foregroundHex, theme.colors.editorBackground);
  const ratioOnActiveLine = getContrastRatio(foregroundHex, theme.colors.activeLineBackground);
  const ratioOnSelection = getContrastRatio(foregroundHex, theme.colors.selectionBackground);
  const ratioOnLegendHover = getContrastRatio(foregroundHex, theme.colors.legendHoverBackground);
  const minRatio = Math.min(ratioOnDefault, ratioOnActiveLine, ratioOnSelection, ratioOnLegendHover);
  return {
    ratioOnDefault,
    ratioOnActiveLine,
    ratioOnSelection,
    ratioOnLegendHover,
    minRatio,
    passesAA: ratioOnDefault >= 4.5 && ratioOnActiveLine >= 4.5,
    passesAAA: minRatio >= 7.0,
  };
}
