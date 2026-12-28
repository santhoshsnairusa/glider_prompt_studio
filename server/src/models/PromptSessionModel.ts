import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type {
  OptimizationStrategy,
  PromptOptimizationVersion,
  StandalonePromptSession,
  TargetAiModelId,
} from '@glider/shared';

export interface PromptSessionLeanDoc {
  sessionId: string;
  ownerUserId: string;
  title: string;
  sourceType: 'paste' | 'file' | 'project_prompt';
  sourceLabel?: string;
  projectId?: string;
  projectName?: string;
  originalPrompt: string;
  targetModel: TargetAiModelId;
  strategy: OptimizationStrategy;
  versions: PromptOptimizationVersion[];
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface PromptSessionDocument extends Document {
  sessionId: string;
  ownerUserId: string;
  title: string;
  sourceType: 'paste' | 'file' | 'project_prompt';
  sourceLabel?: string;
  projectId?: string;
  projectName?: string;
  originalPrompt: string;
  targetModel: TargetAiModelId;
  strategy: OptimizationStrategy;
  versions: PromptOptimizationVersion[];
  createdAt: Date;
  updatedAt: Date;
}

const PromptSessionSchema = new Schema<PromptSessionDocument>(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    ownerUserId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    sourceType: { type: String, enum: ['paste', 'file', 'project_prompt'], default: 'paste' },
    sourceLabel: { type: String },
    projectId: { type: String },
    projectName: { type: String },
    originalPrompt: { type: String, required: true },
    targetModel: { type: String, default: 'gpt-4o' },
    strategy: { type: String, enum: ['conservative', 'balanced', 'aggressive'], default: 'balanced' },
    versions: { type: Schema.Types.Mixed, default: [] },
  },
  {
    timestamps: true,
    minimize: false,
    collection: 'prompt_optimizer_sessions',
  },
);

export const PromptSessionModel: Model<PromptSessionDocument> =
  (mongoose.models.PromptOptimizerSession as Model<PromptSessionDocument> | undefined) ||
  mongoose.model<PromptSessionDocument>('PromptOptimizerSession', PromptSessionSchema);

export function toStandalonePromptSession(doc: PromptSessionLeanDoc): StandalonePromptSession {
  return {
    id: doc.sessionId,
    ownerUserId: doc.ownerUserId,
    title: doc.title,
    sourceType: doc.sourceType,
    sourceLabel: doc.sourceLabel,
    projectId: doc.projectId,
    projectName: doc.projectName,
    originalPrompt: doc.originalPrompt,
    targetModel: doc.targetModel,
    strategy: doc.strategy,
    versions: Array.isArray(doc.versions) ? doc.versions : [],
    createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : doc.createdAt.toISOString(),
    updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : doc.updatedAt.toISOString(),
  };
}
