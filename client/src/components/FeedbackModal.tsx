import { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquareHeart, Send, ShieldCheck, Sparkles, Star, X } from 'lucide-react';
import { api } from '../api';

export type FeedbackTriggerMode = 'prompt_generated' | 'project_completed' | 'manual';

interface FeedbackModalProps {
  open: boolean;
  trigger: FeedbackTriggerMode;
  projectId?: string;
  projectName?: string;
  defaultSenderName?: string;
  defaultSenderEmail?: string;
  onClose: () => void;
  onSubmitted?: (rating: number) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: '1 / 5 — Needs Improvement',
  2: '2 / 5 — Fair',
  3: '3 / 5 — Good',
  4: '4 / 5 — Great',
  5: '5 / 5 — Excellent!',
};

export function FeedbackModal({
  open,
  trigger,
  projectId,
  projectName,
  defaultSenderName = '',
  defaultSenderEmail = '',
  onClose,
  onSubmitted,
}: FeedbackModalProps) {
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [senderEmail, setSenderEmail] = useState(defaultSenderEmail);
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRating(0);
    setHoverRating(0);
    setComment('');
    setSenderEmail(defaultSenderEmail);
    setSenderName(defaultSenderName);
    setSubmitting(false);
    setSubmitted(false);
    setError(null);
  }, [open, trigger, defaultSenderName, defaultSenderEmail]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeStars = hoverRating || rating;

  const titleText =
    trigger === 'project_completed'
      ? 'Project Complete — How did Glider App Studio perform?'
      : trigger === 'prompt_generated'
        ? 'Prompt Generated — Rate Your Experience'
        : 'Share Your Feedback & Suggestions';

  const subtitleText =
    trigger === 'project_completed'
      ? 'Congrats on verifying your implementation! Let our team know how we can make your workflow even better.'
      : trigger === 'prompt_generated'
        ? 'Your coding prompt is ready. Tell us how the workflow felt or suggest any improvements.'
        : 'Send ratings, suggestions, or feature improvements directly to the Glider App Studio product team.';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setError('Please select a star rating from 1 to 5.');
      return;
    }
    const cleanEmail = senderEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!comment.trim()) {
      setError('Please enter a comment, suggestion, or improvement.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await api.submitFeedback({
        rating,
        comment: comment.trim(),
        trigger,
        projectId,
        projectName,
        senderEmail: cleanEmail,
        senderName: senderName.trim() || undefined,
      });
      setSubmitted(true);
      onSubmitted?.(rating);
      window.setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send feedback right now');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-950/75 sm:px-6 sm:py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-300 bg-indigo-100 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200">
              {trigger === 'project_completed' ? (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              ) : trigger === 'prompt_generated' ? (
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              ) : (
                <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h3 id="feedback-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                {titleText}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {subtitleText}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback dialog"
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        {submitted ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400 bg-emerald-100 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white">Thank you for your feedback!</h4>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Your <strong>{rating}/5</strong> rating and suggestions have been sent to our team.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 px-6 py-5">
            {/* 5-Star Rating Control */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                Rate Your Experience <span className="text-rose-700 dark:text-rose-400">*</span>
              </span>
              <div
                role="radiogroup"
                aria-label="Star rating out of 5"
                className="mt-2.5 flex flex-wrap items-center gap-2"
                onMouseLeave={() => setHoverRating(0)}
              >
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const filled = starVal <= activeStars;
                  const selected = rating === starVal;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`${starVal} out of 5 stars`}
                      onMouseEnter={() => setHoverRating(starVal)}
                      onFocus={() => setHoverRating(starVal)}
                      onBlur={() => setHoverRating(0)}
                      onClick={() => {
                        setRating(starVal);
                        setError(null);
                      }}
                      className={`rounded-xl border p-2 transition cursor-pointer ${
                        filled
                          ? 'border-amber-500 bg-amber-50 text-amber-500 dark:border-amber-400/70 dark:bg-amber-500/15 dark:text-amber-300'
                          : 'border-slate-300 bg-slate-50 text-slate-400 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-500'
                      }`}
                    >
                      <Star
                        className="h-6 w-6"
                        fill={filled ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
                <span className="ml-1 text-xs font-bold text-slate-800 dark:text-slate-200">
                  {activeStars > 0 ? RATING_LABELS[activeStars] : 'Select 1 to 5 stars'}
                </span>
              </div>
            </div>

            {/* Comment / Suggestions / Improvement */}
            <div>
              <label
                htmlFor="feedback-comment"
                className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
              >
                Comments, Suggestions, or Improvements <span className="text-rose-700 dark:text-rose-400">*</span>
              </label>
              <textarea
                id="feedback-comment"
                rows={4}
                required
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  setError(null);
                }}
                placeholder="Share what worked well, any bugs, or improvements you would like in Glider App Studio..."
                className="mt-1.5 w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
              />
            </div>

            {/* Mandatory Email & Optional Name */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="feedback-email"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
                >
                  Your Email <span className="text-rose-700 dark:text-rose-400">*</span>
                </label>
                <input
                  id="feedback-email"
                  type="email"
                  required
                  value={senderEmail}
                  onChange={(e) => {
                    setSenderEmail(e.target.value);
                    setError(null);
                  }}
                  placeholder="you@company.com"
                  className="mt-1.5 w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
                />
              </div>
              <div>
                <label
                  htmlFor="feedback-sender"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
                >
                  Your Name (Optional)
                </label>
                <input
                  id="feedback-sender"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Optional name or team"
                  className="mt-1.5 w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-400 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <span className="text-[11px] text-slate-600 dark:text-slate-300">
                Sent securely to the Glider App Studio team
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-400 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Not Now
                </button>
                <button
                  type="submit"
                  disabled={submitting || rating === 0 || !senderEmail.trim() || !comment.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {submitting ? 'Sending...' : 'Send Feedback'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
