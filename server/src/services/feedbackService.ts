import fs from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { FeedbackModel, type FeedbackTrigger } from '../models/FeedbackModel.js';
import { projectStore } from '../storage/projectStore.js';

const FALLBACK_FEEDBACK_FILE = path.resolve(path.dirname(config.fallbackDataFile), 'feedback-outbox.json');

export interface SubmitFeedbackInput {
  rating: number;
  comment: string;
  trigger: FeedbackTrigger;
  projectId?: string;
  projectName?: string;
  senderName?: string;
  senderEmail: string;
}

export interface FeedbackSubmissionSummary {
  feedbackId: string;
  rating: number;
  emailSubject: string;
  deliveryStatus: 'sent' | 'queued_smtp_unconfigured' | 'failed';
  submittedAt: string;
}

const TRIGGER_LABELS: Record<FeedbackTrigger, string> = {
  prompt_generated: 'Prompt Generated',
  project_completed: 'Project Completed',
  manual: 'General Feedback',
};

export function buildFeedbackSubject(rating: number, trigger: FeedbackTrigger): string {
  const triggerLabel = TRIGGER_LABELS[trigger] || 'Feedback';
  return `${config.feedback.appName} Feedback - ${rating}/5 (${triggerLabel})`;
}

export function buildFeedbackEmailBody(input: SubmitFeedbackInput, submittedAt: string): {
  text: string;
  html: string;
} {
  const triggerLabel = TRIGGER_LABELS[input.trigger] || 'Feedback';
  const commentBody = input.comment.trim() || '(No additional comments provided)';
  const projectLine = input.projectName?.trim() || 'Unspecified Project';
  const senderLine = input.senderName?.trim() || 'Anonymous Customer';

  const text = [
    commentBody,
    '',
    '---',
    `Application: ${config.feedback.appName}`,
    `Rating: ${input.rating}/5`,
    `Trigger: ${triggerLabel}`,
    `Project: ${projectLine}`,
    `Customer Email: ${input.senderEmail}`,
    `Customer Name: ${senderLine}`,
    `Timestamp: ${submittedAt}`,
  ].join('\n');

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const html = [
    `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;color:#0f172a;line-height:1.6;">`,
    `  <h2 style="margin:0 0 8px 0;">${escapeHtml(config.feedback.appName)} — Rating: ${input.rating}/5</h2>`,
    `  <p style="margin:0 0 16px 0;color:#475569;font-size:13px;">Trigger: <strong>${escapeHtml(triggerLabel)}</strong> &bull; Project: <strong>${escapeHtml(projectLine)}</strong></p>`,
    `  <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px 16px;white-space:pre-wrap;font-size:14px;">${escapeHtml(commentBody)}</div>`,
    `  <p style="margin:16px 0 0 0;color:#64748b;font-size:12px;">Customer: <strong>${escapeHtml(senderLine)}</strong> (&lt;${escapeHtml(input.senderEmail)}&gt;) &bull; ${escapeHtml(submittedAt)}</p>`,
    `</div>`,
  ].join('\n');

  return { text, html };
}

async function appendFallbackOutbox(entry: Record<string, unknown>): Promise<void> {
  await fs.mkdir(path.dirname(FALLBACK_FEEDBACK_FILE), { recursive: true });
  let list: Record<string, unknown>[] = [];
  try {
    const raw = await fs.readFile(FALLBACK_FEEDBACK_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) list = parsed;
  } catch {
    list = [];
  }
  list.unshift(entry);
  await fs.writeFile(FALLBACK_FEEDBACK_FILE, JSON.stringify(list, null, 2), 'utf8');
}

export async function submitCustomerFeedback(input: SubmitFeedbackInput): Promise<FeedbackSubmissionSummary> {
  const feedbackId = `fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const submittedAt = new Date().toISOString();
  const emailSubject = buildFeedbackSubject(input.rating, input.trigger);
  const { text, html } = buildFeedbackEmailBody(input, submittedAt);

  let deliveryStatus: 'sent' | 'queued_smtp_unconfigured' | 'failed' = 'queued_smtp_unconfigured';
  let deliveryNote = 'SMTP_HOST not configured; saved in server feedback outbox.';

  if (config.feedback.smtpHost) {
    try {
      const transporter = nodemailer.createTransport({
        host: config.feedback.smtpHost,
        port: config.feedback.smtpPort,
        secure: config.feedback.smtpSecure,
        auth:
          config.feedback.smtpUser || config.feedback.smtpPass
            ? {
                user: config.feedback.smtpUser,
                pass: config.feedback.smtpPass,
              }
            : undefined,
      });

      await transporter.sendMail({
        from: config.feedback.smtpFrom,
        to: config.feedback.recipientEmail, // Server-side only; never returned to client
        replyTo: input.senderEmail,
        subject: emailSubject,
        text,
        html,
      });

      deliveryStatus = 'sent';
      deliveryNote = 'Email dispatched via SMTP.';
    } catch (err) {
      deliveryStatus = 'failed';
      deliveryNote = err instanceof Error ? err.message : 'SMTP delivery failed';
      console.error('[GliderPromptStudio] Feedback SMTP delivery error:', deliveryNote);
    }
  } else {
    console.log(`[GliderPromptStudio] Feedback recorded (${emailSubject}) — SMTP_HOST not configured yet.`);
  }

  // Persist record in MongoDB or local fallback outbox (without exposing recipient to client)
  if (projectStore.getStatus().mode === 'mongodb') {
    await FeedbackModel.create({
      feedbackId,
      rating: input.rating,
      comment: input.comment.trim() || '(No comment provided)',
      trigger: input.trigger,
      projectId: input.projectId,
      projectName: input.projectName,
      senderName: input.senderName,
      senderEmail: input.senderEmail,
      emailSubject,
      deliveryStatus,
      deliveryNote,
    });
  } else {
    await appendFallbackOutbox({
      feedbackId,
      rating: input.rating,
      comment: input.comment.trim(),
      trigger: input.trigger,
      projectId: input.projectId,
      projectName: input.projectName,
      senderName: input.senderName,
      senderEmail: input.senderEmail,
      emailSubject,
      emailText: text,
      deliveryStatus,
      deliveryNote,
      submittedAt,
    });
  }

  // Never include recipientEmail in the returned payload!
  return {
    feedbackId,
    rating: input.rating,
    emailSubject,
    deliveryStatus,
    submittedAt,
  };
}
