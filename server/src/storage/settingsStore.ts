import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_STACK_CATALOG,
  createEmptyCustomCatalog,
  mergeStackCatalog,
  normalizePromptEditorPreferences,
  type PromptEditorPreferences,
  type StackCatalog,
  type StackCatalogCategory,
  type StackCatalogResponse,
} from '@glider/shared';
import { config } from '../config.js';
import { SettingsModel, type SettingsLeanDoc } from '../models/SettingsModel.js';
import { projectStore } from './projectStore.js';

const FALLBACK_SETTINGS_FILE = path.resolve(path.dirname(config.fallbackDataFile), 'settings-fallback.json');

interface PersistedSettingsPayload {
  customCatalog?: StackCatalog;
  promptEditorPreferences?: PromptEditorPreferences;
  updatedAt: string;
}

function normalizeCustomCatalog(raw?: Partial<StackCatalog>): StackCatalog {
  const empty = createEmptyCustomCatalog();
  if (!raw) return empty;
  for (const key of Object.keys(empty) as StackCatalogCategory[]) {
    if (Array.isArray(raw[key])) {
      empty[key] = raw[key]!.map((v) => String(v || '').trim()).filter(Boolean);
    }
  }
  return empty;
}

class SettingsStore {
  private fallbackByKey: Record<string, PersistedSettingsPayload> | null = null;

  private isMongoActive(): boolean {
    return projectStore.getStatus().mode === 'mongodb';
  }

  private keyForUser(userId: string): string {
    return `stack_catalog_${userId}`;
  }

  private async loadFallbackMap(): Promise<Record<string, PersistedSettingsPayload>> {
    if (this.fallbackByKey) return this.fallbackByKey;
    try {
      const raw = await fs.readFile(FALLBACK_SETTINGS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, Partial<PersistedSettingsPayload>>;
      const clean: Record<string, PersistedSettingsPayload> = {};
      for (const [k, v] of Object.entries(parsed || {})) {
        if (v && typeof v === 'object') {
          clean[k] = {
            customCatalog: 'customCatalog' in v ? normalizeCustomCatalog(v.customCatalog) : undefined,
            promptEditorPreferences:
              'promptEditorPreferences' in v
                ? normalizePromptEditorPreferences(v.promptEditorPreferences)
                : undefined,
            updatedAt: v.updatedAt || new Date().toISOString(),
          };
        }
      }
      this.fallbackByKey = clean;
    } catch {
      this.fallbackByKey = {};
    }
    return this.fallbackByKey;
  }

  private async saveFallbackMap(): Promise<void> {
    if (!this.fallbackByKey) return;
    await fs.mkdir(path.dirname(FALLBACK_SETTINGS_FILE), { recursive: true });
    await fs.writeFile(FALLBACK_SETTINGS_FILE, JSON.stringify(this.fallbackByKey, null, 2), 'utf8');
  }

  async getCatalog(userId: string): Promise<StackCatalogResponse> {
    const key = this.keyForUser(userId);
    if (this.isMongoActive()) {
      const doc = await SettingsModel.findOne({ settingsKey: key }).lean<SettingsLeanDoc | null>();
      const customItems = normalizeCustomCatalog(doc?.customCatalog);
      const updatedAt = doc?.updatedAt
        ? typeof doc.updatedAt === 'string'
          ? doc.updatedAt
          : doc.updatedAt.toISOString()
        : new Date().toISOString();
      return {
        catalog: mergeStackCatalog(customItems),
        customItems,
        updatedAt,
      };
    }

    const map = await this.loadFallbackMap();
    const state = map[key] || { customCatalog: createEmptyCustomCatalog(), updatedAt: new Date().toISOString() };
    const safeCustom = normalizeCustomCatalog(state.customCatalog);
    return {
      catalog: mergeStackCatalog(safeCustom),
      customItems: safeCustom,
      updatedAt: state.updatedAt,
    };
  }

  private async persistCustomCatalog(userId: string, customItems: StackCatalog): Promise<StackCatalogResponse> {
    const key = this.keyForUser(userId);
    const now = new Date().toISOString();
    if (this.isMongoActive()) {
      const doc = await SettingsModel.findOneAndUpdate(
        { settingsKey: key },
        { $set: { customCatalog: customItems } },
        { upsert: true, new: true },
      ).lean<SettingsLeanDoc | null>();
      const savedCustom = normalizeCustomCatalog(doc?.customCatalog || customItems);
      const updatedAt = doc?.updatedAt
        ? typeof doc.updatedAt === 'string'
          ? doc.updatedAt
          : doc.updatedAt.toISOString()
        : now;
      return {
        catalog: mergeStackCatalog(savedCustom),
        customItems: savedCustom,
        updatedAt,
      };
    }

    const map = await this.loadFallbackMap();
    map[key] = { customCatalog: customItems, updatedAt: now };
    await this.saveFallbackMap();
    return {
      catalog: mergeStackCatalog(customItems),
      customItems,
      updatedAt: now,
    };
  }

  async addItem(
    userId: string,
    category: StackCatalogCategory,
    rawValue: string,
  ): Promise<{ added: boolean; response: StackCatalogResponse }> {
    const value = rawValue.trim();
    const current = await this.getCatalog(userId);
    const existsInMerged = current.catalog[category].some((v) => v.toLowerCase() === value.toLowerCase());
    if (existsInMerged) {
      return { added: false, response: current };
    }
    const nextCustom: StackCatalog = {
      ...current.customItems,
      [category]: [...current.customItems[category], value],
    };
    const response = await this.persistCustomCatalog(userId, nextCustom);
    return { added: true, response };
  }

  async removeItem(
    userId: string,
    category: StackCatalogCategory,
    rawValue: string,
  ): Promise<{ removed: boolean; response: StackCatalogResponse }> {
    const value = rawValue.trim().toLowerCase();
    const current = await this.getCatalog(userId);
    const isDefault = DEFAULT_STACK_CATALOG[category].some((v) => v.toLowerCase() === value);
    if (isDefault) {
      return { removed: false, response: current };
    }
    const filtered = current.customItems[category].filter((v) => v.toLowerCase() !== value);
    if (filtered.length === current.customItems[category].length) {
      return { removed: false, response: current };
    }
    const nextCustom: StackCatalog = {
      ...current.customItems,
      [category]: filtered,
    };
    const response = await this.persistCustomCatalog(userId, nextCustom);
    return { removed: true, response };
  }

  async resetCategory(userId: string, category?: StackCatalogCategory): Promise<StackCatalogResponse> {
    if (!category) {
      return this.persistCustomCatalog(userId, createEmptyCustomCatalog());
    }
    const current = await this.getCatalog(userId);
    const nextCustom: StackCatalog = {
      ...current.customItems,
      [category]: [],
    };
    return this.persistCustomCatalog(userId, nextCustom);
  }

  private promptPrefsKeyForUser(userId: string): string {
    return `prompt_editor_${userId}`;
  }

  async getPromptEditorPreferences(
    userId: string,
  ): Promise<{ preferences: PromptEditorPreferences; updatedAt: string }> {
    const key = this.promptPrefsKeyForUser(userId);
    if (this.isMongoActive()) {
      const doc = await SettingsModel.findOne({ settingsKey: key }).lean<SettingsLeanDoc | null>();
      const preferences = normalizePromptEditorPreferences(doc?.promptEditorPreferences);
      const updatedAt = doc?.updatedAt
        ? typeof doc.updatedAt === 'string'
          ? doc.updatedAt
          : doc.updatedAt.toISOString()
        : new Date().toISOString();
      return { preferences, updatedAt };
    }

    const map = await this.loadFallbackMap();
    const state = map[key];
    return {
      preferences: normalizePromptEditorPreferences(state?.promptEditorPreferences),
      updatedAt: state?.updatedAt || new Date().toISOString(),
    };
  }

  async savePromptEditorPreferences(
    userId: string,
    raw: Partial<PromptEditorPreferences>,
  ): Promise<{ preferences: PromptEditorPreferences; updatedAt: string }> {
    const key = this.promptPrefsKeyForUser(userId);
    const normalized = normalizePromptEditorPreferences(raw);
    const now = new Date().toISOString();

    if (this.isMongoActive()) {
      const doc = await SettingsModel.findOneAndUpdate(
        { settingsKey: key },
        { $set: { promptEditorPreferences: normalized } },
        { upsert: true, new: true },
      ).lean<SettingsLeanDoc | null>();
      const updatedAt = doc?.updatedAt
        ? typeof doc.updatedAt === 'string'
          ? doc.updatedAt
          : doc.updatedAt.toISOString()
        : now;
      return {
        preferences: normalizePromptEditorPreferences(doc?.promptEditorPreferences || normalized),
        updatedAt,
      };
    }

    const map = await this.loadFallbackMap();
    map[key] = {
      ...map[key],
      promptEditorPreferences: normalized,
      updatedAt: now,
    };
    await this.saveFallbackMap();
    return { preferences: normalized, updatedAt: now };
  }
}

export const settingsStore = new SettingsStore();
