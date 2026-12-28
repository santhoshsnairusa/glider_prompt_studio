import { Router } from 'express';
import type { ReverseEngineeringSnapshotFile } from '@glider/shared';
import { requireAuth } from '../middleware/authMiddleware.js';
import { isLocalClientRequest, requireLocalClient } from '../middleware/localOnlyMiddleware.js';
import {
  checkLocalGliderMetadata,
  reverseEngineerGitRepository,
  reverseEngineerLocalWorkspace,
  reverseEngineerSnapshot,
} from '../services/reverseEngineeringService.js';

export const discoveryRouter = Router();

discoveryRouter.use(requireAuth);

// Check whether a local folder already contains Glider metadata (.glider/workflow.json)
discoveryRouter.post('/check-local', requireLocalClient, async (req, res) => {
  try {
    const localPath = typeof req.body?.localPath === 'string' ? req.body.localPath.trim() : '';
    const authorized = Boolean(req.body?.authorized);
    if (!authorized) {
      return res.status(400).json({
        error: 'Explicit local workspace authorization is required before inspecting a local folder.',
      });
    }
    if (!localPath) {
      return res.status(400).json({ error: 'Local workspace path is required.' });
    }
    const result = await checkLocalGliderMetadata(localPath);
    if (!result.exists) {
      return res.status(404).json({ error: result.error || 'Directory not found', result });
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to inspect local folder' });
  }
});

// Perform strictly read-only reverse engineering discovery
discoveryRouter.post('/analyze', async (req, res) => {
  try {
    const sourceType = req.body?.sourceType as 'local' | 'git' | 'snapshot' | undefined;

    if (sourceType === 'local') {
      if (!isLocalClientRequest(req)) {
        return res.status(403).json({
          code: 'LOCAL_MACHINE_ONLY',
          error:
            'Direct server-side folder inspection is disabled for remote sessions. Select your local folder directly in the browser.',
        });
      }
      const authorized = Boolean(req.body?.authorized);
      if (!authorized) {
        return res.status(400).json({
          error: 'Explicit local workspace read-only authorization is required.',
        });
      }
      const localPath = typeof req.body?.localPath === 'string' ? req.body.localPath.trim() : '';
      if (!localPath) return res.status(400).json({ error: 'localPath is required.' });
      const result = await reverseEngineerLocalWorkspace(localPath);
      return res.json({ result });
    }

    if (sourceType === 'git') {
      const repoUrl = typeof req.body?.repoUrl === 'string' ? req.body.repoUrl.trim() : '';
      if (!repoUrl) return res.status(400).json({ error: 'repoUrl is required.' });
      const result = await reverseEngineerGitRepository(repoUrl);
      return res.json({ result });
    }

    if (sourceType === 'snapshot') {
      const folderName = typeof req.body?.folderName === 'string' ? req.body.folderName.trim() : 'imported-project';
      const files = Array.isArray(req.body?.files) ? (req.body.files as ReverseEngineeringSnapshotFile[]) : [];
      if (files.length === 0) {
        return res.status(400).json({ error: 'At least one readable source or configuration file is required.' });
      }
      const result = reverseEngineerSnapshot(folderName, files);
      return res.json({ result });
    }

    return res.status(400).json({ error: 'sourceType must be "local", "git", or "snapshot".' });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Reverse engineering discovery failed' });
  }
});
