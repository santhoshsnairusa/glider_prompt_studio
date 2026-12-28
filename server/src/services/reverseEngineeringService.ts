import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  createBlankWorkflow,
  createWorkItem,
  redactSensitiveData,
  slugify,
  type DatabaseConfig,
  type DiscoveredApiEndpoint,
  type DiscoveredBusinessRule,
  type DiscoveredDatabaseEntity,
  type DiscoveredField,
  type DiscoveredModule,
  type DiscoveredStoryCandidate,
  type DiscoveryClassification,
  type FolderTreeItem,
  type ProjectSetupData,
  type ReverseEngineeringResult,
  type ReverseEngineeringSnapshotFile,
  type WorkflowState,
} from '@glider/shared';
import { validateWorkspaceTargetPath } from './scaffoldService.js';

const execFileAsync = promisify(execFile);

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.svelte-kit',
  'coverage',
  'target',
  'vendor',
  '__pycache__',
  '.venv',
  'venv',
  '.idea',
  '.vscode',
  '.turbo',
  '.cache',
]);

const SENSITIVE_FILE_PATTERNS = [
  /^\.env($|\.)/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /^id_rsa/i,
  /^id_ed25519/i,
  /credentials\.json$/i,
  /secrets?\.(json|ya?ml|toml)$/i,
];

const INSPECTABLE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.py',
  '.go',
  '.rs',
  '.java',
  '.kt',
  '.cs',
  '.rb',
  '.php',
  '.sql',
  '.prisma',
  '.graphql',
  '.gql',
  '.yml',
  '.yaml',
  '.toml',
  '.xml',
  '.html',
  '.css',
]);

const INSPECTABLE_BASENAMES = new Set([
  'dockerfile',
  'makefile',
  'procfile',
  'gemfile',
  'go.mod',
  'cargo.toml',
  'requirements.txt',
  'pyproject.toml',
  'pom.xml',
  'build.gradle',
]);

const MAX_FILES_TO_READ = 160;
const MAX_FILE_BYTES = 64 * 1024;
const MAX_WALK_DEPTH = 6;

function isSensitiveFileName(fileName: string): boolean {
  if (/^\.env\.example$/i.test(fileName) || /^\.env\.server\.example$/i.test(fileName)) return false;
  return SENSITIVE_FILE_PATTERNS.some((p) => p.test(fileName));
}

function isInspectableFile(fileName: string): boolean {
  if (isSensitiveFileName(fileName)) return false;
  const lower = fileName.toLowerCase();
  if (INSPECTABLE_BASENAMES.has(lower)) return true;
  const ext = path.extname(lower);
  return INSPECTABLE_EXTENSIONS.has(ext);
}

export interface LocalGliderCheckResult {
  exists: boolean;
  resolvedPath: string;
  hasGliderMetadata: boolean;
  workflow?: WorkflowState;
  projectName?: string;
  error?: string;
}

/**
 * Strictly read-only inspection of a local directory to check whether it is
 * already a registered Glider project (.glider/workflow.json).
 */
export async function checkLocalGliderMetadata(rawPath: string): Promise<LocalGliderCheckResult> {
  const check = validateWorkspaceTargetPath(rawPath);
  if (!check.valid || !check.resolved) {
    return {
      exists: false,
      resolvedPath: rawPath,
      hasGliderMetadata: false,
      error: check.error || 'Invalid local workspace path',
    };
  }

  const resolved = check.resolved;
  const stat = await fs.stat(resolved).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    return {
      exists: false,
      resolvedPath: resolved,
      hasGliderMetadata: false,
      error: `Directory does not exist: ${resolved}`,
    };
  }

  const workflowPath = path.join(resolved, '.glider', 'workflow.json');
  try {
    const raw = await fs.readFile(workflowPath, 'utf8');
    const parsed = JSON.parse(raw) as { workflow?: WorkflowState };
    const wf = parsed?.workflow || (parsed as unknown as WorkflowState);
    if (wf && wf.projectSetup && wf.stackArchitecture) {
      return {
        exists: true,
        resolvedPath: resolved,
        hasGliderMetadata: true,
        workflow: {
          ...wf,
          projectSetup: {
            ...wf.projectSetup,
            localWorkspacePath: wf.projectSetup.localWorkspacePath || resolved,
          },
        },
        projectName: wf.projectSetup.name || path.basename(resolved),
      };
    }
  } catch {
    // Missing or unreadable .glider/workflow.json -> offer Reverse Engineering
  }

  return {
    exists: true,
    resolvedPath: resolved,
    hasGliderMetadata: false,
    projectName: path.basename(resolved),
  };
}

interface CollectedRepoData {
  rootLabel: string;
  files: ReverseEngineeringSnapshotFile[];
  directories: string[];
  hasExistingGliderMetadata: boolean;
  gitRemoteUrl?: string;
  defaultBranch?: string;
}

async function collectFromDirectoryReadOnly(rootDir: string): Promise<CollectedRepoData> {
  const files: ReverseEngineeringSnapshotFile[] = [];
  const directories: string[] = [];
  let hasExistingGliderMetadata = false;

  // Check if .glider/workflow.json exists (without reading secrets)
  try {
    await fs.access(path.join(rootDir, '.glider', 'workflow.json'));
    hasExistingGliderMetadata = true;
  } catch {
    hasExistingGliderMetadata = false;
  }

  // Try to read git remote / branch purely from .git/config & .git/HEAD (read-only)
  let gitRemoteUrl: string | undefined;
  let defaultBranch: string | undefined;
  try {
    const gitConfig = await fs.readFile(path.join(rootDir, '.git', 'config'), 'utf8');
    const remoteMatch = gitConfig.match(/\[remote "origin"\][\s\S]*?url\s*=\s*(.+)/);
    if (remoteMatch?.[1]) {
      // Strip embedded credentials if any exist in remote URL
      gitRemoteUrl = remoteMatch[1].trim().replace(/\/\/[^@\s]+@/, '//');
    }
  } catch {
    // Not a git repo
  }
  try {
    const headRaw = await fs.readFile(path.join(rootDir, '.git', 'HEAD'), 'utf8');
    const refMatch = headRaw.match(/ref:\s*refs\/heads\/(.+)/);
    if (refMatch?.[1]) defaultBranch = refMatch[1].trim();
  } catch {
    // ignore
  }

  // Prioritize root manifest files first so they never get truncated by file limits
  async function walk(currentDir: string, relPrefix: string, depth: number): Promise<void> {
    if (depth > MAX_WALK_DEPTH || files.length >= MAX_FILES_TO_READ) return;
    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    // Sort manifests & configs first, then source files, then directories
    entries.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? 1 : -1;
      return a.name.localeCompare(b.name);
    });

    for (const entry of entries) {
      if (files.length >= MAX_FILES_TO_READ) break;
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name) || entry.name === '.glider') continue;
        directories.push(rel);
        await walk(path.join(currentDir, entry.name), rel, depth + 1);
      } else if (entry.isFile() && isInspectableFile(entry.name)) {
        try {
          const full = path.join(currentDir, entry.name);
          const stat = await fs.stat(full);
          if (stat.size > MAX_FILE_BYTES) continue;
          const content = await fs.readFile(full, 'utf8');
          // Skip binary-like files
          if (content.includes('\u0000')) continue;
          files.push({ relativePath: rel, content });
        } catch {
          // skip unreadable file
        }
      }
    }
  }

  await walk(rootDir, '', 0);

  return {
    rootLabel: path.basename(rootDir) || 'imported-project',
    files,
    directories,
    hasExistingGliderMetadata,
    gitRemoteUrl,
    defaultBranch,
  };
}

function makeField<T>(
  key: string,
  label: string,
  value: T,
  classification: DiscoveryClassification,
  sources: string[],
  notes?: string,
): DiscoveredField<T> {
  return {
    key,
    label,
    value,
    classification,
    sources: Array.from(new Set(sources)).slice(0, 8),
    notes,
  };
}

function safeSnippet(raw: string): string {
  return redactSensitiveData(raw).redactedText.trim();
}

function inferLayerFromPath(relPath: string): DiscoveredModule['layer'] {
  const lower = relPath.toLowerCase();
  if (/^(client|frontend|web|ui|app\/|pages|components)/.test(lower)) return 'frontend';
  if (/^(server|backend|api|services|controllers|routes)/.test(lower)) return 'backend';
  if (/^(shared|common|packages\/shared|lib|core)/.test(lower)) return 'shared';
  if (/(prisma|migrations|models|schema|db|database)/.test(lower)) return 'database';
  if (/(docker|infra|terraform|k8s|\.github|deploy)/.test(lower)) return 'infra';
  if (/(test|tests|__tests__|spec|e2e)/.test(lower)) return 'tests';
  return 'other';
}

function analyzeCollectedRepo(
  data: CollectedRepoData,
  sourceType: 'local' | 'git' | 'snapshot',
  sourceLocation: string,
): ReverseEngineeringResult {
  const dependencies: { name: string; version: string; scope: 'runtime' | 'dev'; sourceFile: string }[] = [];
  const depNames = new Set<string>();
  const depSources = new Map<string, string[]>();

  const addDep = (name: string, version: string, scope: 'runtime' | 'dev', sourceFile: string) => {
    dependencies.push({ name, version, scope, sourceFile });
    const key = name.toLowerCase();
    depNames.add(key);
    const list = depSources.get(key) || [];
    if (!list.includes(sourceFile)) list.push(sourceFile);
    depSources.set(key, list);
  };

  let projectName = data.rootLabel;
  const projectNameSources: string[] = [];
  let projectDescription = '';
  const descriptionSources: string[] = [];
  const workspaces: string[] = [];

  // 1. Parse package.json files (root + workspaces)
  const packageJsonFiles = data.files.filter((f) => path.posix.basename(f.relativePath) === 'package.json');
  for (const pkgFile of packageJsonFiles) {
    try {
      const parsed = JSON.parse(pkgFile.content) as {
        name?: string;
        description?: string;
        workspaces?: string[];
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const isRoot = pkgFile.relativePath === 'package.json';
      if (isRoot && parsed.name) {
        projectName = parsed.name;
        projectNameSources.push(pkgFile.relativePath);
      }
      if (isRoot && parsed.description) {
        projectDescription = safeSnippet(parsed.description);
        descriptionSources.push(pkgFile.relativePath);
      }
      if (isRoot && Array.isArray(parsed.workspaces)) {
        workspaces.push(...parsed.workspaces.map(String));
      }
      for (const [k, v] of Object.entries(parsed.dependencies || {})) {
        addDep(k, String(v), 'runtime', pkgFile.relativePath);
      }
      for (const [k, v] of Object.entries(parsed.devDependencies || {})) {
        addDep(k, String(v), 'dev', pkgFile.relativePath);
      }
    } catch {
      // Malformed package.json treated safely as untrusted data
    }
  }

  // 2. Parse Python / Go / Rust / Java manifests
  for (const f of data.files) {
    const base = path.posix.basename(f.relativePath).toLowerCase();
    if (base === 'requirements.txt') {
      for (const line of f.content.split(/\r?\n/)) {
        const clean = line.trim();
        if (!clean || clean.startsWith('#')) continue;
        const m = clean.match(/^([A-Za-z0-9_.-]+)\s*([=<>!~].*)?$/);
        if (m) addDep(m[1], (m[2] || '*').trim(), 'runtime', f.relativePath);
      }
    } else if (base === 'pyproject.toml') {
      const nameM = f.content.match(/name\s*=\s*["']([^"']+)["']/);
      if (nameM && projectNameSources.length === 0) {
        projectName = nameM[1];
        projectNameSources.push(f.relativePath);
      }
      const descM = f.content.match(/description\s*=\s*["']([^"']+)["']/);
      if (descM && !projectDescription) {
        projectDescription = safeSnippet(descM[1]);
        descriptionSources.push(f.relativePath);
      }
      for (const pkg of ['fastapi', 'django', 'flask', 'sqlalchemy', 'pytest', 'pydantic', 'celery', 'pymongo', 'psycopg2']) {
        if (new RegExp(`\\b${pkg}\\b`, 'i').test(f.content)) addDep(pkg, '*', 'runtime', f.relativePath);
      }
    } else if (base === 'go.mod') {
      const modM = f.content.match(/^module\s+(\S+)/m);
      if (modM && projectNameSources.length === 0) {
        projectName = modM[1].split('/').pop() || modM[1];
        projectNameSources.push(f.relativePath);
      }
      addDep('go', '*', 'runtime', f.relativePath);
    } else if (base === 'pom.xml' || base === 'build.gradle') {
      addDep('java', '*', 'runtime', f.relativePath);
      if (/spring-boot/i.test(f.content)) addDep('spring-boot', '*', 'runtime', f.relativePath);
    } else if (base === 'cargo.toml') {
      addDep('rust', '*', 'runtime', f.relativePath);
    }
  }

  // Fallback description from README.md first substantive paragraph
  const readmeFile = data.files.find((f) => /^readme\.md$/i.test(f.relativePath));
  if (!projectDescription && readmeFile) {
    const para = readmeFile.content
      .split(/\r?\n\r?\n/)
      .map((p) => p.replace(/^#+\s+.*$/gm, '').trim())
      .find((p) => p.length >= 24 && !p.startsWith('```') && !p.startsWith('!['));
    if (para) {
      projectDescription = safeSnippet(para.replace(/\s+/g, ' ').slice(0, 320));
      descriptionSources.push(readmeFile.relativePath);
    }
  }

  const hasDep = (...names: string[]) => names.some((n) => depNames.has(n.toLowerCase()));
  const sourcesFor = (...names: string[]) =>
    names.flatMap((n) => depSources.get(n.toLowerCase()) || []);

  // 3. Detect Frontend Stack
  let frontendVal = '';
  let frontendClass: DiscoveryClassification = 'not_available';
  let frontendSources: string[] = [];
  if (hasDep('next')) {
    frontendVal = 'Next.js (App Router)';
    frontendClass = 'discovered';
    frontendSources = sourcesFor('next');
  } else if (hasDep('react', 'react-dom')) {
    frontendVal = hasDep('vite') ? 'React + Vite' : 'React';
    frontendClass = 'discovered';
    frontendSources = sourcesFor('react', 'react-dom', 'vite');
  } else if (hasDep('vue', 'nuxt')) {
    frontendVal = hasDep('nuxt') ? 'Nuxt (Vue 3)' : 'Vue 3';
    frontendClass = 'discovered';
    frontendSources = sourcesFor('vue', 'nuxt');
  } else if (hasDep('@angular/core')) {
    frontendVal = 'Angular';
    frontendClass = 'discovered';
    frontendSources = sourcesFor('@angular/core');
  } else if (hasDep('svelte')) {
    frontendVal = 'Svelte / SvelteKit';
    frontendClass = 'discovered';
    frontendSources = sourcesFor('svelte');
  }

  const hasTsFiles = data.files.some((f) => /\.tsx?$/.test(f.relativePath));
  const hasJsFiles = data.files.some((f) => /\.jsx?$/.test(f.relativePath));
  const hasPyFiles = data.files.some((f) => /\.py$/.test(f.relativePath));
  const hasGoFiles = data.files.some((f) => /\.go$/.test(f.relativePath));
  const hasJavaFiles = data.files.some((f) => /\.java$/.test(f.relativePath));

  const tsSources = data.files.filter((f) => f.relativePath.endsWith('tsconfig.json')).map((f) => f.relativePath);
  const frontendLang = frontendVal
    ? hasTsFiles || hasDep('typescript')
      ? 'TypeScript'
      : 'JavaScript'
    : '';
  const frontendLangClass: DiscoveryClassification = frontendLang ? 'discovered' : 'not_available';

  // Styling & State Management
  let stylingVal = '';
  let stylingSources: string[] = [];
  if (hasDep('tailwindcss', '@tailwindcss/vite')) {
    stylingVal = 'Tailwind CSS';
    stylingSources = sourcesFor('tailwindcss', '@tailwindcss/vite');
  } else if (hasDep('@mui/material')) {
    stylingVal = 'Material UI (MUI)';
    stylingSources = sourcesFor('@mui/material');
  } else if (hasDep('styled-components')) {
    stylingVal = 'Styled Components';
    stylingSources = sourcesFor('styled-components');
  } else if (data.files.some((f) => /\.s?css$/i.test(f.relativePath))) {
    stylingVal = 'CSS / SCSS';
    stylingSources = data.files.filter((f) => /\.s?css$/i.test(f.relativePath)).slice(0, 3).map((f) => f.relativePath);
  }

  let stateVal = '';
  let stateSources: string[] = [];
  if (hasDep('@reduxjs/toolkit', 'redux')) {
    stateVal = 'Redux Toolkit';
    stateSources = sourcesFor('@reduxjs/toolkit', 'redux');
  } else if (hasDep('zustand')) {
    stateVal = 'Zustand';
    stateSources = sourcesFor('zustand');
  } else if (hasDep('@tanstack/react-query')) {
    stateVal = 'TanStack Query';
    stateSources = sourcesFor('@tanstack/react-query');
  } else if (frontendVal.includes('React')) {
    stateVal = 'React Hooks & Context';
    stateSources = frontendSources;
  }

  // 4. Detect Backend Stack & Language
  let backendVal = '';
  let backendClass: DiscoveryClassification = 'not_available';
  let backendSources: string[] = [];
  if (hasDep('@nestjs/core')) {
    backendVal = 'NestJS';
    backendClass = 'discovered';
    backendSources = sourcesFor('@nestjs/core');
  } else if (hasDep('express')) {
    backendVal = 'Node.js + Express';
    backendClass = 'discovered';
    backendSources = sourcesFor('express');
  } else if (hasDep('fastify')) {
    backendVal = 'Node.js + Fastify';
    backendClass = 'discovered';
    backendSources = sourcesFor('fastify');
  } else if (hasDep('fastapi')) {
    backendVal = 'Python + FastAPI';
    backendClass = 'discovered';
    backendSources = sourcesFor('fastapi');
  } else if (hasDep('django')) {
    backendVal = 'Python + Django';
    backendClass = 'discovered';
    backendSources = sourcesFor('django');
  } else if (hasDep('flask')) {
    backendVal = 'Python + Flask';
    backendClass = 'discovered';
    backendSources = sourcesFor('flask');
  } else if (hasDep('spring-boot')) {
    backendVal = 'Java + Spring Boot';
    backendClass = 'discovered';
    backendSources = sourcesFor('spring-boot');
  } else if (hasGoFiles) {
    backendVal = 'Go HTTP Service';
    backendClass = 'inferred';
    backendSources = data.files.filter((f) => f.relativePath.endsWith('.go')).slice(0, 3).map((f) => f.relativePath);
  }

  let backendLang = '';
  if (hasDep('typescript') || hasTsFiles) backendLang = 'TypeScript';
  else if (hasPyFiles) backendLang = 'Python';
  else if (hasJavaFiles) backendLang = 'Java';
  else if (hasGoFiles) backendLang = 'Go';
  else if (hasJsFiles) backendLang = 'JavaScript';

  // API Style
  let apiStyle = '';
  let apiStyleSources: string[] = [];
  if (hasDep('graphql', '@apollo/server', 'apollo-server')) {
    apiStyle = 'GraphQL';
    apiStyleSources = sourcesFor('graphql', '@apollo/server', 'apollo-server');
  } else if (hasDep('@trpc/server')) {
    apiStyle = 'tRPC';
    apiStyleSources = sourcesFor('@trpc/server');
  } else if (backendVal) {
    apiStyle = 'REST JSON API';
    apiStyleSources = backendSources;
  }

  // 5. Detect Databases & ORM/Drivers
  const detectedDatabases: DatabaseConfig[] = [];
  const dbSources: string[] = [];
  const pushDb = (engine: string, ormOrDriver: string, role: DatabaseConfig['role'], sources: string[]) => {
    if (detectedDatabases.some((d) => d.engine === engine)) return;
    detectedDatabases.push({
      id: `db-rev-${detectedDatabases.length + 1}`,
      engine,
      role,
      ormOrDriver,
      notes: `Discovered from ${sources[0] || 'project files'}`,
    });
    dbSources.push(...sources);
  };

  if (hasDep('mongoose', 'mongodb', 'pymongo')) {
    pushDb('MongoDB', hasDep('mongoose') ? 'Mongoose ODM' : 'MongoDB Driver', 'primary', sourcesFor('mongoose', 'mongodb', 'pymongo'));
  }
  if (hasDep('pg', 'postgres', 'psycopg2', 'psycopg2-binary')) {
    pushDb('PostgreSQL', hasDep('prisma', '@prisma/client') ? 'Prisma ORM' : hasDep('typeorm') ? 'TypeORM' : 'SQL Driver', 'primary', sourcesFor('pg', 'postgres', 'prisma', '@prisma/client', 'psycopg2'));
  }
  if (hasDep('mysql2', 'mysql')) {
    pushDb('MySQL', hasDep('prisma', '@prisma/client') ? 'Prisma ORM' : 'mysql2', 'primary', sourcesFor('mysql2', 'mysql'));
  }
  if (hasDep('better-sqlite3', 'sqlite3')) {
    pushDb('SQLite', 'SQLite Driver', 'primary', sourcesFor('better-sqlite3', 'sqlite3'));
  }
  if (hasDep('redis', 'ioredis')) {
    pushDb('Redis', hasDep('ioredis') ? 'ioredis' : 'node-redis', 'cache', sourcesFor('redis', 'ioredis'));
  }
  // Check prisma schema if no driver dep explicitly matched
  const prismaFile = data.files.find((f) => f.relativePath.endsWith('schema.prisma'));
  if (prismaFile && detectedDatabases.length === 0) {
    const provM = prismaFile.content.match(/provider\s*=\s*"([^"]+)"/);
    pushDb(provM?.[1] || 'SQL Database', 'Prisma ORM', 'primary', [prismaFile.relativePath]);
  }

  // 6. Detect Architecture Pattern
  let archPattern = 'Modular Monolith';
  let archClass: DiscoveryClassification = 'inferred';
  const archSources: string[] = [];
  if (workspaces.length >= 2) {
    archPattern = `Monorepo Workspaces (${workspaces.join(', ')})`;
    archClass = 'discovered';
    archSources.push('package.json');
  } else if (data.directories.some((d) => /^services\/.+/.test(d)) && data.files.some((f) => /docker-compose/i.test(f.relativePath))) {
    archPattern = 'Microservices';
    archClass = 'inferred';
    archSources.push(...data.directories.filter((d) => /^services\//.test(d)).slice(0, 3));
  } else if (frontendVal && backendVal) {
    archPattern = 'Client-Server Full-Stack (Layered)';
    archClass = 'inferred';
    archSources.push(...frontendSources.slice(0, 1), ...backendSources.slice(0, 1));
  } else if (backendVal) {
    archPattern = 'Layered API Service';
    archClass = 'inferred';
    archSources.push(...backendSources.slice(0, 2));
  } else if (frontendVal) {
    archPattern = 'Single-Page Web Application';
    archClass = 'inferred';
    archSources.push(...frontendSources.slice(0, 2));
  }

  // 7. Detect Target Environment
  let targetEnv: ProjectSetupData['targetEnvironment'] = 'fullstack';
  let targetEnvClass: DiscoveryClassification = 'inferred';
  if (frontendVal && backendVal) targetEnv = 'fullstack';
  else if (frontendVal && !backendVal) targetEnv = 'web';
  else if (!frontendVal && backendVal) targetEnv = 'api';
  else if (hasDep('react-native', 'expo')) targetEnv = 'mobile';
  else if (hasDep('electron')) targetEnv = 'desktop';
  else if (hasDep('commander', 'yargs')) targetEnv = 'cli';
  else targetEnvClass = 'needs_review';

  // 8. Detect API Endpoints, DB Entities, Auth Mechanisms & Business Rules from source files
  const apiEndpoints: DiscoveredApiEndpoint[] = [];
  const databaseEntities: DiscoveredDatabaseEntity[] = [];
  const authMechanisms: { mechanism: string; sources: string[]; classification: DiscoveryClassification }[] = [];
  const businessRules: DiscoveredBusinessRule[] = [];

  const authSourcesMap = new Map<string, Set<string>>();
  const recordAuth = (mech: string, file: string) => {
    const set = authSourcesMap.get(mech) || new Set<string>();
    set.add(file);
    authSourcesMap.set(mech, set);
  };

  for (const f of data.files) {
    const content = f.content;
    const rel = f.relativePath;

    // Express / Fastify / Hono route detection
    const expressRegex = /\b(?:app|router)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/gi;
    let rm: RegExpExecArray | null;
    while ((rm = expressRegex.exec(content)) !== null) {
      const lineNum = content.slice(0, rm.index).split(/\r?\n/).length;
      const windowSlice = content.slice(Math.max(0, rm.index - 200), Math.min(content.length, rm.index + 160));
      const authProtected =
        /requireAuth|authenticate|isAuthenticated|verifyToken|jwt|authMiddleware/i.test(windowSlice) ||
        /router\.use\(\s*requireAuth/i.test(content);
      apiEndpoints.push({
        method: rm[1].toUpperCase(),
        path: rm[2],
        sourceFile: rel,
        line: lineNum,
        authProtected,
        classification: 'discovered',
      });
    }

    // FastAPI / Flask route detection
    const pyRouteRegex = /@(?:app|router|bp)\.(get|post|put|patch|delete|route)\(\s*['"]([^'"]+)['"]/gi;
    while ((rm = pyRouteRegex.exec(content)) !== null) {
      const lineNum = content.slice(0, rm.index).split(/\r?\n/).length;
      apiEndpoints.push({
        method: rm[1].toUpperCase() === 'ROUTE' ? 'ANY' : rm[1].toUpperCase(),
        path: rm[2],
        sourceFile: rel,
        line: lineNum,
        authProtected: /Depends\(|login_required|jwt_required/i.test(content),
        classification: 'discovered',
      });
    }

    // Mongoose Schema detection
    const mongooseMatch = content.match(/new\s+Schema(?:<[^>]+>)?\(\s*\{([\s\S]{1,1800}?)\}\s*,\s*\{[\s\S]*?collection:\s*['"]([^'"]+)['"]/);
    if (mongooseMatch) {
      const modelNameM = content.match(/mongoose\.model(?:<[^>]+>)?\(\s*['"]([^'"]+)['"]/);
      const rawFields = Array.from(mongooseMatch[1].matchAll(/^\s{2,6}([A-Za-z0-9_]+)\s*:/gm)).map((x) => x[1]);
      databaseEntities.push({
        name: modelNameM?.[1] || path.posix.basename(rel, path.posix.extname(rel)),
        collectionOrTable: mongooseMatch[2],
        engine: 'MongoDB (Mongoose)',
        fields: Array.from(new Set(rawFields)).slice(0, 14),
        sourceFile: rel,
        classification: 'discovered',
      });
    }

    // Prisma model detection
    if (rel.endsWith('.prisma')) {
      const prismaModels = content.matchAll(/model\s+([A-Za-z0-9_]+)\s*\{([\s\S]*?)\}/g);
      for (const pm of prismaModels) {
        const fields = Array.from(pm[2].matchAll(/^\s+([A-Za-z0-9_]+)\s+[A-Za-z0-9_?[\]]+/gm)).map((x) => x[1]);
        databaseEntities.push({
          name: pm[1],
          collectionOrTable: pm[1],
          engine: 'Prisma Schema',
          fields: fields.slice(0, 14),
          sourceFile: rel,
          classification: 'discovered',
        });
      }
    }

    // Auth mechanism detection
    if (/scrypt|bcrypt|argon2/i.test(content)) recordAuth('Password Hashing (scrypt/bcrypt/argon2)', rel);
    if (/jsonwebtoken|jwt\.verify|createHmac|Bearer\s+/i.test(content)) recordAuth('Signed Token / Bearer Auth', rel);
    if (/HttpOnly|sessionCookie|express-session|cookie-parser/i.test(content)) recordAuth('HttpOnly Session Cookies', rel);
    if (/oauth2|accounts\.google\.com|login\.microsoftonline\.com|passport/i.test(content)) recordAuth('OAuth 2.0 Integration', rel);
    if (/accessRole|role\s*===|RBAC|permissions/i.test(content)) recordAuth('Role-Based Access Control (RBAC)', rel);

    // Business rule & validation signals
    if (/\.(status\(403\)|403\b)/.test(content) && /plan|owner|role|forbidden|LOCAL_MACHINE_ONLY/i.test(content)) {
      const msgM = content.match(/error:\s*\n?\s*['"]([^'"]{15,160})['"]/);
      if (msgM && businessRules.length < 10) {
        businessRules.push({
          id: `br-${businessRules.length + 1}`,
          title: `Access Control Rule (${path.posix.basename(rel)})`,
          description: safeSnippet(msgM[1]),
          sourceFile: rel,
          classification: 'discovered',
        });
      }
    }
    if (/validate[A-Z][A-Za-z0-9_]*|EMAIL_REGEX|required/i.test(content) && /routes|services|middleware/.test(rel) && businessRules.length < 12) {
      const fnM = content.match(/function\s+(validate[A-Za-z0-9_]+)/);
      if (fnM) {
        businessRules.push({
          id: `br-${businessRules.length + 1}`,
          title: `Validation Rule: ${fnM[1]}`,
          description: `Enforced by ${fnM[1]} in ${rel}.`,
          sourceFile: rel,
          classification: 'discovered',
        });
      }
    }
  }

  for (const [mech, srcSet] of authSourcesMap.entries()) {
    authMechanisms.push({
      mechanism: mech,
      sources: Array.from(srcSet).slice(0, 5),
      classification: 'discovered',
    });
  }

  const authSummary =
    authMechanisms.length > 0
      ? authMechanisms.map((a) => a.mechanism).slice(0, 2).join(' + ')
      : '';

  // 9. Testing & Deployment detection
  let testingVal = '';
  let testingSources: string[] = [];
  if (hasDep('vitest')) {
    testingVal = 'Vitest';
    testingSources = sourcesFor('vitest');
  } else if (hasDep('jest')) {
    testingVal = 'Jest';
    testingSources = sourcesFor('jest');
  } else if (hasDep('playwright', '@playwright/test')) {
    testingVal = 'Playwright E2E';
    testingSources = sourcesFor('playwright', '@playwright/test');
  } else if (hasDep('pytest')) {
    testingVal = 'Pytest';
    testingSources = sourcesFor('pytest');
  } else if (data.files.some((f) => /\.test\.[tj]sx?$/.test(f.relativePath))) {
    testingVal = 'Node.js Built-in Test Runner (node:test)';
    testingSources = data.files.filter((f) => /\.test\.[tj]sx?$/.test(f.relativePath)).slice(0, 3).map((f) => f.relativePath);
  }

  let deployVal = '';
  let deploySources: string[] = [];
  const dockerFiles = data.files.filter((f) => /(dockerfile|docker-compose)/i.test(f.relativePath));
  if (dockerFiles.length > 0) {
    deployVal = 'Docker / Containerized Deployment';
    deploySources = dockerFiles.map((f) => f.relativePath);
  } else if (data.files.some((f) => f.relativePath === 'vercel.json')) {
    deployVal = 'Vercel';
    deploySources = ['vercel.json'];
  } else if (data.files.some((f) => f.relativePath.includes('.github/workflows'))) {
    deployVal = 'GitHub Actions CI/CD';
    deploySources = data.files.filter((f) => f.relativePath.includes('.github/workflows')).map((f) => f.relativePath);
  }

  // 10. Build Modules & Folder Structure
  const moduleBuckets = new Map<string, string[]>();
  for (const f of data.files) {
    const parts = f.relativePath.split('/');
    const bucket = parts.length > 1 ? parts.slice(0, Math.min(2, parts.length - 1)).join('/') : 'root';
    const arr = moduleBuckets.get(bucket) || [];
    arr.push(f.relativePath);
    moduleBuckets.set(bucket, arr);
  }

  const modules: DiscoveredModule[] = Array.from(moduleBuckets.entries())
    .slice(0, 16)
    .map(([modPath, keyFiles], idx) => ({
      id: `mod-${idx + 1}`,
      name: modPath === 'root' ? 'Root Configuration & Entrypoints' : modPath,
      path: modPath,
      layer: inferLayerFromPath(modPath),
      summary: `${keyFiles.length} inspected source/config file(s) in ${modPath}.`,
      keyFiles: keyFiles.slice(0, 6),
      classification: 'discovered',
    }));

  const folderStructure: FolderTreeItem[] = [
    ...data.directories.slice(0, 35).map((d): FolderTreeItem => ({
      path: d,
      kind: 'dir',
      description: 'Discovered directory',
      custom: true,
    })),
    ...data.files.slice(0, 40).map((f): FolderTreeItem => ({
      path: f.relativePath,
      kind: 'file',
      description: 'Discovered file',
      custom: true,
    })),
  ];

  // 11. Reconstruct Inferred Epics, Stories & Acceptance Criteria (NEVER marked as confirmed!)
  const stories: DiscoveredStoryCandidate[] = [];

  if (authMechanisms.length > 0) {
    stories.push({
      id: 'rev-story-auth',
      epic: 'Security & Access Control',
      feature: 'User Authentication & Authorization',
      title: 'Authenticate users and protect workspace routes',
      kind: 'feature',
      priority: 'high',
      inferredUserStory:
        'As a registered user, I want to authenticate securely so that my workspace data and API actions are protected.',
      implementedBehavior: `Observed ${authMechanisms.map((a) => a.mechanism).join(', ')} across source files.`,
      acceptanceCriteria: [
        'Unauthenticated requests to protected API endpoints are rejected (HTTP 401).',
        'Valid credentials establish an authenticated session using the observed auth mechanism.',
        'Role or ownership checks prevent unauthorized access to other users’ resources.',
      ],
      sources: authMechanisms.flatMap((a) => a.sources).slice(0, 5),
      classification: 'inferred',
      missingOrAmbiguous: ['Confirm password complexity policy, session expiry TTL, and account recovery expectations.'],
      approved: true,
    });
  }

  // Group discovered API endpoints by route file into inferred feature stories
  const endpointsByFile = new Map<string, DiscoveredApiEndpoint[]>();
  for (const ep of apiEndpoints) {
    const arr = endpointsByFile.get(ep.sourceFile) || [];
    arr.push(ep);
    endpointsByFile.set(ep.sourceFile, arr);
  }
  for (const [srcFile, eps] of endpointsByFile.entries()) {
    if (stories.length >= 8) break;
    const baseName = path.posix.basename(srcFile, path.posix.extname(srcFile));
    const readable = baseName.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const epSummary = eps.slice(0, 5).map((e) => `${e.method} ${e.path}`).join(', ');
    stories.push({
      id: `rev-story-api-${slugify(baseName)}`,
      epic: 'Core Application APIs',
      feature: `${readable} Management`,
      title: `Manage ${readable} workflows and endpoints`,
      kind: 'feature',
      priority: 'medium',
      inferredUserStory: `As an application user, I want to interact with ${readable} capabilities via the backend API.`,
      implementedBehavior: `Discovered ${eps.length} route handler(s) in ${srcFile}: ${epSummary}.`,
      acceptanceCriteria: [
        `All ${eps.length} discovered endpoint(s) in ${srcFile} handle valid requests and return structured JSON responses.`,
        'Invalid inputs return 4xx validation errors without leaking stack traces.',
        ...(eps.some((e) => e.authProtected) ? ['Protected endpoints enforce authentication before executing mutations.'] : []),
      ],
      sources: [srcFile],
      classification: 'inferred',
      missingOrAmbiguous: ['Verify exact business rules, error codes, and edge-case expectations with product owner.'],
      approved: true,
    });
  }

  // Database entity persistence story if entities found and stories still small
  if (databaseEntities.length > 0 && stories.length < 8) {
    stories.push({
      id: 'rev-story-persistence',
      epic: 'Data & Persistence',
      feature: 'Domain Entity Storage',
      title: `Persist core entities (${databaseEntities.map((e) => e.name).slice(0, 4).join(', ')})`,
      kind: 'story',
      priority: 'medium',
      inferredUserStory: 'As a system operator, I want domain entities persisted reliably with consistent schemas.',
      implementedBehavior: `Discovered ${databaseEntities.length} schema/model definition(s) across ${databaseEntities.map((e) => e.sourceFile).slice(0, 3).join(', ')}.`,
      acceptanceCriteria: databaseEntities.slice(0, 4).map(
        (ent) => `${ent.name} (${ent.collectionOrTable}) persists required fields: ${ent.fields.slice(0, 6).join(', ') || 'schema fields'}.`,
      ),
      sources: databaseEntities.map((e) => e.sourceFile).slice(0, 5),
      classification: 'inferred',
      missingOrAmbiguous: ['Confirm data retention, indexing, and backup/migration requirements.'],
      approved: true,
    });
  }

  // Fallback story if repo has no Express/FastAPI routes or schemas (e.g., pure frontend or library)
  if (stories.length === 0) {
    stories.push({
      id: 'rev-story-baseline',
      epic: 'Baseline Application Capability',
      feature: 'Existing Project Onboarding',
      title: `Document and extend ${projectName}`,
      kind: 'story',
      priority: 'medium',
      inferredUserStory: `As a developer onboarding to ${projectName}, I want a verified baseline of existing behavior before making changes.`,
      implementedBehavior: `Inspected ${data.files.length} files across ${modules.length} module(s); manual review required to confirm functional workflows.`,
      acceptanceCriteria: [
        'Confirm primary user workflows and business rules with stakeholders.',
        'Verify existing build and test commands execute cleanly.',
      ],
      sources: data.files.slice(0, 3).map((f) => f.relativePath),
      classification: 'needs_review',
      missingOrAmbiguous: ['No route handlers or schema definitions were automatically matched; define stories manually before generating coding prompts.'],
      approved: true,
    });
  }

  // 12. Technical Debt & Unresolved Questions
  const technicalDebt: string[] = [];
  if (!testingVal) technicalDebt.push('No automated test framework or test files were discovered in the inspected files.');
  if (!deployVal) technicalDebt.push('No Dockerfile, docker-compose, or CI/CD workflow configuration was discovered.');
  if (data.files.length >= MAX_FILES_TO_READ) {
    technicalDebt.push(`Repository exceeded the fast read-only scan limit (${MAX_FILES_TO_READ} files); review subdirectories not included in the initial pass.`);
  }

  const unresolvedQuestions: string[] = [
    'Confirm inferred user stories and acceptance criteria before generating new coding prompts.',
    ...(projectDescription ? [] : ['Project purpose/description was not documented in package manifests or README.md.']),
    ...(authMechanisms.length === 0 ? ['Authentication and authorization requirements were not detected — confirm whether endpoints are intentionally public or protected externally.'] : []),
    ...(detectedDatabases.length === 0 ? ['No database driver or schema was detected — confirm whether the project is stateless or connects to an external service.'] : []),
  ];

  // 13. Build Discovered Fields Map
  const fields: ReverseEngineeringResult['fields'] = {
    projectName: makeField(
      'projectName',
      'Project Name',
      projectName,
      projectNameSources.length > 0 ? 'discovered' : 'inferred',
      projectNameSources.length > 0 ? projectNameSources : [sourceLocation],
    ),
    description: makeField(
      'description',
      'Project Description',
      projectDescription,
      projectDescription ? 'discovered' : 'not_available',
      descriptionSources,
      projectDescription ? undefined : 'No description found in manifest or README; please fill in manually.',
    ),
    targetEnvironment: makeField(
      'targetEnvironment',
      'Target Environment',
      targetEnv,
      targetEnvClass,
      [...frontendSources.slice(0, 1), ...backendSources.slice(0, 1)],
    ),
    frontend: makeField('frontend', 'Frontend Framework', frontendVal, frontendClass, frontendSources),
    frontendLanguage: makeField('frontendLanguage', 'Frontend Language', frontendLang, frontendLangClass, tsSources.length > 0 ? tsSources : frontendSources),
    styling: makeField('styling', 'Styling', stylingVal, stylingVal ? 'discovered' : 'not_available', stylingSources),
    stateManagement: makeField('stateManagement', 'State Management', stateVal, stateVal ? (hasDep('@reduxjs/toolkit', 'redux', 'zustand', '@tanstack/react-query') ? 'discovered' : 'inferred') : 'not_available', stateSources),
    backend: makeField('backend', 'Backend Framework', backendVal, backendClass, backendSources),
    backendLanguage: makeField('backendLanguage', 'Backend Language', backendLang, backendLang ? 'discovered' : 'not_available', tsSources.length > 0 ? tsSources : backendSources),
    apiStyle: makeField('apiStyle', 'API Style', apiStyle, apiStyle ? (apiStyle === 'REST JSON API' ? 'inferred' : 'discovered') : 'not_available', apiStyleSources),
    architecturePattern: makeField('architecturePattern', 'Architecture Pattern', archPattern, archClass, archSources),
    databases: makeField(
      'databases',
      'Databases',
      detectedDatabases.map((d) => d.engine),
      detectedDatabases.length > 0 ? 'discovered' : 'not_available',
      dbSources,
    ),
    authentication: makeField(
      'authentication',
      'Authentication & AuthZ',
      authSummary,
      authSummary ? 'discovered' : 'not_available',
      authMechanisms.flatMap((a) => a.sources),
    ),
    testingStrategy: makeField(
      'testingStrategy',
      'Testing Strategy',
      testingVal,
      testingVal ? 'discovered' : 'not_available',
      testingSources,
    ),
    deploymentTarget: makeField(
      'deploymentTarget',
      'Deployment Target',
      deployVal,
      deployVal ? 'discovered' : 'not_available',
      deploySources,
    ),
    gitRemoteUrl: makeField(
      'gitRemoteUrl',
      'Git Remote URL',
      data.gitRemoteUrl || (sourceType === 'git' ? sourceLocation : ''),
      data.gitRemoteUrl || sourceType === 'git' ? 'discovered' : 'not_available',
      data.gitRemoteUrl ? ['.git/config'] : sourceType === 'git' ? [sourceLocation] : [],
    ),
    defaultBranch: makeField(
      'defaultBranch',
      'Default Git Branch',
      data.defaultBranch || 'main',
      data.defaultBranch ? 'discovered' : 'inferred',
      data.defaultBranch ? ['.git/HEAD'] : [],
    ),
  };

  // Count classifications across fields + stories
  const allClassifications: DiscoveryClassification[] = [
    ...Object.values(fields).map((f) => f.classification),
    ...stories.map((s) => s.classification),
  ];
  const summaryCounts = {
    discovered: allClassifications.filter((c) => c === 'discovered').length,
    inferred: allClassifications.filter((c) => c === 'inferred').length,
    needsReview: allClassifications.filter((c) => c === 'needs_review').length,
    notAvailable: allClassifications.filter((c) => c === 'not_available').length,
  };

  // 14. Populate Glider WorkflowState (WITHOUT fabricating prior prompts!)
  const populatedWorkflow = createBlankWorkflow(
    projectName,
    sourceType === 'local' ? sourceLocation : '',
  );

  populatedWorkflow.projectSetup = {
    ...populatedWorkflow.projectSetup,
    name: projectName,
    slug: slugify(projectName),
    description: projectDescription,
    goals: '', // Not fabricated — user fills or approves during review
    targetEnvironment: targetEnv,
    localWorkspacePath: sourceType === 'local' ? sourceLocation : '',
  };

  populatedWorkflow.stackArchitecture = {
    ...populatedWorkflow.stackArchitecture,
    mode: 'manual',
    presetId: '',
    frontend: frontendVal,
    frontendLanguage: frontendLang || 'TypeScript',
    styling: stylingVal,
    stateManagement: stateVal,
    backend: backendVal,
    backendLanguage: backendLang || 'TypeScript',
    apiStyle,
    architecturePattern: archPattern,
    databases: detectedDatabases,
    noDatabaseRequired: detectedDatabases.length === 0,
    authentication: authSummary,
    testingStrategy: testingVal,
    deploymentTarget: deployVal,
    architectureNotes: [
      `Reverse-engineered (read-only) from ${sourceLocation} (${data.files.length} files scanned).`,
      modules.length > 0 ? `Modules: ${modules.slice(0, 6).map((m) => m.name).join(', ')}.` : '',
      apiEndpoints.length > 0 ? `Discovered ${apiEndpoints.length} API endpoint(s).` : '',
      databaseEntities.length > 0 ? `Discovered ${databaseEntities.length} DB model/schema(s).` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };

  populatedWorkflow.workspaceGit = {
    ...populatedWorkflow.workspaceGit,
    customPaths: folderStructure.slice(0, 30),
    gitRemoteUrl: fields.gitRemoteUrl.value,
    defaultBranch: fields.defaultBranch.value || 'main',
    gitInitialized: Boolean(data.gitRemoteUrl || data.defaultBranch),
    scaffoldStatus: sourceType === 'local' ? 'scaffolded' : 'not_scaffolded',
  };

  const workItems = stories.map((st) =>
    createWorkItem({
      id: st.id,
      kind: st.kind,
      title: st.title,
      priority: st.priority,
      summary: `[Inferred — Needs Review] ${st.inferredUserStory}\nObserved: ${st.implementedBehavior}`,
      impactedAreas: st.sources.join(', '),
      technicalConstraints: st.missingOrAmbiguous.join(' '),
      acceptanceCriteria: st.acceptanceCriteria.map((text, idx) => ({
        id: `${st.id}-ac-${idx + 1}`,
        text,
        verified: false,
      })),
    }),
  );

  populatedWorkflow.storyFeature = {
    items: workItems,
    activeItemId: workItems[0]?.id || '',
    blockers: [],
  };

  // Explicitly NEVER fabricate prior prompts or verification records
  populatedWorkflow.prompt.generatedPrompt = '';
  populatedWorkflow.prompt.editedPrompt = '';
  populatedWorkflow.prompt.drafts = [];
  populatedWorkflow.verification.records = [];
  populatedWorkflow.verification.latestRecord = undefined;

  return {
    analyzedAt: new Date().toISOString(),
    sourceType,
    sourceLocation,
    hasExistingGliderMetadata: data.hasExistingGliderMetadata,
    filesScannedCount: data.files.length,
    directoriesScannedCount: data.directories.length,
    readOnlyVerified: true,
    summaryCounts,
    fields,
    dependencies: dependencies.slice(0, 120),
    folderStructure,
    modules,
    apiEndpoints: apiEndpoints.slice(0, 80),
    databaseEntities: databaseEntities.slice(0, 40),
    authMechanisms,
    businessRules,
    stories,
    technicalDebt,
    unresolvedQuestions,
    populatedWorkflow,
  };
}

/**
 * Strictly read-only reverse engineering of a local workspace folder.
 */
export async function reverseEngineerLocalWorkspace(rawPath: string): Promise<ReverseEngineeringResult> {
  const check = validateWorkspaceTargetPath(rawPath);
  if (!check.valid || !check.resolved) {
    throw new Error(check.error || 'Invalid local workspace path');
  }
  const stat = await fs.stat(check.resolved).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    throw new Error(`Directory does not exist: ${check.resolved}`);
  }
  const collected = await collectFromDirectoryReadOnly(check.resolved);
  return analyzeCollectedRepo(collected, 'local', check.resolved);
}

/**
 * Strictly read-only reverse engineering of a Git repository URL via shallow clone
 * into an isolated temporary folder that is deleted immediately after inspection.
 */
export async function reverseEngineerGitRepository(rawRepoUrl: string): Promise<ReverseEngineeringResult> {
  const trimmed = rawRepoUrl.trim();
  if (!/^https?:\/\/[^\s'"`;|&$<>]+$/i.test(trimmed)) {
    throw new Error('Only valid https:// or http:// Git repository URLs are supported for read-only discovery.');
  }
  // Block SSRF to link-local / cloud metadata endpoints
  if (/\/\/(169\.254\.|metadata\.google\.internal)/i.test(trimmed)) {
    throw new Error('Refusing to clone from restricted metadata addresses.');
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'glider-rev-'));
  try {
    await execFileAsync('git', ['clone', '--depth', '1', '--single-branch', '--', trimmed, tempDir], {
      timeout: 45_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    const collected = await collectFromDirectoryReadOnly(tempDir);
    // Use repository slug from URL as clean root label
    const urlSlug = trimmed.replace(/\.git$/i, '').split('/').filter(Boolean).pop();
    if (urlSlug) collected.rootLabel = urlSlug;
    return analyzeCollectedRepo(collected, 'git', trimmed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Read-only Git repository inspection failed: ${msg}`);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Strictly read-only reverse engineering from browser-uploaded text file snapshots
 * (enables remote users on a hosted server to inspect a folder on their own PC safely).
 */
export function reverseEngineerSnapshot(
  folderName: string,
  incomingFiles: ReverseEngineeringSnapshotFile[],
): ReverseEngineeringResult {
  const safeFiles: ReverseEngineeringSnapshotFile[] = [];
  const dirSet = new Set<string>();
  let hasExistingGliderMetadata = false;

  for (const item of incomingFiles.slice(0, MAX_FILES_TO_READ)) {
    if (!item || typeof item.relativePath !== 'string' || typeof item.content !== 'string') continue;
    const norm = item.relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!norm || norm.includes('..')) continue;
    if (norm === '.glider/workflow.json') {
      hasExistingGliderMetadata = true;
      continue;
    }
    const parts = norm.split('/');
    if (parts.some((p) => IGNORED_DIRS.has(p) || p === '.glider')) continue;
    const base = parts[parts.length - 1];
    if (!isInspectableFile(base)) continue;
    if (item.content.length > MAX_FILE_BYTES) continue;

    for (let i = 1; i < parts.length; i += 1) {
      dirSet.add(parts.slice(0, i).join('/'));
    }
    safeFiles.push({ relativePath: norm, content: item.content });
  }

  return analyzeCollectedRepo(
    {
      rootLabel: folderName.trim() || 'imported-project',
      files: safeFiles,
      directories: Array.from(dirSet).sort(),
      hasExistingGliderMetadata,
    },
    'snapshot',
    folderName.trim() || 'Local Browser Snapshot',
  );
}
