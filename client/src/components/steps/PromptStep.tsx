import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  History,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  computeWorkflowFingerprint,
  estimateTokens,
  generateCodingPrompt,
  type AppliedOptimizationRecord,
  type CloudProvider,
  type PromptData,
  type PromptDraft,
  type PromptStyle,
  type StepEvaluation,
  type WorkflowState,
} from '@glider/shared';
import type { CloudStatusResponse } from '../../api';
import { BlockerManager, MissingInfoCallout } from '../StatusBadge';
import { TokenOptimizerPanel } from './TokenOptimizerPanel';
import { DataSafetyPanel } from './DataSafetyPanel';

interface PromptStepProps {
  workflow: WorkflowState;
  evaluation: StepEvaluation;
  promptIsStale: boolean;
  cloudStatus: CloudStatusResponse | null;
  onChange: (next: PromptData) => void;
  onSaveDraft: (title: string, content: string) => Promise<void>;
  onDeleteDraft: (draftId: string) => Promise<void>;
  onExportTemplate: (payload: {
    provider: CloudProvider;
    format: 'json' | 'markdown';
    accessToken?: string;
    sanitize?: boolean;
  }) => Promise<void>;
  onPromptGenerated: () => void;
  onNotify: (message: string) => void;
}

export function PromptStep({
  workflow,
  evaluation,
  promptIsStale,
  cloudStatus,
  onChange,
  onSaveDraft,
  onDeleteDraft,
  onExportTemplate,
  onPromptGenerated,
  onNotify,
}: PromptStepProps) {
  const data = workflow.prompt;
  const activeText = data.editedPrompt || data.generatedPrompt || '';
  const tokenStats = useMemo(() => estimateTokens(activeText), [activeText]);

  const [copied, setCopied] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [exportFormat, setExportFormat] = useState<'json' | 'markdown'>('json');
  const [exportSanitize, setExportSanitize] = useState(true);
  const [exportBusy, setExportBusy] = useState<CloudProvider | null>(null);
  const [manualToken, setManualToken] = useState('');
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [preRedactionPrompt, setPreRedactionPrompt] = useState<string | null>(null);

  const update = <K extends keyof PromptData>(key: K, value: PromptData[K]) => {
    onChange({ ...data, [key]: value });
  };

  const handleGenerate = () => {
    const generated = generateCodingPrompt(workflow);
    const stats = estimateTokens(generated);
    const fingerprint = computeWorkflowFingerprint(workflow);
    onChange({
      ...data,
      generatedPrompt: generated,
      editedPrompt: generated,
      isManuallyEdited: false,
      tokenEstimate: stats.tokens,
      characterCount: stats.characters,
      wordCount: stats.words,
      sourceFingerprint: fingerprint,
      generatedAt: new Date().toISOString(),
    });
    onNotify('Coding prompt generated from current workflow decisions');
    onPromptGenerated();
  };

  const handleEditPrompt = (nextText: string) => {
    const stats = estimateTokens(nextText);
    onChange({
      ...data,
      editedPrompt: nextText,
      isManuallyEdited: nextText !== data.generatedPrompt,
      tokenEstimate: stats.tokens,
      characterCount: stats.characters,
      wordCount: stats.words,
      generatedAt: data.generatedAt || (nextText.trim() ? new Date().toISOString() : undefined),
    });
  };

  const handleResetToGenerated = () => {
    if (!data.generatedPrompt) return;
    handleEditPrompt(data.generatedPrompt);
    onNotify('Restored last generated prompt');
  };

  const handleApplyOptimization = (result: {
    optimizedPrompt: string;
    record: AppliedOptimizationRecord;
  }) => {
    const stats = estimateTokens(result.optimizedPrompt);
    onChange({
      ...data,
      editedPrompt: result.optimizedPrompt,
      isManuallyEdited: true,
      tokenEstimate: stats.tokens,
      characterCount: stats.characters,
      wordCount: stats.words,
      lastOptimization: result.record,
    });
    onNotify(
      `Prompt reworked — saved ~${result.record.savedTokens.toLocaleString()} tokens (-${result.record.savedPct}%)`,
    );
  };

  const handleUndoOptimization = () => {
    const prev = data.lastOptimization?.previousPrompt;
    if (!prev) return;
    const stats = estimateTokens(prev);
    onChange({
      ...data,
      editedPrompt: prev,
      isManuallyEdited: prev !== data.generatedPrompt,
      tokenEstimate: stats.tokens,
      characterCount: stats.characters,
      wordCount: stats.words,
      lastOptimization: undefined,
    });
    onNotify('Restored prompt before optimization');
  };

  const handleCopyPrompt = async () => {
    if (!activeText.trim()) return;
    await navigator.clipboard.writeText(activeText);
    setCopied(true);
    update('lastCopiedAt', new Date().toISOString());
    onNotify('Coding prompt copied to clipboard');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveDraftClick = async () => {
    if (!activeText.trim()) return;
    setSavingDraft(true);
    try {
      const title = draftTitle.trim() || `Draft ${data.drafts.length + 1} (${new Date().toLocaleTimeString()})`;
      await onSaveDraft(title, activeText);
      setDraftTitle('');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleRestoreDraft = (draft: PromptDraft) => {
    handleEditPrompt(draft.content);
    onNotify(`Loaded draft "${draft.title}" into editor`);
  };

  const handleApplyRedaction = (redactedText: string, count: number, previousText: string) => {
    setPreRedactionPrompt(previousText);
    handleEditPrompt(redactedText);
    onNotify(`Data Safety redacted ${count} sensitive item${count === 1 ? '' : 's'}`);
  };

  const handleUndoRedaction = () => {
    if (!preRedactionPrompt) return;
    handleEditPrompt(preRedactionPrompt);
    setPreRedactionPrompt(null);
    onNotify('Restored prompt before redaction');
  };

  const handleExport = async (provider: CloudProvider) => {
    setExportBusy(provider);
    try {
      await onExportTemplate({
        provider,
        format: exportFormat,
        accessToken: manualToken.trim() || undefined,
        sanitize: exportSanitize,
      });
    } finally {
      setExportBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Milestone 1 notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-400 bg-indigo-50 px-4 py-3 text-xs dark:border-indigo-500/45 dark:bg-indigo-950/35">
        <div className="flex items-center gap-2 text-indigo-950 dark:text-indigo-100">
          <Sparkles className="h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
          <span>
            <strong>Milestone 1 — Prompt Generation:</strong> Generating this coding prompt marks prompt generation
            complete, while <strong>Verify results</strong> remains a separate milestone until you record a verification
            outcome.
          </span>
        </div>
      </div>

      <MissingInfoCallout missingInfo={evaluation.missingInfo} blockers={evaluation.blockers} />

      {promptIsStale && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300" aria-hidden="true" />
            <span>
              Earlier workflow decisions changed after this prompt was generated. Regenerate to sync your latest stack,
              folder tree, or acceptance criteria.
            </span>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Regenerate Now
          </button>
        </div>
      )}

      {/* Prompt Options & Generator */}
      <div className="space-y-4 rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Prompt Synthesis Options</h3>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Combines Project setup, Stack &amp; Architecture, Folder structure, and the active Story/Feature.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {activeText ? 'Regenerate Coding Prompt' : 'Generate Coding Prompt'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <label htmlFor="prompt-style" className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Prompt Style
            </label>
            <select
              id="prompt-style"
              value={data.style}
              onChange={(e) => update('style', e.target.value as PromptStyle)}
              className="mt-1.5 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
            >
              <option value="detailed">Detailed End-to-End Implementation</option>
              <option value="plan_first">Plan-First then Implement</option>
              <option value="tdd">Test-Driven Development (TDD)</option>
              <option value="bug_triage">Root-Cause Bug Triage &amp; Fix</option>
            </select>
          </div>

          <div className="md:col-span-8">
            <span className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Include Sections
            </span>
            <div className="mt-2 flex flex-wrap gap-4 text-xs font-medium text-slate-800 dark:text-slate-200">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={data.includeFolderStructure}
                  onChange={(e) => update('includeFolderStructure', e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-400 text-indigo-700 dark:border-slate-600 dark:bg-slate-950"
                />
                Folder structure
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={data.includeGitInstructions}
                  onChange={(e) => update('includeGitInstructions', e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-400 text-indigo-700 dark:border-slate-600 dark:bg-slate-950"
                />
                Git &amp; branch conventions
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={data.includeVerificationChecklist}
                  onChange={(e) => update('includeVerificationChecklist', e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-400 text-indigo-700 dark:border-slate-600 dark:bg-slate-950"
                />
                Verification checklist
              </label>
            </div>
          </div>

          <div className="md:col-span-12">
            <label htmlFor="prompt-custom" className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Custom Instructions (Optional)
            </label>
            <input
              id="prompt-custom"
              type="text"
              value={data.customInstructions}
              onChange={(e) => update('customInstructions', e.target.value)}
              placeholder="e.g., Prefer functional components, avoid external state libraries, add JSDoc to exported APIs..."
              className="mt-1.5 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
            />
          </div>
        </div>
      </div>

      {/* Prompt Editor + Live Token Estimate */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Coding Prompt Editor</h3>
              {data.isManuallyEdited && (
                <span className="rounded border border-amber-400 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200">
                  Edited
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {data.isManuallyEdited && data.generatedPrompt && (
                <button
                  type="button"
                  onClick={handleResetToGenerated}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-slate-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 dark:hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              )}
              <button
                type="button"
                disabled={!activeText.trim()}
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {copied ? 'Copied!' : 'Copy Prompt'}
              </button>
            </div>
          </div>

          <textarea
            rows={18}
            aria-label="Coding prompt editor"
            value={activeText}
            onChange={(e) => handleEditPrompt(e.target.value)}
            placeholder='Click "Generate Coding Prompt" above to synthesize a coding prompt from your project workflow, or type/edit directly here...'
            className="w-full rounded-lg border border-slate-400 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
          />
        </div>

        {/* Right column: Token Estimator + Save Drafts */}
        <div className="space-y-4 xl:col-span-4">
          {/* Token Estimate Card */}
          <div className="rounded-xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-cyan-800 dark:text-cyan-400" aria-hidden="true" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Token Estimate</h4>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-3xl font-bold tracking-tight text-cyan-900 dark:text-cyan-300">
                ~{tokenStats.tokens.toLocaleString()}
              </span>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">estimated tokens</span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center text-xs dark:border-slate-800 dark:bg-slate-950">
              <div>
                <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {tokenStats.words.toLocaleString()}
                </div>
                <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300">Words</div>
              </div>
              <div>
                <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {tokenStats.characters.toLocaleString()}
                </div>
                <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300">Chars</div>
              </div>
              <div>
                <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {tokenStats.lines.toLocaleString()}
                </div>
                <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300">Lines</div>
              </div>
            </div>

            <div className="mt-3 space-y-2 text-[11px]">
              {[
                { label: '32k context', pct: tokenStats.budget32kPct },
                { label: '128k context', pct: tokenStats.budget128kPct },
                { label: '200k context', pct: tokenStats.budget200kPct },
              ].map((b) => (
                <div key={b.label}>
                  <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                    <span>{b.label}</span>
                    <span className="font-mono">{b.pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-cyan-700 transition-all dark:bg-cyan-400"
                      style={{ width: `${Math.min(100, Math.max(b.pct > 0 ? 2 : 0, b.pct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Save Drafts Card */}
          <div className="rounded-xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Saved Drafts ({data.drafts.length})</h4>
            </div>
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                aria-label="Draft name"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Draft name (e.g., v1 API plan)..."
                className="flex-1 rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
              />
              <button
                type="button"
                disabled={savingDraft || !activeText.trim()}
                onClick={handleSaveDraftClick}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Save
              </button>
            </div>

            <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
              {data.drafts.length === 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Save versioned prompt drafts to your workspace anytime.
                </p>
              )}
              {data.drafts.map((draft) => (
                <div
                  key={draft.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                >
                  <button
                    type="button"
                    onClick={() => handleRestoreDraft(draft)}
                    className="min-w-0 flex-1 text-left hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                  >
                    <div className="truncate font-semibold text-slate-900 dark:text-slate-100">{draft.title}</div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-300">
                      ~{draft.tokenEstimate} tokens • {new Date(draft.savedAt).toLocaleString()}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDraft(draft.id)}
                    aria-label={`Delete draft ${draft.title}`}
                    className="rounded p-1 text-slate-600 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-300 cursor-pointer"
                    title="Delete draft"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Data Safety Shield — real-time secret & PII scanner + one-click redaction */}
      <DataSafetyPanel
        promptText={activeText}
        onApplyRedaction={handleApplyRedaction}
        previousBeforeRedaction={preRedactionPrompt}
        onUndoRedaction={handleUndoRedaction}
      />

      {/* Token Optimizer — activates automatically once a prompt & token estimate exist */}
      <TokenOptimizerPanel
        promptText={activeText}
        workflow={workflow}
        lastOptimization={data.lastOptimization}
        onApplyRework={handleApplyOptimization}
        onUndoOptimization={handleUndoOptimization}
      />

      {/* Export Templates to Google Drive, OneDrive, or Local */}
      <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/55 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <CloudUpload className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
              Export Template to Google Drive, OneDrive, or Local File
            </h3>
            <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
              Export the full reusable project workflow template (.json) or prompt &amp; Git guide (.md).
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              aria-pressed={exportFormat === 'json'}
              onClick={() => setExportFormat('json')}
              className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                exportFormat === 'json'
                  ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              JSON Template
            </button>
            <button
              type="button"
              aria-pressed={exportFormat === 'markdown'}
              onClick={() => setExportFormat('markdown')}
              className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                exportFormat === 'markdown'
                  ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Markdown Guide
            </button>
          </div>
        </div>

        {/* Safe Export Toggle */}
        <label className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-400 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100 cursor-pointer">
          <input
            type="checkbox"
            checked={exportSanitize}
            onChange={(e) => setExportSanitize(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-emerald-600 text-emerald-700 dark:border-emerald-500 dark:bg-slate-950"
          />
          Data Safety: Automatically redact detected secrets &amp; strip local machine paths before export
        </label>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {/* Google Drive */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-300 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-white">Google Drive</span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    cloudStatus?.googleDrive.connected
                      ? 'border-emerald-400 bg-emerald-100 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                      : cloudStatus?.googleDrive.configured
                        ? 'border-indigo-400 bg-indigo-100 text-indigo-950 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200'
                        : 'border-slate-300 bg-slate-200 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {cloudStatus?.googleDrive.connected
                    ? 'OAuth Connected'
                    : cloudStatus?.googleDrive.configured
                      ? 'Ready to Sign In'
                      : 'Fallback Mode'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">
                Uploads directly via Google Drive v3 API when OAuth is configured, or downloads ready for upload.
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {cloudStatus?.googleDrive.configured && !cloudStatus.googleDrive.connected && (
                <a
                  href="/api/cloud/google/auth"
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-600 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200"
                >
                  Connect OAuth
                </a>
              )}
              <button
                type="button"
                disabled={exportBusy !== null}
                onClick={() => handleExport('google_drive')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600 cursor-pointer"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                {exportBusy === 'google_drive' ? 'Exporting...' : 'Export to Drive'}
              </button>
            </div>
          </div>

          {/* OneDrive */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-300 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-white">OneDrive</span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    cloudStatus?.onedrive.connected
                      ? 'border-emerald-400 bg-emerald-100 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                      : cloudStatus?.onedrive.configured
                        ? 'border-sky-400 bg-sky-100 text-sky-950 dark:border-sky-500/40 dark:bg-sky-500/20 dark:text-sky-200'
                        : 'border-slate-300 bg-slate-200 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {cloudStatus?.onedrive.connected
                    ? 'OAuth Connected'
                    : cloudStatus?.onedrive.configured
                      ? 'Ready to Sign In'
                      : 'Fallback Mode'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">
                Uploads via Microsoft Graph to <code className="font-mono font-semibold">/GliderAppStudio</code>{' '}
                when OAuth is configured, or downloads locally.
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {cloudStatus?.onedrive.configured && !cloudStatus.onedrive.connected && (
                <a
                  href="/api/cloud/onedrive/auth"
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-600 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-400/50 dark:bg-sky-500/20 dark:text-sky-200"
                >
                  Connect OAuth
                </a>
              )}
              <button
                type="button"
                disabled={exportBusy !== null}
                onClick={() => handleExport('onedrive')}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600 cursor-pointer"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                {exportBusy === 'onedrive' ? 'Exporting...' : 'Export to OneDrive'}
              </button>
            </div>
          </div>

          {/* Local Download */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-300 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <div>
              <span className="text-sm font-bold text-slate-900 dark:text-white">Local Template Download</span>
              <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">
                Download an importable JSON template or standalone Markdown prompt guide directly to disk.
              </p>
            </div>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={() => handleExport('local')}
              className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-600 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download .{exportFormat === 'json' ? 'json' : 'md'}
            </button>
          </div>
        </div>

        {/* Optional direct bearer token toggle */}
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowTokenInput((v) => !v)}
            className="text-[11px] font-semibold text-indigo-700 underline-offset-2 hover:underline dark:text-indigo-300 cursor-pointer"
          >
            {showTokenInput
              ? 'Hide optional OAuth access token override'
              : 'Have a Google Drive / OneDrive OAuth access token? Use it directly'}
          </button>
          {showTokenInput && (
            <input
              type="password"
              aria-label="Optional OAuth 2.0 Bearer token"
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="Paste temporary OAuth 2.0 Bearer token (not saved to database)..."
              className="mt-2 w-full rounded-lg border border-slate-400 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
            />
          )}
        </div>

        {/* Export history */}
        {data.exports.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Recent Template Exports
            </div>
            <div className="mt-2 space-y-1.5">
              {data.exports.slice(0, 4).map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{exp.fileName}</span>
                    <span className="rounded border border-slate-300 bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {exp.provider.replace('_', ' ')}
                    </span>
                    {exp.message && <span className="text-[11px] text-slate-700 dark:text-slate-300">{exp.message}</span>}
                  </div>
                  {exp.externalUrl && (
                    <a
                      href={exp.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <BlockerManager blockers={data.blockers} onChange={(blockers) => update('blockers', blockers)} />
    </div>
  );
}
