import { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Lock,
  Mail,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser } from '@glider/shared';
import type { EvaluatedProject } from '../api';

interface ShareProjectModalProps {
  open: boolean;
  user: AuthUser;
  project: EvaluatedProject;
  onClose: () => void;
  onShare: (email: string, role: 'viewer' | 'editor') => Promise<void>;
  onUnshare: (email: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const SALES_EMAIL = 'sales@nexawaretech.com';

export function ShareProjectModal({
  open,
  user,
  project,
  onClose,
  onShare,
  onUnshare,
  onNotify,
}: ShareProjectModalProps) {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'viewer' | 'editor'>('viewer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSales, setCopiedSales] = useState(false);

  useEffect(() => {
    if (!open) return;
    setInviteEmail('');
    setInviteRole('viewer');
    setError(null);
  }, [open, project.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const canSharePlan = user.plan === 'team' || user.plan === 'enterprise';
  const isOwner = project.accessRole === 'owner' || !project.accessRole;
  const sharedList = project.sharedWith || [];
  const projectName = project.workflow.projectSetup.name.trim() || 'Untitled Project';

  const mailtoSubject = encodeURIComponent(
    `Glider App Studio Team / Enterprise Upgrade Inquiry — Project Sharing`,
  );
  const mailtoBody = encodeURIComponent(
    `Hi Nexawaretech LLC Sales Team,\n\nI would like to upgrade my Glider App Studio account (${user.email}) to the Team or Enterprise edition to share projects with my team.\n\nPlease share pricing and onboarding details.\n\nThank you!`,
  );
  const mailtoHref = `mailto:${SALES_EMAIL}?subject=${mailtoSubject}&body=${mailtoBody}`;

  const handleCopySales = async () => {
    await navigator.clipboard.writeText(SALES_EMAIL);
    setCopiedSales(true);
    onNotify(`Copied ${SALES_EMAIL} to clipboard`);
    setTimeout(() => setCopiedSales(false), 1800);
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSharePlan || !isOwner) return;
    setBusy(true);
    setError(null);
    try {
      await onShare(inviteEmail.trim(), inviteRole);
      setInviteEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to share project');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (email: string) => {
    setBusy(true);
    setError(null);
    try {
      await onUnshare(email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke access');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-950/75 sm:px-6 sm:py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-300 bg-indigo-100 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200">
              <Share2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="share-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Share &ldquo;{projectName}&rdquo;
              </h3>
              <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                Projects are private by default and visible only to their owner.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {/* Privacy Status Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Lock className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>
                {sharedList.length === 0
                  ? `Private — Only visible to ${project.ownerEmail || user.email}`
                  : `Shared with ${sharedList.length} teammate${sharedList.length === 1 ? '' : 's'}`}
              </span>
            </div>
            <span className="rounded-full border border-indigo-400 bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-indigo-900 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200">
              {user.plan} plan
            </span>
          </div>

          {!canSharePlan ? (
            /* Free Plan: Disabled Share Preview + Team / Enterprise Upgrade Card */
            <div className="space-y-4">
              {/* Disabled preview form */}
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-4 opacity-75 dark:border-slate-700 dark:bg-slate-950/60">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                    Invite Teammate (Team or Enterprise Required)
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <input
                    type="email"
                    disabled
                    placeholder="teammate@company.com"
                    className="flex-1 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs text-slate-500 cursor-not-allowed dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  />
                  <select
                    disabled
                    className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-2 text-xs text-slate-500 cursor-not-allowed dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  >
                    <option>Viewer</option>
                    <option>Editor</option>
                  </select>
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Share
                  </button>
                </div>
              </div>

              {/* Team & Enterprise Plans Card */}
              <div className="rounded-2xl border border-indigo-400 bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-5 dark:border-indigo-500/50 dark:from-indigo-950/50 dark:via-slate-900 dark:to-slate-950">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Share Projects with Glider App Studio Team or Enterprise
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  On the Free edition, every user&apos;s projects remain strictly private. Upgrade to share workflows,
                  prompts, and live verification maps with teammates:
                </p>

                <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-300 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/80">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-300">
                      <Users className="h-4 w-4" aria-hidden="true" />
                      Team Version
                    </div>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-slate-700 dark:text-slate-300">
                      <li>Share projects via email with Viewer or Editor roles</li>
                      <li>Synced Team Workflow View &amp; blocker visibility</li>
                      <li>Shared prompt drafts &amp; template exports</li>
                    </ul>
                  </div>

                  <div className="rounded-xl border border-slate-300 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/80">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      Enterprise Version
                    </div>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-slate-700 dark:text-slate-300">
                      <li>Organization workspaces &amp; role-based access control</li>
                      <li>SSO / SAML / Microsoft Entra ID authentication</li>
                      <li>Shared stack catalogs &amp; compliance audit logs</li>
                    </ul>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-indigo-200 pt-3.5 dark:border-indigo-500/30">
                  <span className="text-xs font-medium text-indigo-950 dark:text-indigo-200">
                    Contact Nexawaretech LLC at{' '}
                    <a href={mailtoHref} className="font-mono font-bold underline">
                      {SALES_EMAIL}
                    </a>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={mailtoHref}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      Upgrade / Contact Sales
                    </a>
                    <button
                      type="button"
                      onClick={handleCopySales}
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-500 bg-white px-3 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-50 dark:border-indigo-400/50 dark:bg-slate-900 dark:text-indigo-200 cursor-pointer"
                    >
                      {copiedSales ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copiedSales ? 'Copied' : 'Copy Email'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Team / Enterprise Plan: Live Share Form & Collaborator List */
            <div className="space-y-4">
              {isOwner ? (
                <form onSubmit={handleInvite} className="space-y-2">
                  <label
                    htmlFor="share-email-input"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
                  >
                    Share with Teammate Email
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      id="share-email-input"
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="teammate@company.com"
                      className="flex-1 rounded-xl border border-slate-400 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <select
                      aria-label="Share permission role"
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as 'viewer' | 'editor')}
                      className="rounded-xl border border-slate-400 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="viewer">Viewer (Read-only)</option>
                      <option value="editor">Editor (Can edit)</option>
                    </select>
                    <button
                      type="submit"
                      disabled={busy || !inviteEmail.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      Share
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-100">
                  This project was shared with you by <strong>{project.ownerEmail}</strong> ({project.accessRole}). Only
                  the project owner can invite or remove collaborators.
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-400 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/40 dark:text-rose-200"
                >
                  {error}
                </div>
              )}

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  People With Access ({sharedList.length + 1})
                </div>
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {project.ownerEmail || user.email}
                    </span>
                    <span className="rounded border border-emerald-400 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200">
                      Owner
                    </span>
                  </div>

                  {sharedList.map((entry) => (
                    <div
                      key={entry.email}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <span className="font-medium text-slate-900 dark:text-slate-100">{entry.email}</span>
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {entry.role}
                        </span>
                        {isOwner && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRevoke(entry.email)}
                            aria-label={`Remove ${entry.email}`}
                            className="rounded p-1 text-slate-600 hover:bg-rose-100 hover:text-rose-800 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-200 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end border-t border-slate-200 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-400 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
