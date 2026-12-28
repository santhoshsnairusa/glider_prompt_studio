import { Router } from 'express';
import { isValidStackCatalogCategory } from '@glider/shared';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { settingsStore } from '../storage/settingsStore.js';

export const settingsRouter = Router();

settingsRouter.use(requireAuth);

// Get per-user stack & architecture catalog (predefined + user's custom items)
settingsRouter.get('/catalog', async (req: AuthenticatedRequest, res) => {
  try {
    const data = await settingsStore.getCatalog(req.user!.id);
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load catalog settings' });
  }
});

// Add a new custom item to this user's stack/architecture list
settingsRouter.post('/catalog/items', async (req: AuthenticatedRequest, res) => {
  try {
    const category = String(req.body?.category || '');
    const value = String(req.body?.value || '').trim();
    if (!isValidStackCatalogCategory(category)) {
      return res.status(400).json({ error: `Invalid catalog category: ${category}` });
    }
    if (!value) {
      return res.status(400).json({ error: 'Item value cannot be empty' });
    }
    if (value.length > 100) {
      return res.status(400).json({ error: 'Item value must be 100 characters or fewer' });
    }

    const result = await settingsStore.addItem(req.user!.id, category, value);
    if (!result.added) {
      return res.status(409).json({
        error: `"${value}" already exists in this list`,
        ...result.response,
      });
    }
    return res.status(201).json(result.response);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to add catalog item' });
  }
});

// Remove a custom item from this user's list
settingsRouter.delete('/catalog/items', async (req: AuthenticatedRequest, res) => {
  try {
    const category = String(req.body?.category || '');
    const value = String(req.body?.value || '').trim();
    if (!isValidStackCatalogCategory(category)) {
      return res.status(400).json({ error: `Invalid catalog category: ${category}` });
    }
    if (!value) {
      return res.status(400).json({ error: 'Item value is required' });
    }

    const result = await settingsStore.removeItem(req.user!.id, category, value);
    if (!result.removed) {
      return res.status(400).json({
        error: 'Only custom items can be removed (predefined items remain available)',
        ...result.response,
      });
    }
    return res.json(result.response);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to remove catalog item' });
  }
});

// Reset custom items for this user
settingsRouter.post('/catalog/reset', async (req: AuthenticatedRequest, res) => {
  try {
    const rawCategory = req.body?.category ? String(req.body.category) : undefined;
    if (rawCategory !== undefined) {
      if (!isValidStackCatalogCategory(rawCategory)) {
        return res.status(400).json({ error: `Invalid catalog category: ${rawCategory}` });
      }
      const response = await settingsStore.resetCategory(req.user!.id, rawCategory);
      return res.json(response);
    }
    const response = await settingsStore.resetCategory(req.user!.id);
    return res.json(response);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to reset catalog' });
  }
});

// Get per-user Prompt Editor theme, semantic highlighting, and navigator preferences
settingsRouter.get('/prompt-editor', async (req: AuthenticatedRequest, res) => {
  try {
    const data = await settingsStore.getPromptEditorPreferences(req.user!.id);
    return res.json(data);
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load prompt editor preferences',
    });
  }
});

// Save per-user Prompt Editor preferences
settingsRouter.put('/prompt-editor', async (req: AuthenticatedRequest, res) => {
  try {
    const raw = req.body?.preferences;
    if (!raw || typeof raw !== 'object') {
      return res.status(400).json({ error: 'Request body must include a valid preferences object' });
    }
    const data = await settingsStore.savePromptEditorPreferences(req.user!.id, raw);
    return res.json(data);
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to save prompt editor preferences',
    });
  }
});
