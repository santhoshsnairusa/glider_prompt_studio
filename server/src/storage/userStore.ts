import fs from 'node:fs/promises';
import path from 'node:path';
import type { AuthUser, UserPlan } from '@glider/shared';
import { config } from '../config.js';
import { UserModel, type UserLeanDoc } from '../models/UserModel.js';
import { projectStore } from './projectStore.js';

const FALLBACK_USERS_FILE = path.resolve(path.dirname(config.fallbackDataFile), 'users-fallback.json');

export interface StoredUserRecord {
  userId: string;
  email: string;
  name: string;
  passwordHash: string;
  plan: UserPlan;
  createdAt: string;
  updatedAt: string;
}

export function toPublicUser(rec: StoredUserRecord | UserLeanDoc): AuthUser {
  return {
    id: rec.userId,
    email: rec.email,
    name: rec.name,
    plan: rec.plan || 'free',
    createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : rec.createdAt.toISOString(),
  };
}

class UserStore {
  private fallbackCache: Map<string, StoredUserRecord> | null = null;

  private isMongoActive(): boolean {
    return projectStore.getStatus().mode === 'mongodb';
  }

  private async loadFallback(): Promise<Map<string, StoredUserRecord>> {
    if (this.fallbackCache) return this.fallbackCache;
    const map = new Map<string, StoredUserRecord>();
    try {
      const raw = await fs.readFile(FALLBACK_USERS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as StoredUserRecord[];
      for (const u of parsed) {
        if (u?.userId) map.set(u.userId, u);
      }
    } catch {
      // empty fallback store
    }
    this.fallbackCache = map;
    return map;
  }

  private async saveFallback(): Promise<void> {
    if (!this.fallbackCache) return;
    await fs.mkdir(path.dirname(FALLBACK_USERS_FILE), { recursive: true });
    const list = Array.from(this.fallbackCache.values());
    await fs.writeFile(FALLBACK_USERS_FILE, JSON.stringify(list, null, 2), 'utf8');
  }

  async findByEmail(email: string): Promise<StoredUserRecord | null> {
    const clean = email.trim().toLowerCase();
    if (this.isMongoActive()) {
      const doc = await UserModel.findOne({ email: clean }).lean<UserLeanDoc | null>();
      if (!doc) return null;
      return {
        userId: doc.userId,
        email: doc.email,
        name: doc.name,
        passwordHash: doc.passwordHash,
        plan: doc.plan || 'free',
        createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : doc.createdAt.toISOString(),
        updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : doc.updatedAt.toISOString(),
      };
    }

    const cache = await this.loadFallback();
    for (const u of cache.values()) {
      if (u.email.toLowerCase() === clean) return u;
    }
    return null;
  }

  async findById(userId: string): Promise<StoredUserRecord | null> {
    if (this.isMongoActive()) {
      const doc = await UserModel.findOne({ userId }).lean<UserLeanDoc | null>();
      if (!doc) return null;
      return {
        userId: doc.userId,
        email: doc.email,
        name: doc.name,
        passwordHash: doc.passwordHash,
        plan: doc.plan || 'free',
        createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : doc.createdAt.toISOString(),
        updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : doc.updatedAt.toISOString(),
      };
    }

    const cache = await this.loadFallback();
    return cache.get(userId) || null;
  }

  async create(input: {
    userId: string;
    email: string;
    name: string;
    passwordHash: string;
    plan?: UserPlan;
  }): Promise<StoredUserRecord> {
    const cleanEmail = input.email.trim().toLowerCase();
    const plan: UserPlan = input.plan || 'free';
    if (this.isMongoActive()) {
      const doc = await UserModel.create({
        userId: input.userId,
        email: cleanEmail,
        name: input.name.trim(),
        passwordHash: input.passwordHash,
        plan,
      });
      return {
        userId: doc.userId,
        email: doc.email,
        name: doc.name,
        passwordHash: doc.passwordHash,
        plan: doc.plan,
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      };
    }

    const cache = await this.loadFallback();
    const now = new Date().toISOString();
    const rec: StoredUserRecord = {
      userId: input.userId,
      email: cleanEmail,
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      plan,
      createdAt: now,
      updatedAt: now,
    };
    cache.set(rec.userId, rec);
    await this.saveFallback();
    return rec;
  }

  async updatePlan(userId: string, plan: UserPlan): Promise<StoredUserRecord | null> {
    if (this.isMongoActive()) {
      const doc = await UserModel.findOneAndUpdate(
        { userId },
        { $set: { plan } },
        { new: true },
      ).lean<UserLeanDoc | null>();
      if (!doc) return null;
      return {
        userId: doc.userId,
        email: doc.email,
        name: doc.name,
        passwordHash: doc.passwordHash,
        plan: doc.plan,
        createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : doc.createdAt.toISOString(),
        updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : doc.updatedAt.toISOString(),
      };
    }

    const cache = await this.loadFallback();
    const existing = cache.get(userId);
    if (!existing) return null;
    const updated: StoredUserRecord = {
      ...existing,
      plan,
      updatedAt: new Date().toISOString(),
    };
    cache.set(userId, updated);
    await this.saveFallback();
    return updated;
  }
}

export const userStore = new UserStore();
