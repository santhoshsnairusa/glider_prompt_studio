import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import {
  brainstormWithAi,
  checkAiStatus,
  enhanceCodingPrompt,
  optimizePromptWithAi,
  suggestWorkItemDetails,
  type AiOverrideOptions,
} from '../services/aiService.js';

export const aiRouter = Router();

function extractOverride(body: Record<string, unknown> | undefined): AiOverrideOptions | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const endpointUrl = typeof body.endpointUrl === 'string' && body.endpointUrl.trim() ? body.endpointUrl.trim() : undefined;
  const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : undefined;
  const provider = typeof body.provider === 'string' && body.provider.trim() ? body.provider.trim() : undefined;
  const apiKey = typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : undefined;
  if (!endpointUrl && !model && !provider && !apiKey) return undefined;
  return { endpointUrl, model, provider, apiKey };
}

// Public-safe live status probe (mirrors /api/health — never exposes API keys)
aiRouter.get('/status', async (req, res) => {
  try {
    const force = req.query.force === 'true' || req.query.force === '1';
    const status = await checkAiStatus({ force });
    return res.json(status);
  } catch (err) {
    return res.status(500).json({
      connected: false,
      iconStatus: 'orange',
      reason: err instanceof Error ? err.message : 'Failed to check AI status',
    });
  }
});

// Force live verification against server Ollama or optional user-supplied local endpoint/model
aiRouter.post('/verify', async (req, res) => {
  try {
    const override = extractOverride(req.body as Record<string, unknown> | undefined);
    const status = await checkAiStatus({ ...(override || {}), force: true });
    return res.json(status);
  } catch (err) {
    return res.status(400).json({
      connected: false,
      iconStatus: 'orange',
      reason: err instanceof Error ? err.message : 'Failed to verify AI connection',
    });
  }
});

// All AI generation endpoints require authentication
aiRouter.use(requireAuth);

aiRouter.post('/enhance-prompt', async (req: AuthenticatedRequest, res) => {
  try {
    const { prompt, projectName, style, stackSummary, customGoal } = req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required.' });
    }
    const result = await enhanceCodingPrompt({
      prompt,
      projectName: typeof projectName === 'string' ? projectName : undefined,
      style: typeof style === 'string' ? style : undefined,
      stackSummary: typeof stackSummary === 'string' ? stackSummary : undefined,
      customGoal: typeof customGoal === 'string' ? customGoal : undefined,
      override: extractOverride(req.body),
    });
    return res.json({
      enhancedPrompt: result.content,
      model: result.model,
      provider: result.provider,
      usage: result.usage,
      durationMs: result.durationMs,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to enhance prompt with AI',
    });
  }
});

aiRouter.post('/optimize-prompt', async (req: AuthenticatedRequest, res) => {
  try {
    const { prompt, strategy = 'balanced', targetModel } = req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required.' });
    }
    const safeStrategy =
      strategy === 'conservative' || strategy === 'aggressive' ? strategy : 'balanced';
    const result = await optimizePromptWithAi({
      prompt,
      strategy: safeStrategy,
      targetModel: typeof targetModel === 'string' ? targetModel : undefined,
      override: extractOverride(req.body),
    });
    return res.json({
      optimizedPrompt: result.content,
      model: result.model,
      provider: result.provider,
      usage: result.usage,
      durationMs: result.durationMs,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to optimize prompt with AI',
    });
  }
});

aiRouter.post('/suggest-story', async (req: AuthenticatedRequest, res) => {
  try {
    const { kind = 'story', title = '', summary = '', projectName, stackSummary, existingCriteria } = req.body || {};
    if (!String(title).trim() && !String(summary).trim()) {
      return res.status(400).json({ error: 'Provide a title or description before requesting AI suggestions.' });
    }
    const safeKind = kind === 'feature' || kind === 'bugfix' ? kind : 'story';
    const result = await suggestWorkItemDetails({
      kind: safeKind,
      title: String(title || ''),
      summary: String(summary || ''),
      projectName: typeof projectName === 'string' ? projectName : undefined,
      stackSummary: typeof stackSummary === 'string' ? stackSummary : undefined,
      existingCriteria: Array.isArray(existingCriteria) ? existingCriteria.map(String) : undefined,
      override: extractOverride(req.body),
    });
    return res.json(result);
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to generate story suggestions with AI',
    });
  }
});

aiRouter.post('/brainstorm', async (req: AuthenticatedRequest, res) => {
  try {
    const { title = '', notes = '', projectName, stackSummary } = req.body || {};
    if (!String(title).trim() && !String(notes).trim()) {
      return res.status(400).json({ error: 'Provide an idea title or notes to brainstorm.' });
    }
    const result = await brainstormWithAi({
      title: String(title || 'Untitled Idea'),
      notes: String(notes || ''),
      projectName: typeof projectName === 'string' ? projectName : undefined,
      stackSummary: typeof stackSummary === 'string' ? stackSummary : undefined,
      override: extractOverride(req.body),
    });
    return res.json(result);
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to brainstorm with AI',
    });
  }
});
