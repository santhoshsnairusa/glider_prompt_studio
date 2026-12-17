import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { UserPlan } from '@glider/shared';

export interface UserLeanDoc {
  userId: string;
  email: string;
  name: string;
  passwordHash: string;
  plan: UserPlan;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface UserDocument extends Document {
  userId: string;
  email: string;
  name: string;
  passwordHash: string;
  plan: UserPlan;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<UserDocument>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    plan: { type: String, enum: ['free', 'team', 'enterprise'], default: 'free' },
  },
  {
    timestamps: true,
    collection: 'users',
  },
);

export const UserModel: Model<UserDocument> =
  (mongoose.models.User as Model<UserDocument> | undefined) ||
  mongoose.model<UserDocument>('User', UserSchema);
