import { Router } from 'express';
import type { FeedbackTrigger } from '../models/FeedbackModel.js';
import { submitCustomerFeedback } from '../services/feedbackService.js';

export const feedbackRouter = Router();

const VALID_TRIGGERS: FeedbackTrigger[] = ['prompt_generated', 'project_completed', 'manual'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Submit customer feedback (routes internally to hidden sales recipient on server side)
feedbackRouter.post('/', async (req, res) => {
  try {
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
    const trigger = VALID_TRIGGERS.includes(req.body?.trigger)
      ? (req.body.trigger as FeedbackTrigger)
      : 'manual';
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : undefined;
    const projectName = typeof req.body?.projectName === 'string' ? req.body.projectName.trim() : undefined;
    const senderName = typeof req.body?.senderName === 'string' ? req.body.senderName.trim() : undefined;
    const senderEmail = typeof req.body?.senderEmail === 'string' ? req.body.senderEmail.trim() : '';

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Please select a star rating between 1 and 5.' });
    }
    if (!senderEmail || !EMAIL_REGEX.test(senderEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!comment) {
      return res.status(400).json({ error: 'Please share a brief comment, suggestion, or improvement.' });
    }
    if (comment.length > 4000) {
      return res.status(400).json({ error: 'Feedback comment must be 4000 characters or fewer.' });
    }

    const result = await submitCustomerFeedback({
      rating,
      comment,
      trigger,
      projectId,
      projectName,
      senderName,
      senderEmail,
    });

    return res.status(201).json({
      ok: true,
      feedback: result,
      message: 'Thank you! Your feedback has been submitted to our team.',
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to submit feedback' });
  }
});
