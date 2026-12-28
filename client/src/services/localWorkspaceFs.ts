import {
  buildFolderStructure,
  buildProjectArtifactFiles,
  type ExtraLocalExportFile,
  type ProjectWorkspace,
  type ReverseEngineeringSnapshotFile,
  type ScaffoldLog,
  type WorkflowState,
} from '@glider/shared';

interface BrowserFileWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface BrowserFileHandle {
  kind: 'file';
  name: string;
  createWritable: () => Promise<BrowserFileWritable>;
  getFile?: () => Promise<File>;
}

export interface BrowserDirectoryHandle {
  kind: 'directory';
  name: string;
  getDirectoryHandle: (name: string, options?: { create?: boolean }) => Promise<BrowserDirectoryHandle>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<BrowserFileHandle>;
  values?: () => AsyncIterable<BrowserDirectoryHandle | BrowserFileHandle>;
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

type ShowDirectoryPickerFn = (options?: {
  id?: string;
  mode?: 'read' | 'readwrite';
  startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
}) => Promise<BrowserDirectoryHandle>;

export interface LocalFolderBinding {
  projectId: string;
  folderName: string;
  handle: BrowserDirectoryHandle;
  connectedAt: string;
}

export interface LocalSyncSummary {
  synced: boolean;
  targetLabel: string;
  writtenPaths: string[];
  errors: string[];
  syncedAt: string;
}

const DB_NAME = 'glider_prompt_studio_local_folders';
const STORE_NAME = 'project_folder_handles';
const DB_VERSION = 1;

export function isBrowserDirectoryPickerSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'projectId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local folder database'));
  });
}

export async function saveLocalFolderBinding(binding: LocalFolderBinding): Promise<void> {
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(binding);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store folder handle'));
  });
  db.close();
}

export async function getLocalFolderBinding(projectId: string): Promise<LocalFolderBinding | null> {
  try {
    const db = await openHandleDb();
    const record = await new Promise<LocalFolderBinding | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(projectId);
      req.onsuccess = () => resolve((req.result as LocalFolderBinding | undefined) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function removeLocalFolderBinding(projectId: string): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage cleanup errors
  }
}

export async function pickLocalProjectFolder(projectId?: string): Promise<LocalFolderBinding | null> {
  if (!isBrowserDirectoryPickerSupported()) {
    throw new Error(
      'Direct browser folder access requires Chrome, Edge, or Brave. Use localhost Browse or copy/download files on this browser.',
    );
  }
  const picker = (window as unknown as { showDirectoryPicker: ShowDirectoryPickerFn }).showDirectoryPicker;
  try {
    const handle = await picker({
      id: 'glider-project-workspace',
      mode: 'readwrite',
    });
    const binding: LocalFolderBinding = {
      projectId: projectId || '__pending__',
      folderName: handle.name,
      handle,
      connectedAt: new Date().toISOString(),
    };
    if (projectId) {
      await saveLocalFolderBinding(binding);
    }
    return binding;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

export async function ensureDirectoryWritePermission(
  handle: BrowserDirectoryHandle,
  requestIfNeeded: boolean,
): Promise<boolean> {
  try {
    if (handle.queryPermission) {
      const state = await handle.queryPermission({ mode: 'readwrite' });
      if (state === 'granted') return true;
    }
    if (requestIfNeeded && handle.requestPermission) {
      const next = await handle.requestPermission({ mode: 'readwrite' });
      return next === 'granted';
    }
    return !handle.queryPermission;
  } catch {
    return false;
  }
}

function splitSafeRelativeSegments(rawRel: string): string[] | null {
  const normalized = rawRel.replace(/^[/\\]+/, '').replace(/\\/g, '/');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.some((p) => p === '.' || p === '..')) return null;
  return parts;
}

async function directoryExists(root: BrowserDirectoryHandle, segments: string[]): Promise<boolean> {
  let dir = root;
  for (const seg of segments) {
    try {
      dir = await dir.getDirectoryHandle(seg, { create: false });
    } catch {
      return false;
    }
  }
  return true;
}

async function fileExists(root: BrowserDirectoryHandle, segments: string[]): Promise<boolean> {
  const dirSegments = segments.slice(0, -1);
  const fileName = segments[segments.length - 1];
  let dir = root;
  for (const seg of dirSegments) {
    try {
      dir = await dir.getDirectoryHandle(seg, { create: false });
    } catch {
      return false;
    }
  }
  try {
    await dir.getFileHandle(fileName, { create: false });
    return true;
  } catch {
    return false;
  }
}

async function ensureNestedDirectory(
  root: BrowserDirectoryHandle,
  segments: string[],
): Promise<BrowserDirectoryHandle> {
  let dir = root;
  for (const seg of segments) {
    dir = await dir.getDirectoryHandle(seg, { create: true });
  }
  return dir;
}

async function writeRelativeFile(
  root: BrowserDirectoryHandle,
  relativePath: string,
  content: string,
): Promise<void> {
  const segments = splitSafeRelativeSegments(relativePath);
  if (!segments) throw new Error(`Blocked unsafe relative path: ${relativePath}`);
  const dirSegments = segments.slice(0, -1);
  const fileName = segments[segments.length - 1];
  const dir = dirSegments.length > 0 ? await ensureNestedDirectory(root, dirSegments) : root;
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

/**
 * Scaffolds the full project folder structure directly into the user's chosen
 * local directory on their own machine using the browser File System Access API.
 */
export async function scaffoldToBrowserDirectory(
  handle: BrowserDirectoryHandle,
  workflow: WorkflowState,
  options: { dryRun?: boolean; overwrite?: boolean } = {},
): Promise<ScaffoldLog> {
  const { dryRun = false, overwrite = false } = options;
  const permitted = await ensureDirectoryWritePermission(handle, !dryRun);
  const targetLabel = workflow.projectSetup.localWorkspacePath?.trim() || handle.name;

  if (!permitted) {
    return {
      scaffoldedAt: new Date().toISOString(),
      targetPath: targetLabel,
      createdPaths: [],
      skippedPaths: [],
      errors: [`Write permission was not granted for local folder "${handle.name}".`],
    };
  }

  const items = buildFolderStructure(workflow);
  const createdPaths: string[] = [];
  const skippedPaths: string[] = [];
  const errors: string[] = [];

  for (const item of items) {
    const segments = splitSafeRelativeSegments(item.path);
    if (!segments) {
      errors.push(`Blocked unsafe relative path: ${item.path}`);
      continue;
    }

    try {
      if (item.kind === 'dir') {
        const exists = await directoryExists(handle, segments);
        if (exists) {
          skippedPaths.push(`${item.path}/`);
        } else {
          if (!dryRun) {
            await ensureNestedDirectory(handle, segments);
          }
          createdPaths.push(`${item.path}/`);
        }
      } else {
        const exists = await fileExists(handle, segments);
        if (exists && !overwrite) {
          skippedPaths.push(item.path);
        } else {
          if (!dryRun) {
            await writeRelativeFile(handle, item.path, item.content ?? '');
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
    targetPath: targetLabel,
    createdPaths,
    skippedPaths,
    errors,
  };
}

/**
 * Syncs all GliderPromptStudio project files (.glider/workflow.json, project-spec.md,
 * prompts, drafts, verification logs, and exports) directly into the user's chosen
 * local folder on their own machine.
 */
export async function syncArtifactsToBrowserDirectory(
  handle: BrowserDirectoryHandle,
  project: ProjectWorkspace,
  options: {
    requestPermission?: boolean;
    extraExports?: ExtraLocalExportFile[];
  } = {},
): Promise<LocalSyncSummary> {
  const { requestPermission = false, extraExports = [] } = options;
  const syncedAt = new Date().toISOString();
  const targetLabel = project.workflow.projectSetup.localWorkspacePath?.trim() || handle.name;

  const permitted = await ensureDirectoryWritePermission(handle, requestPermission);
  if (!permitted) {
    return {
      synced: false,
      targetLabel,
      writtenPaths: [],
      errors: requestPermission
        ? [`Write permission was not granted for local folder "${handle.name}".`]
        : [],
      syncedAt,
    };
  }

  const files = buildProjectArtifactFiles(project, extraExports);
  const writtenPaths: string[] = [];
  const errors: string[] = [];

  for (const file of files) {
    try {
      await writeRelativeFile(handle, file.relativePath, file.content);
      writtenPaths.push(file.relativePath);
    } catch (err) {
      errors.push(`${file.relativePath}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return {
    synced: errors.length === 0 && writtenPaths.length > 0,
    targetLabel,
    writtenPaths,
    errors,
    syncedAt,
  };
}

const READONLY_IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  'coverage',
  'target',
  'vendor',
  '__pycache__',
  '.venv',
]);

const READONLY_ALLOWED_EXTS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.py', '.go', '.rs', '.java',
  '.kt', '.cs', '.rb', '.php', '.sql', '.prisma', '.graphql', '.yml', '.yaml', '.toml', '.xml', '.html', '.css',
]);

function isSafeReadOnlyFile(name: string): boolean {
  const lower = name.toLowerCase();
  if (/^\.env($|\.)/i.test(lower) && !lower.endsWith('.example')) return false;
  if (/\.(pem|key|p12|pfx)$/i.test(lower)) return false;
  if (['dockerfile', 'makefile', 'go.mod', 'cargo.toml', 'requirements.txt', 'pyproject.toml', 'pom.xml'].includes(lower)) {
    return true;
  }
  const dot = lower.lastIndexOf('.');
  return dot >= 0 && READONLY_ALLOWED_EXTS.has(lower.slice(dot));
}

export async function pickReadOnlyLocalFolder(): Promise<BrowserDirectoryHandle | null> {
  if (!isBrowserDirectoryPickerSupported()) {
    throw new Error('Browser folder picker requires Chrome, Edge, or Brave.');
  }
  const picker = (window as unknown as { showDirectoryPicker: ShowDirectoryPickerFn }).showDirectoryPicker;
  try {
    return await picker({ id: 'glider-readonly-discovery', mode: 'read' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
}

export async function checkBrowserFolderForGliderWorkflow(
  handle: BrowserDirectoryHandle,
): Promise<{ hasGliderMetadata: boolean; workflow?: WorkflowState }> {
  try {
    const gliderDir = await handle.getDirectoryHandle('.glider', { create: false });
    const wfFile = await gliderDir.getFileHandle('workflow.json', { create: false });
    if (!wfFile.getFile) return { hasGliderMetadata: false };
    const file = await wfFile.getFile();
    const raw = await file.text();
    const parsed = JSON.parse(raw) as { workflow?: WorkflowState };
    const wf = parsed?.workflow || (parsed as unknown as WorkflowState);
    if (wf && wf.projectSetup && wf.stackArchitecture) {
      return { hasGliderMetadata: true, workflow: wf };
    }
  } catch {
    // Missing .glider/workflow.json
  }
  return { hasGliderMetadata: false };
}

/**
 * Strictly read-only directory snapshot collector for browser-based Reverse Engineering.
 * Never writes, modifies, or executes any file in the selected local folder.
 */
export async function readBrowserFolderSnapshot(
  handle: BrowserDirectoryHandle,
  maxFiles = 140,
): Promise<ReverseEngineeringSnapshotFile[]> {
  const collected: ReverseEngineeringSnapshotFile[] = [];

  async function walk(dir: BrowserDirectoryHandle, prefix: string, depth: number): Promise<void> {
    if (depth > 5 || collected.length >= maxFiles || !dir.values) return;
    for await (const entry of dir.values()) {
      if (collected.length >= maxFiles) break;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.kind === 'directory') {
        if (READONLY_IGNORED_DIRS.has(entry.name) || entry.name === '.glider') continue;
        await walk(entry, rel, depth + 1);
      } else if (entry.kind === 'file' && isSafeReadOnlyFile(entry.name) && entry.getFile) {
        try {
          const file = await entry.getFile();
          if (file.size > 64 * 1024) continue;
          const text = await file.text();
          if (text.includes('\u0000')) continue;
          collected.push({ relativePath: rel, content: text });
        } catch {
          // skip unreadable file
        }
      }
    }
  }

  await walk(handle, '', 0);
  return collected;
}
