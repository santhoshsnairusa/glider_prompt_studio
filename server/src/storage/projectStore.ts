import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import type { ProjectShareEntry, ProjectWorkspace, WorkflowState } from '@glider/shared';
import { config } from '../config.js';
import {
  ProjectModel,
  resolveAccessRole,
  toProjectWorkspace,
  type ProjectLeanDoc,
} from '../models/ProjectModel.js';

export type StorageMode = 'mongodb' | 'local-fallback';

export interface StorageStatus {
  mode: StorageMode;
  mongodbUri: string;
  connected: boolean;
  lastError?: string;
}

class ProjectStore {
  private mode: StorageMode = 'local-fallback';
  private lastError?: string;
  private initialized = false;
  private fallbackCache = new Map<string, ProjectWorkspace>();

  async init(): Promise<StorageStatus> {
    if (this.initialized) return this.getStatus();

    try {
      await mongoose.connect(config.mongodbUri, {
        serverSelectionTimeoutMS: 3000,
        connectTimeoutMS: 3000,
      });
      this.mode = 'mongodb';
      this.lastError = undefined;
      console.log(`[GliderPromptStudio] Connected to MongoDB at ${config.mongodbUri}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.mode = 'local-fallback';
      this.lastError = msg;
      console.warn(
        `[GliderPromptStudio] MongoDB unavailable (${msg}). Using local JSON fallback store at ${config.fallbackDataFile}`,
      );
      await this.loadFallbackFile();
    }

    this.initialized = true;
    return this.getStatus();
  }

  getStatus(): StorageStatus {
    return {
      mode: this.mode,
      mongodbUri: config.mongodbUri,
      connected: this.mode === 'mongodb' && mongoose.connection.readyState === 1,
      lastError: this.lastError,
    };
  }

  private async loadFallbackFile(): Promise<void> {
    try {
      const raw = await fs.readFile(config.fallbackDataFile, 'utf8');
      const parsed = JSON.parse(raw) as ProjectWorkspace[];
      this.fallbackCache.clear();
      for (const item of parsed) {
        if (item?.id) this.fallbackCache.set(item.id, item);
      }
    } catch {
      this.fallbackCache.clear();
    }
  }

  private async saveFallbackFile(): Promise<void> {
    const dir = path.dirname(config.fallbackDataFile);
    await fs.mkdir(dir, { recursive: true });
    const all = Array.from(this.fallbackCache.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    await fs.writeFile(config.fallbackDataFile, JSON.stringify(all, null, 2), 'utf8');
  }

  /** Lists strictly the projects owned by this user or explicitly shared with their email */
  async listForUser(userId: string, userEmail: string): Promise<ProjectWorkspace[]> {
    const cleanEmail = userEmail.trim().toLowerCase();
    if (this.mode === 'mongodb') {
      const docs = await ProjectModel.find({
        $or: [{ ownerUserId: userId }, { 'sharedWith.email': cleanEmail }],
      })
        .sort({ updatedAt: -1 })
        .lean<ProjectLeanDoc[]>();
      return docs.map((d) => toProjectWorkspace(d, { userId, userEmail: cleanEmail }));
    }

    const visible: ProjectWorkspace[] = [];
    for (const p of this.fallbackCache.values()) {
      const role = resolveAccessRole(p, userId, cleanEmail);
      if (role) {
        visible.push({ ...p, sharedWith: p.sharedWith || [], accessRole: role });
      }
    }
    return visible.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  /** Lists strictly projects owned by this user (for personal backup) */
  async listOwnedByUser(userId: string, userEmail: string): Promise<ProjectWorkspace[]> {
    const all = await this.listForUser(userId, userEmail);
    return all.filter((p) => p.accessRole === 'owner');
  }

  async getByIdForUser(id: string, userId: string, userEmail: string): Promise<ProjectWorkspace | null> {
    const cleanEmail = userEmail.trim().toLowerCase();
    if (this.mode === 'mongodb') {
      const doc = await ProjectModel.findOne({ projectId: id }).lean<ProjectLeanDoc | null>();
      if (!doc) return null;
      const role = resolveAccessRole(doc, userId, cleanEmail);
      if (!role) return null;
      return toProjectWorkspace(doc, { userId, userEmail: cleanEmail });
    }

    const existing = this.fallbackCache.get(id);
    if (!existing) return null;
    const role = resolveAccessRole(existing, userId, cleanEmail);
    if (!role) return null;
    return { ...existing, sharedWith: existing.sharedWith || [], accessRole: role };
  }

  async create(project: ProjectWorkspace): Promise<ProjectWorkspace> {
    const ownerUserId = project.ownerUserId || '';
    const ownerEmail = (project.ownerEmail || '').trim().toLowerCase();
    const sharedWith = project.sharedWith || [];

    if (this.mode === 'mongodb') {
      const doc = await ProjectModel.create({
        projectId: project.id,
        ownerUserId,
        ownerEmail,
        sharedWith,
        workflow: project.workflow,
      });
      return toProjectWorkspace(
        {
          projectId: doc.projectId,
          ownerUserId: doc.ownerUserId,
          ownerEmail: doc.ownerEmail,
          sharedWith: doc.sharedWith,
          workflow: doc.workflow,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        },
        { userId: ownerUserId, userEmail: ownerEmail },
      );
    }

    const now = new Date().toISOString();
    const saved: ProjectWorkspace = {
      ...project,
      ownerUserId,
      ownerEmail,
      sharedWith,
      accessRole: 'owner',
      createdAt: project.createdAt || now,
      updatedAt: now,
    };
    this.fallbackCache.set(saved.id, saved);
    await this.saveFallbackFile();
    return saved;
  }

  async updateWorkflowForUser(
    id: string,
    userId: string,
    userEmail: string,
    workflow: WorkflowState,
  ): Promise<{ status: 'ok'; project: ProjectWorkspace } | { status: 'not_found' | 'forbidden' }> {
    const current = await this.getByIdForUser(id, userId, userEmail);
    if (!current) return { status: 'not_found' };
    if (current.accessRole !== 'owner' && current.accessRole !== 'editor') {
      return { status: 'forbidden' };
    }

    if (this.mode === 'mongodb') {
      const doc = await ProjectModel.findOneAndUpdate(
        { projectId: id },
        { $set: { workflow } },
        { new: true },
      ).lean<ProjectLeanDoc | null>();
      if (!doc) return { status: 'not_found' };
      return {
        status: 'ok',
        project: toProjectWorkspace(doc, { userId, userEmail }),
      };
    }

    const updated: ProjectWorkspace = {
      ...current,
      updatedAt: new Date().toISOString(),
      workflow,
    };
    this.fallbackCache.set(id, updated);
    await this.saveFallbackFile();
    return { status: 'ok', project: updated };
  }

  async deleteForUser(
    id: string,
    userId: string,
  ): Promise<'deleted' | 'not_found' | 'forbidden'> {
    if (this.mode === 'mongodb') {
      const doc = await ProjectModel.findOne({ projectId: id }).lean<ProjectLeanDoc | null>();
      if (!doc) return 'not_found';
      if (doc.ownerUserId !== userId) return 'forbidden';
      await ProjectModel.deleteOne({ projectId: id, ownerUserId: userId });
      return 'deleted';
    }

    const existing = this.fallbackCache.get(id);
    if (!existing) return 'not_found';
    if (existing.ownerUserId !== userId) return 'forbidden';
    this.fallbackCache.delete(id);
    await this.saveFallbackFile();
    return 'deleted';
  }

  async shareProject(
    id: string,
    ownerUserId: string,
    ownerEmail: string,
    targetEmail: string,
    role: 'viewer' | 'editor',
  ): Promise<{ status: 'ok'; project: ProjectWorkspace } | { status: 'not_found' | 'forbidden' }> {
    const cleanTarget = targetEmail.trim().toLowerCase();
    const current = await this.getByIdForUser(id, ownerUserId, ownerEmail);
    if (!current) return { status: 'not_found' };
    if (current.accessRole !== 'owner') return { status: 'forbidden' };

    const nextEntry: ProjectShareEntry = {
      email: cleanTarget,
      role,
      sharedAt: new Date().toISOString(),
    };
    const nextShared = [
      ...(current.sharedWith || []).filter((s) => s.email.toLowerCase() !== cleanTarget),
      nextEntry,
    ];

    if (this.mode === 'mongodb') {
      const doc = await ProjectModel.findOneAndUpdate(
        { projectId: id, ownerUserId },
        { $set: { sharedWith: nextShared } },
        { new: true },
      ).lean<ProjectLeanDoc | null>();
      if (!doc) return { status: 'not_found' };
      return {
        status: 'ok',
        project: toProjectWorkspace(doc, { userId: ownerUserId, userEmail: ownerEmail }),
      };
    }

    const updated: ProjectWorkspace = {
      ...current,
      sharedWith: nextShared,
      updatedAt: new Date().toISOString(),
    };
    this.fallbackCache.set(id, updated);
    await this.saveFallbackFile();
    return { status: 'ok', project: updated };
  }

  async unshareProject(
    id: string,
    ownerUserId: string,
    ownerEmail: string,
    targetEmail: string,
  ): Promise<{ status: 'ok'; project: ProjectWorkspace } | { status: 'not_found' | 'forbidden' }> {
    const cleanTarget = targetEmail.trim().toLowerCase();
    const current = await this.getByIdForUser(id, ownerUserId, ownerEmail);
    if (!current) return { status: 'not_found' };
    if (current.accessRole !== 'owner') return { status: 'forbidden' };

    const nextShared = (current.sharedWith || []).filter((s) => s.email.toLowerCase() !== cleanTarget);

    if (this.mode === 'mongodb') {
      const doc = await ProjectModel.findOneAndUpdate(
        { projectId: id, ownerUserId },
        { $set: { sharedWith: nextShared } },
        { new: true },
      ).lean<ProjectLeanDoc | null>();
      if (!doc) return { status: 'not_found' };
      return {
        status: 'ok',
        project: toProjectWorkspace(doc, { userId: ownerUserId, userEmail: ownerEmail }),
      };
    }

    const updated: ProjectWorkspace = {
      ...current,
      sharedWith: nextShared,
      updatedAt: new Date().toISOString(),
    };
    this.fallbackCache.set(id, updated);
    await this.saveFallbackFile();
    return { status: 'ok', project: updated };
  }
}

export const projectStore = new ProjectStore();
