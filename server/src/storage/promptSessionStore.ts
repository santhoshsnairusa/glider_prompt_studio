import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import type { PromptOptimizationVersion, StandalonePromptSession } from '@glider/shared';
import { config } from '../config.js';
import {
  PromptSessionModel,
  toStandalonePromptSession,
  type PromptSessionLeanDoc,
} from '../models/PromptSessionModel.js';

const fallbackFile = path.resolve(path.dirname(config.fallbackDataFile), 'prompt-sessions-fallback.json');

class PromptSessionStore {
  private useMongo(): boolean {
    return mongoose.connection.readyState === 1;
  }

  private async readFallback(): Promise<StandalonePromptSession[]> {
    try {
      const raw = await fs.readFile(fallbackFile, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StandalonePromptSession[]) : [];
    } catch {
      return [];
    }
  }

  private async writeFallback(items: StandalonePromptSession[]): Promise<void> {
    await fs.mkdir(path.dirname(fallbackFile), { recursive: true });
    await fs.writeFile(fallbackFile, JSON.stringify(items, null, 2), 'utf8');
  }

  async listForUser(userId: string): Promise<StandalonePromptSession[]> {
    if (this.useMongo()) {
      const docs = await PromptSessionModel.find({ ownerUserId: userId })
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean<PromptSessionLeanDoc[]>();
      return docs.map(toStandalonePromptSession);
    }
    const all = await this.readFallback();
    return all
      .filter((s) => s.ownerUserId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 50);
  }

  async createSession(session: StandalonePromptSession): Promise<StandalonePromptSession> {
    if (this.useMongo()) {
      const created = await PromptSessionModel.create({
        sessionId: session.id,
        ownerUserId: session.ownerUserId,
        title: session.title,
        sourceType: session.sourceType,
        sourceLabel: session.sourceLabel,
        projectId: session.projectId,
        projectName: session.projectName,
        originalPrompt: session.originalPrompt,
        targetModel: session.targetModel,
        strategy: session.strategy,
        versions: session.versions,
      });
      return toStandalonePromptSession(created.toObject() as unknown as PromptSessionLeanDoc);
    }
    const all = await this.readFallback();
    all.unshift(session);
    await this.writeFallback(all);
    return session;
  }

  async appendVersion(
    sessionId: string,
    userId: string,
    version: PromptOptimizationVersion,
    updates: {
      title?: string;
      projectId?: string;
      projectName?: string;
    } = {},
  ): Promise<StandalonePromptSession | null> {
    if (this.useMongo()) {
      const doc = await PromptSessionModel.findOne({ sessionId, ownerUserId: userId });
      if (!doc) return null;
      // Preserve originalPrompt immutably — only append new version
      const nextVersions = [version, ...(Array.isArray(doc.versions) ? doc.versions : [])].slice(0, 30);
      doc.versions = nextVersions;
      doc.strategy = version.strategy;
      doc.targetModel = version.targetModel;
      if (updates.title?.trim()) doc.title = updates.title.trim();
      if (updates.projectId !== undefined) doc.projectId = updates.projectId || undefined;
      if (updates.projectName !== undefined) doc.projectName = updates.projectName || undefined;
      await doc.save();
      return toStandalonePromptSession(doc.toObject() as unknown as PromptSessionLeanDoc);
    }

    const all = await this.readFallback();
    const idx = all.findIndex((s) => s.id === sessionId && s.ownerUserId === userId);
    if (idx < 0) return null;
    const existing = all[idx];
    const updated: StandalonePromptSession = {
      ...existing,
      title: updates.title?.trim() || existing.title,
      projectId: updates.projectId !== undefined ? updates.projectId || undefined : existing.projectId,
      projectName: updates.projectName !== undefined ? updates.projectName || undefined : existing.projectName,
      strategy: version.strategy,
      targetModel: version.targetModel,
      // originalPrompt is preserved unchanged
      originalPrompt: existing.originalPrompt,
      versions: [version, ...existing.versions].slice(0, 30),
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    await this.writeFallback(all);
    return updated;
  }

  async deleteForUser(sessionId: string, userId: string): Promise<boolean> {
    if (this.useMongo()) {
      const res = await PromptSessionModel.deleteOne({ sessionId, ownerUserId: userId });
      return res.deletedCount > 0;
    }
    const all = await this.readFallback();
    const filtered = all.filter((s) => !(s.id === sessionId && s.ownerUserId === userId));
    if (filtered.length === all.length) return false;
    await this.writeFallback(filtered);
    return true;
  }
}

export const promptSessionStore = new PromptSessionStore();
