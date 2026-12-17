import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { redactSensitiveData, scanTextForSensitiveData } from '@glider/shared';

interface DataSafetyPanelProps {
  promptText: string;
  onApplyRedaction: (redactedText: string, count: number, previousText: string) => void;
  previousBeforeRedaction: string | null;
  onUndoRedaction: () => void;
}

const SEVERITY_STYLE: Record<'high' | 'medium' | 'low', string> = {
  high: 'border-rose-500 bg-rose-100 text-rose-950 dark:border-rose-400/50 dark:bg-rose-500/20 dark:text-rose-200',
  medium: 'border-amber-500 bg-amber-100 text-amber-950 dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200',
  low: 'border-slate-400 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
};

export function DataSafetyPanel({
  promptText,
  onApplyRedaction,
  previousBeforeRedaction,
  onUndoRedaction,
}: DataSafetyPanelProps) {
  const [includeLocalPaths, setIncludeLocalPaths] = useState(true);
  const [includeEmails, setIncludeEmails] = useState(false);

  const report = useMemo(() => scanTextForSensitiveData(promptText), [promptText]);

  if (!promptText.trim()) return null;

  const handleRedact = () => {
    const res = redactSensitiveData(promptText, { includeLocalPaths, includeEmails });
    if (res.redactionCount > 0) {
      onApplyRedaction(res.redactedText, res.redactionCount, promptText);
    }
  };

  const actionableCount = report.findings.filter((f) => {
    if (f.kind === 'local_path') return includeLocalPaths;
    if (f.kind === 'email') return includeEmails;
    return true;
  }).length;

  return (
    <section
      aria-label="Data safety scanner"
      className={`rounded-xl border p-5 shadow-xs dark:shadow-none ${
        report.status === 'critical'
          ? 'border-rose-400 bg-rose-50/70 dark:border-rose-500/50 dark:bg-rose-950/30'
          : report.status === 'warning'
            ? 'border-amber-400 bg-amber-50/70 dark:border-amber-500/45 dark:bg-amber-950/25'
            : 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-950/20'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {report.status === 'safe' ? (
              <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            ) : report.status === 'critical' ? (
              <ShieldAlert className="h-4 w-4 text-rose-700 dark:text-rose-400" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-800 dark:text-amber-300" aria-hidden="true" />
            )}
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Data Safety Shield — Secret &amp; Sensitive Data Check
            </h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                report.status === 'safe'
                  ? 'border-emerald-500 bg-emerald-100 text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-200'
                  : report.status === 'critical'
                    ? 'border-rose-500 bg-rose-100 text-rose-950 dark:border-rose-400/50 dark:bg-rose-500/20 dark:text-rose-200'
                    : 'border-amber-500 bg-amber-100 text-amber-950 dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200'
              }`}
            >
              {report.status === 'safe'
                ? 'Clean — No secrets detected'
                : `${report.findings.length} item${report.findings.length === 1 ? '' : 's'} flagged`}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">
            Scans your prompt locally for API keys, database passwords, private keys, JWTs, local user paths, and emails
            before you copy or export to cloud storage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {previousBeforeRedaction && (
            <button
              type="button"
              onClick={onUndoRedaction}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Undo Redaction
            </button>
          )}
          {report.findings.length > 0 && (
            <button
              type="button"
              disabled={actionableCount === 0}
              onClick={handleRedact}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 dark:bg-rose-600 dark:hover:bg-rose-500 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Redact {actionableCount} Item{actionableCount === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </div>

      {report.findings.length > 0 && (
        <>
          <div className="mt-3 flex flex-wrap gap-4 text-xs font-medium text-slate-800 dark:text-slate-200">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeLocalPaths}
                onChange={(e) => setIncludeLocalPaths(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-400 text-rose-700 dark:border-slate-600 dark:bg-slate-950"
              />
              Mask local user home paths (e.g., C:\Users\...)
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeEmails}
                onChange={(e) => setIncludeEmails(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-400 text-rose-700 dark:border-slate-600 dark:bg-slate-950"
              />
              Redact email addresses (PII)
            </label>
          </div>

          <div className="mt-3 space-y-1.5">
            {report.findings.map((finding) => (
              <div
                key={finding.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <AlertOctagon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      finding.severity === 'high'
                        ? 'text-rose-700 dark:text-rose-400'
                        : finding.severity === 'medium'
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-slate-600 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-bold text-slate-900 dark:text-white">{finding.label}</span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${SEVERITY_STYLE[finding.severity]}`}
                  >
                    {finding.severity}
                  </span>
                  <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    Line {finding.line}: <code>{finding.maskedSnippet}</code>
                  </span>
                </div>
                <span className="font-mono text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  → {finding.replacement}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
