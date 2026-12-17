import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  buildFolderStructure,
  buildProjectArtifactFiles,
  type ExtraLocalExportFile,
  type ProjectWorkspace,
  type ScaffoldLog,
  type WorkflowState,
} from '@glider/shared';

const execFileAsync = promisify(execFile);

export function validateWorkspaceTargetPath(rawPath: string): { valid: boolean; resolved?: string; error?: string } {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    return { valid: false, error: 'Local workspace path is empty. Set it in Project setup first.' };
  }
  const resolved = path.resolve(trimmed);
  const parsed = path.parse(resolved);
  if (resolved === parsed.root) {
    return { valid: false, error: 'Refusing to scaffold directly into a filesystem drive root.' };
  }
  return { valid: true, resolved };
}

export async function scaffoldLocalWorkspace(
  workflow: WorkflowState,
  options: { dryRun?: boolean; overwrite?: boolean } = {},
): Promise<ScaffoldLog> {
  const { dryRun = false, overwrite = false } = options;
  const check = validateWorkspaceTargetPath(workflow.projectSetup.localWorkspacePath);

  if (!check.valid || !check.resolved) {
    return {
      scaffoldedAt: new Date().toISOString(),
      targetPath: workflow.projectSetup.localWorkspacePath,
      createdPaths: [],
      skippedPaths: [],
      errors: [check.error || 'Invalid local workspace path'],
    };
  }

  const rootDir = check.resolved;
  const items = buildFolderStructure(workflow);
  const createdPaths: string[] = [];
  const skippedPaths: string[] = [];
  const errors: string[] = [];

  try {
    if (!dryRun) {
      await fs.mkdir(rootDir, { recursive: true });
    }
  } catch (err) {
    errors.push(`Could not create root folder ${rootDir}: ${err instanceof Error ? err.message : String(err)}`);
    return {
      scaffoldedAt: new Date().toISOString(),
      targetPath: rootDir,
      createdPaths,
      skippedPaths,
      errors,
    };
  }

  for (const item of items) {
    const safeRel = item.path.replace(/^[/\\]+/, '');
    const fullTarget = path.resolve(rootDir, safeRel);
    // Ensure target stays inside rootDir
    if (!fullTarget.startsWith(rootDir + path.sep) && fullTarget !== rootDir) {
      errors.push(`Blocked unsafe relative path: ${item.path}`);
      continue;
    }

    try {
      let exists = false;
      try {
        await fs.access(fullTarget);
        exists = true;
      } catch {
        exists = false;
      }

      if (item.kind === 'dir') {
        if (exists) {
          skippedPaths.push(`${item.path}/`);
        } else {
          if (!dryRun) {
            await fs.mkdir(fullTarget, { recursive: true });
          }
          createdPaths.push(`${item.path}/`);
        }
      } else {
        if (exists && !overwrite) {
          skippedPaths.push(item.path);
        } else {
          if (!dryRun) {
            await fs.mkdir(path.dirname(fullTarget), { recursive: true });
            await fs.writeFile(fullTarget, item.content ?? '', 'utf8');
          }
          createdPaths.push(item.path);
        }
      }
    } catch (err) {
      errors.push(`${item.path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return {
    scaffoldedAt: new Date().toISOString(),
    targetPath: rootDir,
    createdPaths,
    skippedPaths,
    errors,
  };
}

export async function initializeLocalGit(
  rawPath: string,
  defaultBranch = 'main',
): Promise<{ ok: boolean; output: string; error?: string }> {
  const check = validateWorkspaceTargetPath(rawPath);
  if (!check.valid || !check.resolved) {
    return { ok: false, output: '', error: check.error };
  }

  const branch = defaultBranch.trim() || 'main';
  try {
    await fs.mkdir(check.resolved, { recursive: true });
    const { stdout, stderr } = await execFileAsync('git', ['init', '-b', branch], {
      cwd: check.resolved,
      timeout: 15000,
    });
    return {
      ok: true,
      output: [stdout, stderr].filter(Boolean).join('\n').trim() || `Initialized git repository on branch ${branch}`,
    };
  } catch (err) {
    return {
      ok: false,
      output: '',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface LocalArtifactSyncResult {
  synced: boolean;
  targetPath: string;
  writtenPaths: string[];
  errors: string[];
  syncedAt: string;
}

/**
 * Writes all GliderPromptStudio project artifacts (.glider/workflow.json,
 * project-spec.md, prompts, drafts, verification log, and exports) into the
 * user's chosen local project folder on their machine (localhost mode).
 */
export async function syncProjectArtifactsToLocalDir(
  project: ProjectWorkspace,
  options: {
    onlyIfDirExists?: boolean;
    extraExports?: ExtraLocalExportFile[];
  } = {},
): Promise<LocalArtifactSyncResult> {
  const { onlyIfDirExists = false, extraExports = [] } = options;
  const rawPath = project.workflow.projectSetup.localWorkspacePath || '';
  const check = validateWorkspaceTargetPath(rawPath);
  const syncedAt = new Date().toISOString();

  if (!check.valid || !check.resolved) {
    return {
      synced: false,
      targetPath: rawPath,
      writtenPaths: [],
      errors: onlyIfDirExists ? [] : [check.error || 'Invalid local workspace path'],
      syncedAt,
    };
  }

  const rootDir = check.resolved;
  if (onlyIfDirExists) {
    try {
      const stat = await fs.stat(rootDir);
      if (!stat.isDirectory()) {
        return { synced: false, targetPath: rootDir, writtenPaths: [], errors: [], syncedAt };
      }
    } catch {
      return { synced: false, targetPath: rootDir, writtenPaths: [], errors: [], syncedAt };
    }
  } else {
    try {
      await fs.mkdir(rootDir, { recursive: true });
    } catch (err) {
      return {
        synced: false,
        targetPath: rootDir,
        writtenPaths: [],
        errors: [`Could not create directory ${rootDir}: ${err instanceof Error ? err.message : String(err)}`],
        syncedAt,
      };
    }
  }

  const artifactFiles = buildProjectArtifactFiles(project, extraExports);
  const writtenPaths: string[] = [];
  const errors: string[] = [];

  for (const file of artifactFiles) {
    const safeRel = file.relativePath.replace(/^[/\\]+/, '');
    const fullTarget = path.resolve(rootDir, safeRel);
    if (!fullTarget.startsWith(rootDir + path.sep) && fullTarget !== rootDir) {
      errors.push(`Blocked unsafe relative path: ${file.relativePath}`);
      continue;
    }

    try {
      await fs.mkdir(path.dirname(fullTarget), { recursive: true });
      await fs.writeFile(fullTarget, file.content, 'utf8');
      writtenPaths.push(file.relativePath);
    } catch (err) {
      errors.push(`${file.relativePath}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return {
    synced: errors.length === 0 && writtenPaths.length > 0,
    targetPath: rootDir,
    writtenPaths,
    errors,
    syncedAt,
  };
}
