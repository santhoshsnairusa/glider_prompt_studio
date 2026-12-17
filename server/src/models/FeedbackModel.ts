import mongoose, { Schema, type Document, type Model } from 'mongoose';

export type FeedbackTrigger = 'prompt_generated' | 'project_completed' | 'manual';

export interface FeedbackDocument extends Document {
  feedbackId: string;
  rating: number;
  comment: string;
  trigger: FeedbackTrigger;
  projectId?: string;
  projectName?: string;
  senderName?: string;
  senderEmail: string;
  emailSubject: string;
  deliveryStatus: 'sent' | 'queued_smtp_unconfigured' | 'failed';
  deliveryNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FeedbackSchema = new Schema<FeedbackDocument>(
  {
    feedbackId: { type: String, required: true, unique: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    trigger: { type: String, required: true, enum: ['prompt_generated', 'project_completed', 'manual'] },
    projectId: { type: String },
    projectName: { type: String },
    senderName: { type: String },
    senderEmail: { type: String, required: true },
    emailSubject: { type: String, required: true },
    deliveryStatus: {
      type: String,
      required: true,
      enum: ['sent', 'queued_smtp_unconfigured', 'failed'],
    },
    deliveryNote: { type: String },
  },
  {
    timestamps: true,
    collection: 'feedback_submissions',
  },
);

export const FeedbackModel: Model<FeedbackDocument> =
  (mongoose.models.FeedbackSubmission as Model<FeedbackDocument> | undefined) ||
  mongoose.model<FeedbackDocument>('FeedbackSubmission', FeedbackSchema);
