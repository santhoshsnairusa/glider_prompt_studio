import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { ProjectShareEntry, ProjectWorkspace, WorkflowState } from '@glider/shared';

export interface ProjectLeanDoc {
  projectId: string;
  ownerUserId?: string;
  ownerEmail?: string;
  sharedWith?: ProjectShareEntry[];
  workflow: WorkflowState;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ProjectDocument extends Document {
  projectId: string;
  ownerUserId: string;
  ownerEmail: string;
  sharedWith: ProjectShareEntry[];
  workflow: WorkflowState;
  createdAt: Date;
  updatedAt: Date;
}

const ShareEntrySchema = new Schema<ProjectShareEntry>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ['viewer', 'editor'], default: 'viewer' },
    sharedAt: { type: String, required: true },
  },
  { _id: false },
);

const ProjectSchema = new Schema<ProjectDocument>(
  {
    projectId: { type: String, required: true, unique: true, index: true },
    ownerUserId: { type: String, required: true, index: true },
    ownerEmail: { type: String, default: '', lowercase: true, trim: true },
    sharedWith: { type: [ShareEntrySchema], default: [] },
    workflow: { type: Schema.Types.Mixed, required: true },
  },
  {
    timestamps: true,
    minimize: false,
    collection: 'project_workspaces',
  },
);

ProjectSchema.index({ 'sharedWith.email': 1 });

export const ProjectModel: Model<ProjectDocument> =
  (mongoose.models.ProjectWorkspace as Model<ProjectDocument> | undefined) ||
  mongoose.model<ProjectDocument>('ProjectWorkspace', ProjectSchema);

export function resolveAccessRole(
  doc: { ownerUserId?: string; sharedWith?: ProjectShareEntry[] },
  userId: string,
  userEmail: string,
): 'owner' | 'editor' | 'viewer' | null {
  if (doc.ownerUserId && doc.ownerUserId === userId) return 'owner';
  const cleanEmail = userEmail.trim().toLowerCase();
  const shared = (doc.sharedWith || []).find((s) => s.email.toLowerCase() === cleanEmail);
  return shared ? shared.role : null;
}

export function toProjectWorkspace(
  doc: ProjectLeanDoc,
  viewerContext?: { userId: string; userEmail: string },
): ProjectWorkspace {
  const accessRole = viewerContext
    ? resolveAccessRole(doc, viewerContext.userId, viewerContext.userEmail) || undefined
    : undefined;
  return {
    id: doc.projectId,
    ownerUserId: doc.ownerUserId,
    ownerEmail: doc.ownerEmail,
    sharedWith: doc.sharedWith || [],
    accessRole,
    createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : doc.createdAt.toISOString(),
    updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : doc.updatedAt.toISOString(),
    workflow: doc.workflow,
  };
}
