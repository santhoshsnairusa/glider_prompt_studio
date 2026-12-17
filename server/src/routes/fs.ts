import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { isLocalClientRequest, requireLocalClient } from '../middleware/localOnlyMiddleware.js';

export const fsRouter = Router();

fsRouter.use(requireAuth);

// Report whether server-side local filesystem access is available for this session (localhost only)
fsRouter.get('/capabilities', (req, res) => {
  res.json({
    serverLocalFsAvailable: isLocalClientRequest(req),
  });
});

async function getAvailableDrives(): Promise<string[]> {
  if (process.platform !== 'win32') {
    return ['/'];
  }
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const checks = await Promise.all(
    letters.map(async (letter) => {
      const root = `${letter}:\\`;
      try {
        await fs.access(root);
        return root;
      } catch {
        return null;
      }
    }),
  );
  return checks.filter((d): d is string => Boolean(d));
}

function buildBreadcrumbs(resolvedPath: string): { label: string; path: string }[] {
  const parsed = path.parse(resolvedPath);
  const root = parsed.root;
  const rel = resolvedPath.slice(root.length);
  const parts = rel.split(path.sep).filter(Boolean);

  const crumbs: { label: string; path: string }[] = [{ label: root, path: root }];
  let current = root;
  for (const part of parts) {
    current = path.join(current, part);
    crumbs.push({ label: part, path: current });
  }
  return crumbs;
}

async function resolveStartingPath(rawPath?: string): Promise<string> {
  const candidates: string[] = [];
  if (rawPath && rawPath.trim()) {
    const resolved = path.resolve(rawPath.trim());
    candidates.push(resolved);
    // Walk up if the typed project subfolder doesn't exist yet
    let parent = path.dirname(resolved);
    for (let i = 0; i < 4 && parent && parent !== resolved; i += 1) {
      candidates.push(parent);
      const next = path.dirname(parent);
      if (next === parent) break;
      parent = next;
    }
  }
  candidates.push(path.resolve(process.cwd(), '..'));
  candidates.push(os.homedir());

  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isDirectory()) return candidate;
    } catch {
      // try next fallback
    }
  }
  return os.homedir();
}

async function getQuickPaths(): Promise<{ label: string; path: string }[]> {
  const home = os.homedir();
  const candidates = [
    { label: 'Workspace Parent', path: path.resolve(process.cwd(), '..') },
    { label: 'Home', path: home },
    { label: 'Documents', path: path.join(home, 'Documents') },
    { label: 'Desktop', path: path.join(home, 'Desktop') },
  ];

  const unique = new Map<string, { label: string; path: string }>();
  for (const c of candidates) {
    try {
      const stat = await fs.stat(c.path);
      if (stat.isDirectory() && !unique.has(c.path.toLowerCase())) {
        unique.set(c.path.toLowerCase(), c);
      }
    } catch {
      // ignore missing standard folders
    }
  }
  return Array.from(unique.values());
}

// Browse directories on the local machine (localhost only)
fsRouter.get('/browse', requireLocalClient, async (req, res) => {
  try {
    const requested = typeof req.query.path === 'string' ? req.query.path : '';
    const currentPath = await resolveStartingPath(requested);
    const parsed = path.parse(currentPath);
    const parentPath = currentPath === parsed.root ? null : path.dirname(currentPath);

    const [drives, quickPaths, entries] = await Promise.all([
      getAvailableDrives(),
      getQuickPaths(),
      fs.readdir(currentPath, { withFileTypes: true }).catch(() => []),
    ]);

    const directories = entries
      .filter((entry) => {
        if (!entry.isDirectory()) return false;
        // Hide noisy Windows system metadata directories
        if (entry.name === '$Recycle.Bin' || entry.name === 'System Volume Information') return false;
        return true;
      })
      .map((entry) => ({
        name: entry.name,
        path: path.join(currentPath, entry.name),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    return res.json({
      currentPath,
      parentPath,
      breadcrumbs: buildBreadcrumbs(currentPath),
      drives,
      quickPaths,
      directories,
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to browse directory' });
  }
});

// Create a new subfolder inside an existing directory (localhost only)
fsRouter.post('/mkdir', requireLocalClient, async (req, res) => {
  try {
    const parentPath = typeof req.body?.parentPath === 'string' ? req.body.parentPath.trim() : '';
    const folderName = typeof req.body?.folderName === 'string' ? req.body.folderName.trim() : '';

    if (!parentPath) {
      return res.status(400).json({ error: 'Parent directory path is required' });
    }
    if (!folderName || /[<>:"/\\|?*]/.test(folderName) || folderName === '.' || folderName === '..') {
      return res.status(400).json({ error: 'Invalid folder name. Avoid path separators or special characters.' });
    }

    const resolvedParent = path.resolve(parentPath);
    const parentStat = await fs.stat(resolvedParent).catch(() => null);
    if (!parentStat || !parentStat.isDirectory()) {
      return res.status(400).json({ error: 'Parent directory does not exist' });
    }

    const targetPath = path.join(resolvedParent, folderName);
    await fs.mkdir(targetPath, { recursive: true });
    return res.status(201).json({ createdPath: targetPath });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create folder' });
  }
});
