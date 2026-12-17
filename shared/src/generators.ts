import { slugify } from './defaults.js';
import type {
  FolderTreeItem,
  GitCommandBundle,
  PromptStyle,
  TokenEstimateResult,
  WorkflowState,
  WorkItem,
} from './types.js';

export function getActiveWorkItem(workflow: WorkflowState): WorkItem | undefined {
  const { items, activeItemId } = workflow.storyFeature;
  if (!items.length) return undefined;
  return items.find((i) => i.id === activeItemId) || items[0];
}

export function buildGitignoreContent(workflow: WorkflowState): string {
  const lines = [
    '# Dependencies & build outputs',
    'node_modules/',
    'dist/',
    'build/',
    '.next/',
    'coverage/',
    '',
    '# Environment & secrets',
    '.env',
    '.env.local',
    '.env.*.local',
    '',
    '# Logs & OS files',
    '*.log',
    '.DS_Store',
    'Thumbs.db',
  ];

  const backend = workflow.stackArchitecture.backend.toLowerCase();
  if (backend.includes('python') || backend.includes('fastapi') || backend.includes('django')) {
    lines.push('', '# Python', '__pycache__/', '.venv/', 'venv/', '*.pyc', '.pytest_cache/');
  }
  if (backend.includes('go')) {
    lines.push('', '# Go', 'bin/', '*.exe');
  }
  if (backend.includes('java') || backend.includes('spring')) {
    lines.push('', '# Java', 'target/', '.gradle/');
  }
  if (backend.includes('.net')) {
    lines.push('', '# .NET', 'bin/', 'obj/');
  }
  return lines.join('\n') + '\n';
}

export function buildEnvExampleContent(workflow: WorkflowState): string {
  const lines = [
    `# ${workflow.projectSetup.name || 'Project'} Environment Variables`,
    'PORT=4000',
    'NODE_ENV=development',
  ];
  for (const db of workflow.stackArchitecture.databases) {
    const engine = db.engine.toLowerCase();
    if (engine.includes('mongo')) {
      lines.push(`MONGODB_URI=mongodb://127.0.0.1:27017/${slugify(workflow.projectSetup.name || 'app')}`);
    } else if (engine.includes('postgres') || engine.includes('supabase')) {
      lines.push(`DATABASE_URL=postgresql://postgres:postgres@localhost:5432/${slugify(workflow.projectSetup.name || 'app')}`);
    } else if (engine.includes('mysql')) {
      lines.push(`DATABASE_URL=mysql://root:root@localhost:3306/${slugify(workflow.projectSetup.name || 'app')}`);
    } else if (engine.includes('redis')) {
      lines.push('REDIS_URL=redis://127.0.0.1:6379');
    } else if (engine.includes('sqlite')) {
      lines.push('DATABASE_URL=file:./dev.db');
    } else {
      lines.push(`${db.engine.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_URL=`);
    }
  }
  if (workflow.stackArchitecture.authentication && !workflow.stackArchitecture.authentication.toLowerCase().includes('none')) {
    lines.push('AUTH_SECRET=change-me-in-production');
  }
  return lines.join('\n') + '\n';
}

export function buildReadmeContent(workflow: WorkflowState): string {
  const { projectSetup, stackArchitecture } = workflow;
  const name = projectSetup.name || 'New Project';
  const dbList = stackArchitecture.noDatabaseRequired
    ? 'None (Stateless)'
    : stackArchitecture.databases.length
      ? stackArchitecture.databases.map((d) => `${d.engine} (${d.role}${d.ormOrDriver ? `, ${d.ormOrDriver}` : ''})`).join(', ')
      : 'Not configured yet';

  return [
    `# ${name}`,
    '',
    projectSetup.description || 'Project scaffolded with Glider App Studio.',
    '',
    '## Goals',
    projectSetup.goals || '- Define project goals in Glider App Studio.',
    '',
    '## Stack & Architecture',
    `- **Architecture Pattern**: ${stackArchitecture.architecturePattern || 'TBD'}`,
    `- **Frontend**: ${stackArchitecture.frontend || 'None'} ${stackArchitecture.frontendLanguage ? `(${stackArchitecture.frontendLanguage})` : ''}`.trim(),
    `- **Backend**: ${stackArchitecture.backend || 'None'} ${stackArchitecture.backendLanguage ? `(${stackArchitecture.backendLanguage})` : ''}`.trim(),
    `- **API Style**: ${stackArchitecture.apiStyle || 'TBD'}`,
    `- **Databases**: ${dbList}`,
    `- **Auth**: ${stackArchitecture.authentication || 'TBD'}`,
    `- **Testing**: ${stackArchitecture.testingStrategy || 'TBD'}`,
    '',
    '## Getting Started',
    '1. Copy `.env.example` to `.env` and fill in environment values.',
    '2. Install dependencies and start local development services.',
    '',
  ].join('\n');
}

export function buildFolderStructure(workflow: WorkflowState): FolderTreeItem[] {
  const { stackArchitecture, workspaceGit } = workflow;
  const items: FolderTreeItem[] = [];

  const frontend = stackArchitecture.frontend.toLowerCase();
  const backend = stackArchitecture.backend.toLowerCase();
  const arch = stackArchitecture.architecturePattern.toLowerCase();

  const hasFrontend = Boolean(frontend) && !frontend.includes('none');
  const hasBackend = Boolean(backend) && !backend.includes('none');
  const isNextUnified = frontend.includes('next.js') && (backend.includes('next.js') || !hasBackend);
  const isPythonBackend = backend.includes('python') || backend.includes('fastapi') || backend.includes('django');
  const isMicroservices = arch.includes('micro');
  const isCleanOrHex = arch.includes('clean') || arch.includes('hexagonal');

  // Root files
  items.push(
    { path: 'README.md', kind: 'file', description: 'Project overview & stack summary', content: buildReadmeContent(workflow) },
    { path: '.gitignore', kind: 'file', description: 'Git ignore rules', content: buildGitignoreContent(workflow) },
    { path: '.env.example', kind: 'file', description: 'Environment variable template', content: buildEnvExampleContent(workflow) },
    { path: 'docs', kind: 'dir', description: 'Architecture & prompt records' },
    {
      path: 'docs/ARCHITECTURE.md',
      kind: 'file',
      description: 'Architecture decisions & notes',
      content: `# Architecture Notes\n\nPattern: ${stackArchitecture.architecturePattern || 'TBD'}\n\n${stackArchitecture.architectureNotes || 'Add architectural decisions here.'}\n`,
    },
  );

  if (isNextUnified) {
    items.push(
      { path: 'src', kind: 'dir', description: 'Next.js application source' },
      { path: 'src/app', kind: 'dir', description: 'App Router pages & API route handlers' },
      { path: 'src/app/api', kind: 'dir', description: 'Backend route handlers' },
      { path: 'src/components', kind: 'dir', description: 'Reusable UI components' },
      { path: 'src/lib', kind: 'dir', description: 'Shared utilities, DB clients & validators' },
    );
  } else {
    if (hasFrontend) {
      items.push(
        { path: 'client', kind: 'dir', description: `Frontend (${stackArchitecture.frontend})` },
        { path: 'client/src', kind: 'dir', description: 'Frontend source code' },
        { path: 'client/src/components', kind: 'dir', description: 'UI components' },
        { path: 'client/src/pages', kind: 'dir', description: 'Views / route pages' },
        { path: 'client/src/services', kind: 'dir', description: 'API client layer' },
      );
    }

    if (hasBackend) {
      if (isMicroservices) {
        items.push(
          { path: 'services', kind: 'dir', description: 'Independently deployable services' },
          { path: 'services/gateway', kind: 'dir', description: 'API gateway / BFF' },
          { path: 'services/core-api', kind: 'dir', description: 'Primary domain service' },
          { path: 'infra', kind: 'dir', description: 'Docker / Kubernetes manifests' },
        );
      } else if (isPythonBackend) {
        items.push(
          { path: 'server', kind: 'dir', description: `Backend (${stackArchitecture.backend})` },
          { path: 'server/app', kind: 'dir', description: 'Python application package' },
          { path: 'server/app/api', kind: 'dir', description: 'API routers / endpoints' },
          { path: 'server/app/models', kind: 'dir', description: 'Database models & schemas' },
          { path: 'server/app/services', kind: 'dir', description: 'Business logic layer' },
          { path: 'server/tests', kind: 'dir', description: 'Pytest test suite' },
        );
      } else {
        items.push(
          { path: 'server', kind: 'dir', description: `Backend (${stackArchitecture.backend})` },
          { path: 'server/src', kind: 'dir', description: 'Backend source code' },
        );
        if (isCleanOrHex) {
          items.push(
            { path: 'server/src/domain', kind: 'dir', description: 'Entities & domain rules' },
            { path: 'server/src/application', kind: 'dir', description: 'Use cases & ports' },
            { path: 'server/src/infrastructure', kind: 'dir', description: 'DB adapters & external APIs' },
            { path: 'server/src/interfaces', kind: 'dir', description: 'HTTP controllers & routes' },
          );
        } else {
          items.push(
            { path: 'server/src/routes', kind: 'dir', description: 'API route definitions' },
            { path: 'server/src/services', kind: 'dir', description: 'Business logic services' },
            { path: 'server/src/models', kind: 'dir', description: 'Data models & schemas' },
          );
        }
      }
    }

    if (hasFrontend && hasBackend) {
      items.push(
        { path: 'shared', kind: 'dir', description: 'Shared contracts, types & validators' },
        { path: 'shared/src', kind: 'dir', description: 'Shared TypeScript/domain modules' },
      );
    }
  }

  // Database specific folders
  if (!stackArchitecture.noDatabaseRequired && stackArchitecture.databases.length > 0) {
    const usesPrisma = stackArchitecture.databases.some((d) => d.ormOrDriver.toLowerCase().includes('prisma'));
    if (usesPrisma) {
      items.push(
        { path: 'prisma', kind: 'dir', description: 'Prisma schema & migrations' },
        { path: 'prisma/schema.prisma', kind: 'file', description: 'Prisma data model stub', content: '// Define Prisma models here\n' },
      );
    }
    const usesMongo = stackArchitecture.databases.some((d) => d.engine.toLowerCase().includes('mongo'));
    if (usesMongo && !items.some((i) => i.path.endsWith('models'))) {
      items.push({ path: 'db/models', kind: 'dir', description: 'MongoDB document schemas' });
    }
  }

  // Merge custom paths and filter excluded paths
  const excluded = new Set(workspaceGit.excludedPaths);
  const byPath = new Map<string, FolderTreeItem>();
  for (const item of items) {
    if (!excluded.has(item.path)) {
      byPath.set(item.path, item);
    }
  }
  for (const custom of workspaceGit.customPaths) {
    const clean = custom.path.replace(/^[/\\]+/, '').replace(/\\/g, '/').trim();
    if (clean && !excluded.has(clean)) {
      byPath.set(clean, { ...custom, path: clean, custom: true });
    }
  }

  return Array.from(byPath.values()).sort((a, b) => a.path.localeCompare(b.path));
}

export function buildGitCommands(workflow: WorkflowState): GitCommandBundle {
  const { projectSetup, workspaceGit } = workflow;
  const activeItem = getActiveWorkItem(workflow);
  const defaultBranch = workspaceGit.defaultBranch.trim() || 'main';
  const remoteUrl = workspaceGit.gitRemoteUrl.trim();
  const prefix =
    activeItem?.kind === 'bugfix'
      ? 'fix/'
      : workspaceGit.featureBranchPrefix.trim() || 'feat/';
  const branchSlug = slugify(activeItem?.title || projectSetup.name || 'initial-setup').slice(0, 42);
  const branchName = `${prefix}${branchSlug}`;
  const localPath = projectSetup.localWorkspacePath.trim() || `./${slugify(projectSetup.name || 'project')}`;

  const commitMessage =
    workspaceGit.commitConvention === 'conventional'
      ? `chore: scaffold ${projectSetup.slug || slugify(projectSetup.name || 'project')} workspace`
      : workspaceGit.commitConvention === 'ticket-prefix'
        ? `[INIT] Scaffold ${projectSetup.name || 'project'} workspace`
        : `Initial scaffold for ${projectSetup.name || 'project'}`;

  const initCommands = [
    `cd "${localPath}"`,
    `git init -b ${defaultBranch}`,
    `git status`,
  ].join('\n');

  const remoteCommands = remoteUrl
    ? [
        `git remote add origin ${remoteUrl}`,
        `git remote -v`,
      ].join('\n')
    : `# Add a remote repository URL in Step 3 to generate origin push commands\n# git remote add origin <your-repo-url>`;

  const firstCommitCommands = [
    `git add .`,
    `git commit -m "${commitMessage}"`,
    ...(remoteUrl ? [`git push -u origin ${defaultBranch}`] : []),
  ].join('\n');

  const featureBranchCommands = [
    `git checkout -b ${branchName}`,
    `# Implement "${activeItem?.title || 'your story/feature'}" and commit changes`,
  ].join('\n');

  const fullScript = [
    '# 1. Initialize repository',
    initCommands,
    '',
    '# 2. Configure remote origin',
    remoteCommands,
    '',
    '# 3. Create initial commit',
    firstCommitCommands,
    '',
    '# 4. Create working branch for current story/feature',
    featureBranchCommands,
  ].join('\n');

  return {
    branchName,
    initCommands,
    remoteCommands,
    firstCommitCommands,
    featureBranchCommands,
    fullScript,
  };
}

export function estimateTokens(text: string): TokenEstimateResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      tokens: 0,
      characters: 0,
      words: 0,
      lines: 0,
      budget32kPct: 0,
      budget128kPct: 0,
      budget200kPct: 0,
    };
  }

  const characters = text.length;
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const lines = text.split(/\r?\n/).length;

  // Code-aware heuristic: blend character/3.8 and word*1.32 + punctuation density
  const symbolMatches = text.match(/[{}()[\];:,.<>/?!@#$%^&*+=|\\`~-]/g)?.length ?? 0;
  const charEstimate = characters / 3.85;
  const wordEstimate = words * 1.28 + symbolMatches * 0.18;
  const tokens = Math.max(1, Math.round((charEstimate + wordEstimate) / 2));

  return {
    tokens,
    characters,
    words,
    lines,
    budget32kPct: Number(((tokens / 32000) * 100).toFixed(2)),
    budget128kPct: Number(((tokens / 128000) * 100).toFixed(2)),
    budget200kPct: Number(((tokens / 200000) * 100).toFixed(2)),
  };
}

export function computeWorkflowFingerprint(workflow: WorkflowState): string {
  const activeItem = getActiveWorkItem(workflow);
  const payload = JSON.stringify({
    setup: {
      name: workflow.projectSetup.name,
      description: workflow.projectSetup.description,
      goals: workflow.projectSetup.goals,
      path: workflow.projectSetup.localWorkspacePath,
      env: workflow.projectSetup.targetEnvironment,
    },
    stack: {
      frontend: workflow.stackArchitecture.frontend,
      backend: workflow.stackArchitecture.backend,
      apiStyle: workflow.stackArchitecture.apiStyle,
      pattern: workflow.stackArchitecture.architecturePattern,
      dbs: workflow.stackArchitecture.databases.map((d) => `${d.engine}:${d.role}:${d.ormOrDriver}`),
      noDb: workflow.stackArchitecture.noDatabaseRequired,
      auth: workflow.stackArchitecture.authentication,
      testing: workflow.stackArchitecture.testingStrategy,
      notes: workflow.stackArchitecture.architectureNotes,
    },
    workspace: {
      custom: workflow.workspaceGit.customPaths.map((c) => c.path),
      excluded: workflow.workspaceGit.excludedPaths,
      branch: workflow.workspaceGit.defaultBranch,
      remote: workflow.workspaceGit.gitRemoteUrl,
    },
    item: activeItem
      ? {
          id: activeItem.id,
          kind: activeItem.kind,
          title: activeItem.title,
          priority: activeItem.priority,
          summary: activeItem.summary,
          impacted: activeItem.impactedAreas,
          constraints: activeItem.technicalConstraints,
          nonGoals: activeItem.nonGoals,
          ac: activeItem.acceptanceCriteria.map((a) => a.text),
        }
      : null,
  });

  // Deterministic FNV-1a 32-bit hash
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const STYLE_DIRECTIVES: Record<PromptStyle, string> = {
  detailed: 'Implement the complete solution end-to-end with clean types, error handling, validation, and tests.',
  plan_first: 'First present a concise implementation plan with file-by-file changes and risks; after outlining the plan, proceed with clean, modular implementation.',
  tdd: 'Follow Test-Driven Development: write failing tests covering every acceptance criterion first, then implement the minimal clean code to make all tests pass.',
  bug_triage: 'Diagnose the root cause first, explain why the bug occurs, add a regression test reproducing it, and apply a focused fix without unintended side effects.',
};

export function generateCodingPrompt(workflow: WorkflowState): string {
  const { projectSetup, stackArchitecture, prompt } = workflow;
  const activeItem = getActiveWorkItem(workflow);
  const folderItems = buildFolderStructure(workflow);
  const gitBundle = buildGitCommands(workflow);

  const kindLabel =
    activeItem?.kind === 'bugfix'
      ? 'Bug Fix'
      : activeItem?.kind === 'story'
        ? 'User Story'
        : 'Feature';

  const sections: string[] = [];

  sections.push(
    `# Coding Task: ${activeItem?.title || projectSetup.name || 'Project Implementation'}`,
    '',
    `> **Execution Style**: ${STYLE_DIRECTIVES[prompt.style]}`,
  );

  // Project Overview
  sections.push(
    '',
    '## 1. Project Context',
    `- **Project**: ${projectSetup.name || '[Unnamed Project]'}`,
    `- **Environment**: ${projectSetup.targetEnvironment}`,
    `- **Local Workspace**: \`${projectSetup.localWorkspacePath || '[Not set]'}\``,
    projectSetup.description ? `- **Overview**: ${projectSetup.description}` : '',
    projectSetup.goals ? `- **Goals**: ${projectSetup.goals}` : '',
  );

  // Stack & Architecture
  const dbLines = stackArchitecture.noDatabaseRequired
    ? ['- **Databases**: None (Stateless)']
    : stackArchitecture.databases.length > 0
      ? stackArchitecture.databases.map(
          (db) => `- **Database (${db.role})**: ${db.engine}${db.ormOrDriver ? ` via ${db.ormOrDriver}` : ''}${db.notes ? ` — ${db.notes}` : ''}`,
        )
      : ['- **Databases**: Not specified'];

  sections.push(
    '',
    '## 2. Stack & Architecture',
    `- **Architecture Pattern**: ${stackArchitecture.architecturePattern || 'Not specified'}`,
    `- **Frontend**: ${stackArchitecture.frontend || 'None'}${stackArchitecture.frontendLanguage ? ` (${stackArchitecture.frontendLanguage})` : ''}${stackArchitecture.styling ? ` • Styling: ${stackArchitecture.styling}` : ''}${stackArchitecture.stateManagement ? ` • State: ${stackArchitecture.stateManagement}` : ''}`,
    `- **Backend**: ${stackArchitecture.backend || 'None'}${stackArchitecture.backendLanguage ? ` (${stackArchitecture.backendLanguage})` : ''}${stackArchitecture.apiStyle ? ` • API: ${stackArchitecture.apiStyle}` : ''}`,
    ...dbLines,
    stackArchitecture.authentication ? `- **Authentication**: ${stackArchitecture.authentication}` : '',
    stackArchitecture.testingStrategy ? `- **Testing Strategy**: ${stackArchitecture.testingStrategy}` : '',
    stackArchitecture.deploymentTarget ? `- **Deployment Target**: ${stackArchitecture.deploymentTarget}` : '',
    stackArchitecture.architectureNotes ? `\n**Architectural Guidelines**:\n${stackArchitecture.architectureNotes}` : '',
  );

  // Folder Structure
  if (prompt.includeFolderStructure) {
    const treeLines = folderItems.map((item) => {
      const suffix = item.kind === 'dir' ? '/' : '';
      return `- \`${item.path}${suffix}\`${item.description ? ` — ${item.description}` : ''}`;
    });
    sections.push('', '## 3. Target Workspace Structure', ...treeLines);
  }

  // Story / Feature / Bug fix
  sections.push(
    '',
    `## 4. ${kindLabel} Specification`,
    `- **Type**: ${kindLabel}`,
    `- **Priority**: ${(activeItem?.priority || 'medium').toUpperCase()}`,
    `- **Title**: ${activeItem?.title || '[Add a story, feature, or bug fix title]'}`,
    activeItem?.summary ? `\n### Summary & Context\n${activeItem.summary}` : '',
    activeItem?.impactedAreas ? `\n### Impacted Modules / Files\n${activeItem.impactedAreas}` : '',
    activeItem?.technicalConstraints ? `\n### Technical Constraints\n${activeItem.technicalConstraints}` : '',
    activeItem?.nonGoals ? `\n### Non-Goals (Out of Scope)\n${activeItem.nonGoals}` : '',
  );

  // Acceptance Criteria
  const criteria = activeItem?.acceptanceCriteria || [];
  sections.push(
    '',
    '### Acceptance Criteria',
    ...(criteria.length > 0
      ? criteria.map((ac, idx) => `${idx + 1}. [ ] ${ac.text}`)
      : ['1. [ ] Define measurable acceptance criteria in Step 4.']),
  );

  // Git instructions
  if (prompt.includeGitInstructions) {
    sections.push(
      '',
      '## 5. Git & Branching Conventions',
      `- **Default Branch**: \`${workflow.workspaceGit.defaultBranch || 'main'}\``,
      `- **Working Branch**: \`${gitBundle.branchName}\``,
      `- **Commit Style**: ${workflow.workspaceGit.commitConvention}`,
    );
  }

  // Custom instructions
  if (prompt.customInstructions.trim()) {
    sections.push('', '## Additional Instructions', prompt.customInstructions.trim());
  }

  // Verification checklist
  if (prompt.includeVerificationChecklist) {
    sections.push(
      '',
      '## Verification Requirements',
      'Before concluding, verify every acceptance criterion above:',
      '- Run type checks, build, and automated tests.',
      '- Summarize all modified/created files and any edge cases handled.',
      '- Report verification output clearly so it can be recorded in the **Verify results** step.',
    );
  }

  return sections.filter((line) => line !== '').join('\n').replace(/\n## /g, '\n\n## ').trim() + '\n';
}

export function buildTemplateExportMarkdown(workflow: WorkflowState): string {
  const promptText = workflow.prompt.editedPrompt || workflow.prompt.generatedPrompt || generateCodingPrompt(workflow);
  const gitBundle = buildGitCommands(workflow);
  return [
    `# Glider App Studio Blueprint — ${workflow.projectSetup.name || 'Untitled Project'}`,
    '',
    `Exported at: ${new Date().toISOString()}`,
    '',
    '## Coding Prompt',
    '',
    promptText,
    '',
    '## Git Setup Script',
    '```bash',
    gitBundle.fullScript,
    '```',
    '',
  ].join('\n');
}
