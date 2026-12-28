import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Bot,
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  History,
  Import,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  computeWorkflowFingerprint,
  estimateTokens,
  generateCodingPrompt,
  getActiveWorkItem,
  type AppliedOptimizationRecord,
  type CloudProvider,
  type PromptData,
  type PromptDraft,
  type PromptStyle,
  type StepEvaluation,
  type WorkflowState,
} from '@glider/shared';
import { api, type AiRequestOverride, type AiStatusResponse, type CloudStatusResponse } from '../../api';
import { BlockerManager, MissingInfoCallout } from '../StatusBadge';
import {
  PromptEditor,
  StatusIndicator,
  TokenCounter,
  WorkspacePanel,
  type ToolbarAction,
} from '../ui';
import { TokenOptimizerPanel } from './TokenOptimizerPanel';
import { DataSafetyPanel } from './DataSafetyPanel';

interface PromptStepProps {
  workflow: WorkflowState;
  evaluation: StepEvaluation;
  promptIsStale: boolean;
  cloudStatus: CloudStatusResponse | null;
  aiStatus?: AiStatusResponse | null;
  aiOverride?: AiRequestOverride;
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
  aiStatus,
  aiOverride,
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
  const activeWorkItem = useMemo(() => getActiveWorkItem(workflow), [workflow]);

  const [copied, setCopied] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [exportFormat, setExportFormat] = useState<'json' | 'markdown'>('json');
  const [exportSanitize, setExportSanitize] = useState(true);
  const [exportBusy, setExportBusy] = useState<CloudProvider | null>(null);
  const [manualToken, setManualToken] = useState('');
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [preRedactionPrompt, setPreRedactionPrompt] = useState<string | null>(null);
  const [showImportResponse, setShowImportResponse] = useState(false);
  const [importedAiResponse, setImportedAiResponse] = useState('');
  const [showOptimizer, setShowOptimizer] = useState(true);
  const [enhancingWithAi, setEnhancingWithAi] = useState(false);
  const [preAiEnhancePrompt, setPreAiEnhancePrompt] = useState<string | null>(null);
  const [lastAiEnhanceMeta, setLastAiEnhanceMeta] = useState<{ model: string; durationMs: number } | null>(null);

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
      `Prompt optimized — saved ~${result.record.savedTokens.toLocaleString()} tokens (-${result.record.savedPct}%)`,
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
    window.setTimeout(() => setCopied(false), 1800);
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

  const handleEnhanceWithAi = async () => {
    const basePrompt = activeText.trim() || generateCodingPrompt(workflow);
    if (!basePrompt.trim()) return;
    setEnhancingWithAi(true);
    try {
      const stackParts = [
        workflow.stackArchitecture.frontend,
        workflow.stackArchitecture.backend,
        workflow.stackArchitecture.architecturePattern,
        ...workflow.stackArchitecture.databases.map((d) => d.engine),
      ].filter(Boolean);

      const res = await api.enhancePromptWithAi({
        prompt: basePrompt,
        projectName: workflow.projectSetup.name || undefined,
        style: data.style,
        stackSummary: stackParts.join(', ') || undefined,
        customGoal: data.customInstructions || undefined,
        endpointUrl: aiOverride?.endpointUrl,
        model: aiOverride?.model,
      });

      setPreAiEnhancePrompt(basePrompt);
      setLastAiEnhanceMeta({ model: res.model, durationMs: res.durationMs });
      const stats = estimateTokens(res.enhancedPrompt);
      const fingerprint = computeWorkflowFingerprint(workflow);
      onChange({
        ...data,
        generatedPrompt: data.generatedPrompt || basePrompt,
        editedPrompt: res.enhancedPrompt,
        isManuallyEdited: true,
        tokenEstimate: stats.tokens,
        characterCount: stats.characters,
        wordCount: stats.words,
        sourceFingerprint: fingerprint,
        generatedAt: new Date().toISOString(),
      });
      onNotify(`Prompt enhanced via Nexa AI Model in ${(res.durationMs / 1000).toFixed(1)}s`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to enhance prompt with Nexa AI Model');
    } finally {
      setEnhancingWithAi(false);
    }
  };

  const handleUndoAiEnhance = () => {
    if (!preAiEnhancePrompt) return;
    handleEditPrompt(preAiEnhancePrompt);
    setPreAiEnhancePrompt(null);
    setLastAiEnhanceMeta(null);
    onNotify('Restored prompt before AI enhancement');
  };

  const toolbarActions: ToolbarAction[] = [
    {
      id: 'generate',
      label: activeText ? 'Regenerate' : 'Generate',
      icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
      variant: 'primary',
      onClick: handleGenerate,
    },
    {
      id: 'enhance_ai',
      label: enhancingWithAi
        ? 'Enhancing...'
        : aiStatus?.connected
          ? 'Enhance with Nexa AI'
          : 'Enhance (Nexa AI)',
      icon: enhancingWithAi ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
      ),
      variant: 'secondary',
      disabled: enhancingWithAi,
      onClick: () => void handleEnhanceWithAi(),
    },
    ...(preAiEnhancePrompt
      ? [
          {
            id: 'undo_ai_enhance',
            label: lastAiEnhanceMeta ? 'Undo Nexa AI' : 'Undo AI',
            icon: <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />,
            variant: 'subtle' as const,
            onClick: handleUndoAiEnhance,
          },
        ]
      : []),
    {
      id: 'optimize',
      label: showOptimizer ? 'Hide Optimizer' : 'Optimize',
      icon: <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />,
      variant: 'secondary',
      onClick: () => setShowOptimizer((v) => !v),
    },
    {
      id: 'save_draft',
      label: savingDraft ? 'Saving...' : 'Save Draft',
      icon: <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />,
      variant: 'secondary',
      disabled: savingDraft || !activeText.trim(),
      onClick: () => void handleSaveDraftClick(),
    },
    {
      id: 'copy',
      label: copied ? 'Copied' : 'Copy',
      icon: copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      ),
      variant: 'secondary',
      disabled: !activeText.trim(),
      onClick: () => void handleCopyPrompt(),
    },
    {
      id: 'export_local',
      label: exportBusy === 'local' ? 'Exporting...' : 'Export',
      icon: <Download className="h-3.5 w-3.5" aria-hidden="true" />,
      variant: 'secondary',
      disabled: exportBusy !== null,
      onClick: () => void handleExport('local'),
    },
    {
      id: 'import_response',
      label: 'Import AI Response',
      icon: <Import className="h-3.5 w-3.5" aria-hidden="true" />,
      variant: 'subtle',
      onClick: () => setShowImportResponse((v) => !v),
    },
  ];

  const leftPanel = (
    <div className="space-y-4 text-xs">
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Project Context
        </div>
        <div className="mt-1.5 rounded-md border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
          <div className="font-semibold text-slate-900 dark:text-white">
            {workflow.projectSetup.name || 'Untitled Project'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
            {activeWorkItem ? `Active story: ${activeWorkItem.title}` : 'No active story selected'}
          </div>
        </div>
      </div>

      <div>
        <label
          htmlFor="prompt-style-select"
          className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          Prompt Template Style
        </label>
        <select
          id="prompt-style-select"
          value={data.style}
          onChange={(e) => update('style', e.target.value as PromptStyle)}
          className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="detailed">Detailed End-to-End Implementation</option>
          <option value="plan_first">Plan-First then Implement</option>
          <option value="tdd">Test-Driven Development (TDD)</option>
          <option value="bug_triage">Root-Cause Bug Triage &amp; Fix</option>
        </select>
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Context Inclusion
        </legend>
        <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={data.includeFolderStructure}
            onChange={(e) => update('includeFolderStructure', e.target.checked)}
            className="accent-cyan-700"
          />
          <span>Folder structure</span>
        </label>
        <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={data.includeGitInstructions}
            onChange={(e) => update('includeGitInstructions', e.target.checked)}
            className="accent-cyan-700"
          />
          <span>Git &amp; branch conventions</span>
        </label>
        <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={data.includeVerificationChecklist}
            onChange={(e) => update('includeVerificationChecklist', e.target.checked)}
            className="accent-cyan-700"
          />
          <span>Verification checklist</span>
        </label>
      </fieldset>

      <div>
        <label
          htmlFor="prompt-custom-instructions"
          className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          Custom Instructions
        </label>
        <textarea
          id="prompt-custom-instructions"
          rows={3}
          value={data.customInstructions}
          onChange={(e) => update('customInstructions', e.target.value)}
          placeholder="Optional coding rules or style constraints..."
          className="mt-1.5 w-full rounded-md border border-slate-300 bg-white p-2 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>

      <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <History className="h-3 w-3" aria-hidden="true" />
            Saved Drafts ({data.drafts.length})
          </span>
        </div>
        <div className="mt-2 flex gap-1.5">
          <input
            type="text"
            aria-label="Draft title"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Draft title..."
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="button"
            disabled={savingDraft || !activeText.trim()}
            onClick={() => void handleSaveDraftClick()}
            className="rounded-md bg-cyan-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-cyan-800 disabled:opacity-45 cursor-pointer"
          >
            Save
          </button>
        </div>

        {data.drafts.length > 0 && (
          <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
            {data.drafts.map((draft) => (
              <li
                key={draft.id}
                className="flex items-center justify-between gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-800 dark:bg-slate-950"
              >
                <button
                  type="button"
                  onClick={() => handleRestoreDraft(draft)}
                  className="min-w-0 flex-1 truncate text-left font-medium text-slate-800 hover:text-cyan-700 dark:text-slate-200 cursor-pointer"
                  title="Load draft into editor"
                >
                  {draft.title}
                </button>
                <button
                  type="button"
                  aria-label={`Delete draft ${draft.title}`}
                  onClick={() => void onDeleteDraft(draft.id)}
                  className="rounded p-0.5 text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  const rightPanel = (
    <div className="space-y-3 text-xs">
      <TokenCounter
        tokens={tokenStats.tokens}
        maxContextTokens={128_000}
        source="estimated"
        label="Estimated Input Tokens"
      />

      <div className="grid grid-cols-3 gap-1.5 rounded-md border border-slate-200 bg-slate-50 p-2 text-center dark:border-slate-800 dark:bg-slate-950">
        <div>
          <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
            {tokenStats.words.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-500">Words</div>
        </div>
        <div>
          <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
            {tokenStats.characters.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-500">Chars</div>
        </div>
        <div>
          <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
            {tokenStats.lines.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-500">Lines</div>
        </div>
      </div>

      <DataSafetyPanel
        promptText={activeText}
        previousBeforeRedaction={preRedactionPrompt}
        onApplyRedaction={handleApplyRedaction}
        onUndoRedaction={handleUndoRedaction}
      />

      {/* Cloud & Local Template Export */}
      <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
        <div className="font-semibold text-slate-900 dark:text-slate-100">Template Export</div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Export file format"
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as 'json' | 'markdown')}
            className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="json">JSON (.json)</option>
            <option value="markdown">Markdown (.md)</option>
          </select>
          <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={exportSanitize}
              onChange={(e) => setExportSanitize(e.target.checked)}
              className="accent-cyan-700"
            />
            Sanitize
          </label>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={() => void handleExport('local')}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Local Template
          </button>
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={() => void handleExport('google_drive')}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <CloudUpload className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
            Google Drive {cloudStatus?.googleDrive.connected ? '(Connected)' : ''}
          </button>
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={() => void handleExport('onedrive')}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <CloudUpload className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            OneDrive {cloudStatus?.onedrive.connected ? '(Connected)' : ''}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowTokenInput((v) => !v)}
          className="text-[11px] font-medium text-cyan-800 hover:underline dark:text-cyan-300 cursor-pointer"
        >
          {showTokenInput ? 'Hide temporary OAuth token' : 'Use temporary session OAuth token'}
        </button>

        {showTokenInput && (
          <input
            type="password"
            autoComplete="off"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="Bearer access token (session only)"
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
          />
        )}

        {data.exports.length > 0 && (
          <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-500">Recent Exports</div>
            <ul className="mt-1 space-y-1">
              {data.exports.slice(0, 3).map((exp) => (
                <li key={exp.id} className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="truncate text-slate-700 dark:text-slate-300">{exp.fileName}</span>
                  {exp.externalUrl && (
                    <a
                      href={exp.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-cyan-700 hover:underline dark:text-cyan-400"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <MissingInfoCallout missingInfo={evaluation.missingInfo} blockers={evaluation.blockers} />

      {promptIsStale && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/50 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <span>
              Earlier workflow decisions changed since this prompt was generated. Regenerate to stay in sync.
            </span>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex items-center gap-1 rounded-md bg-amber-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-800 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Regenerate
          </button>
        </div>
      )}

      <PromptEditor
        title={
          activeWorkItem?.title
            ? `Coding Prompt — ${activeWorkItem.title}`
            : 'Coding Prompt Editor'
        }
        value={activeText}
        onChange={handleEditPrompt}
        expectedRequiredSections={['project_context', 'architecture', 'acceptance_criteria']}
        isSynthesizedFromMetadata={Boolean(data.generatedAt && !data.isManuallyEdited)}
        toolbarActions={toolbarActions}
        toolbarRightSlot={
          <div className="flex items-center gap-1.5">
            {data.isManuallyEdited && (
              <StatusIndicator size="xs" tone="warning" label="Edited" />
            )}
            {data.isManuallyEdited && data.generatedPrompt && (
              <button
                type="button"
                onClick={handleResetToGenerated}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        }
        leftPanel={leftPanel}
        rightPanel={rightPanel}
      />

      {showImportResponse && (
        <WorkspacePanel
          title="Import External AI Response"
          subtitle="Paste an AI assistant's implementation summary or response to save alongside your drafts for verification."
        >
          <div className="space-y-2.5">
            <textarea
              rows={5}
              aria-label="External AI response text"
              value={importedAiResponse}
              onChange={(e) => setImportedAiResponse(e.target.value)}
              placeholder="Paste response output from your external AI coding assistant..."
              className="w-full rounded-md border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportResponse(false)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!importedAiResponse.trim()}
                onClick={async () => {
                  await onSaveDraft(
                    `AI Response (${new Date().toLocaleTimeString()})`,
                    importedAiResponse.trim(),
                  );
                  setImportedAiResponse('');
                  setShowImportResponse(false);
                }}
                className="rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-45 cursor-pointer"
              >
                Save as Draft Artifact
              </button>
            </div>
          </div>
        </WorkspacePanel>
      )}

      {showOptimizer && (
        <TokenOptimizerPanel
          promptText={activeText}
          workflow={workflow}
          lastOptimization={data.lastOptimization}
          onApplyRework={handleApplyOptimization}
          onUndoOptimization={handleUndoOptimization}
        />
      )}

      <BlockerManager
        blockers={data.blockers}
        onChange={(next) => update('blockers', next)}
      />
    </div>
  );
}
