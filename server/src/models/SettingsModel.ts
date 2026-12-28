import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { PromptEditorPreferences, StackCatalog } from '@glider/shared';

export interface SettingsLeanDoc {
  settingsKey: string;
  customCatalog?: StackCatalog;
  promptEditorPreferences?: PromptEditorPreferences;
  updatedAt: Date | string;
}

export interface SettingsDocument extends Document {
  settingsKey: string;
  customCatalog?: StackCatalog;
  promptEditorPreferences?: PromptEditorPreferences;
  createdAt: Date;
  updatedAt: Date;
}

const SettingsSchema = new Schema<SettingsDocument>(
  {
    settingsKey: { type: String, required: true, unique: true, index: true },
    customCatalog: { type: Schema.Types.Mixed, required: false },
    promptEditorPreferences: { type: Schema.Types.Mixed, required: false },
  },
  {
    timestamps: true,
    minimize: false,
    collection: 'workspace_settings',
  },
);

export const SettingsModel: Model<SettingsDocument> =
  (mongoose.models.WorkspaceSettings as Model<SettingsDocument> | undefined) ||
  mongoose.model<SettingsDocument>('WorkspaceSettings', SettingsSchema);
