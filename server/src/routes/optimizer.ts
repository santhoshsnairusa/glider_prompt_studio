import { Router } from 'express';
import {
  getTargetAiModel,
  type OptimizationStrategy,
  type PromptOptimizationVersion,
  type StandalonePromptSession,
  type TargetAiModelId,
} from '@glider/shared';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { promptSessionStore } from '../storage/promptSessionStore.js';

export const optimizerRouter = Router();

optimizerRouter.use(requireAuth);

const VALID_STRATEGIES: OptimizationStrategy[] = ['conservative', 'balanced', 'aggressive'];

// List authenticated user's standalone prompt optimization sessions
optimizerRouter.get('/sessions', async (req: AuthenticatedRequest, res) => {
  try {
    const sessions = await promptSessionStore.listForUser(req.user!.id);
    return res.json({ sessions });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load optimization history' });
  }
});

// Create a new standalone prompt optimization session or append a new version (original prompt stays immutable)
optimizerRouter.post('/sessions', async (req: AuthenticatedRequest, res) => {
  try {
    const {
      sessionId,
      title,
      sourceType = 'paste',
      sourceLabel,
      projectId,
      projectName,
      originalPrompt,
      optimizedPrompt,
      strategy = 'balanced',
      targetModel = 'gpt-4o',
      originalTokens = 0,
      optimizedTokens = 0,
      tokensSaved = 0,
      reductionPct = 0,
      estimatedCostSavingsUsd = null,
      acceptedSuggestionIds = [],
      rejectedSuggestionIds = [],
      notes,
    } = req.body || {};

    if (typeof originalPrompt !== 'string' || !originalPrompt.trim()) {
      return res.status(400).json({ error: 'originalPrompt is required.' });
    }
    if (typeof optimizedPrompt !== 'string' || !optimizedPrompt.trim()) {
      return res.status(400).json({ error: 'optimizedPrompt is required.' });
    }

    const safeStrategy: OptimizationStrategy = VALID_STRATEGIES.includes(strategy) ? strategy : 'balanced';
    const safeModel: TargetAiModelId = getTargetAiModel(targetModel).id;
    const now = new Date().toISOString();

    if (typeof sessionId === 'string' && sessionId.trim()) {
      const existingList = await promptSessionStore.listForUser(req.user!.id);
      const existing = existingList.find((s) => s.id === sessionId.trim());
      if (existing) {
        const nextVersionNumber =
          existing.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
        const version: PromptOptimizationVersion = {
          versionNumber: nextVersionNumber,
          optimizedPrompt,
          strategy: safeStrategy,
          targetModel: safeModel,
          originalTokens: Number(originalTokens) || 0,
          optimizedTokens: Number(optimizedTokens) || 0,
          tokensSaved: Number(tokensSaved) || 0,
          reductionPct: Number(reductionPct) || 0,
          estimatedCostSavingsUsd:
            typeof estimatedCostSavingsUsd === 'number' ? estimatedCostSavingsUsd : null,
          acceptedSuggestionIds: Array.isArray(acceptedSuggestionIds) ? acceptedSuggestionIds.map(String) : [],
          rejectedSuggestionIds: Array.isArray(rejectedSuggestionIds) ? rejectedSuggestionIds.map(String) : [],
          notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
          createdAt: now,
        };
        const updated = await promptSessionStore.appendVersion(existing.id, req.user!.id, version, {
          title: typeof title === 'string' ? title : undefined,
          projectId: typeof projectId === 'string' ? projectId : undefined,
          projectName: typeof projectName === 'string' ? projectName : undefined,
        });
        if (updated) {
          return res.status(200).json({ session: updated });
        }
      }
    }

    const cleanTitle =
      typeof title === 'string' && title.trim()
        ? title.trim()
        : `Prompt Optimization ${new Date().toLocaleDateString()}`;

    const initialVersion: PromptOptimizationVersion = {
      versionNumber: 1,
      optimizedPrompt,
      strategy: safeStrategy,
      targetModel: safeModel,
      originalTokens: Number(originalTokens) || 0,
      optimizedTokens: Number(optimizedTokens) || 0,
      tokensSaved: Number(tokensSaved) || 0,
      reductionPct: Number(reductionPct) || 0,
      estimatedCostSavingsUsd:
        typeof estimatedCostSavingsUsd === 'number' ? estimatedCostSavingsUsd : null,
      acceptedSuggestionIds: Array.isArray(acceptedSuggestionIds) ? acceptedSuggestionIds.map(String) : [],
      rejectedSuggestionIds: Array.isArray(rejectedSuggestionIds) ? rejectedSuggestionIds.map(String) : [],
      notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
      createdAt: now,
    };

    const newSession: StandalonePromptSession = {
      id: `opt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ownerUserId: req.user!.id,
      title: cleanTitle,
      sourceType: sourceType === 'file' || sourceType === 'project_prompt' ? sourceType : 'paste',
      sourceLabel: typeof sourceLabel === 'string' ? sourceLabel : undefined,
      projectId: typeof projectId === 'string' && projectId.trim() ? projectId.trim() : undefined,
      projectName: typeof projectName === 'string' && projectName.trim() ? projectName.trim() : undefined,
      originalPrompt,
      targetModel: safeModel,
      strategy: safeStrategy,
      versions: [initialVersion],
      createdAt: now,
      updatedAt: now,
    };

    const created = await promptSessionStore.createSession(newSession);
    return res.status(201).json({ session: created });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save optimization session' });
  }
});

// Delete a saved optimization session (strictly owner only)
optimizerRouter.delete('/sessions/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const deleted = await promptSessionStore.deleteForUser(id, req.user!.id);
    if (!deleted) return res.status(404).json({ error: 'Optimization session not found' });
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete session' });
  }
});
