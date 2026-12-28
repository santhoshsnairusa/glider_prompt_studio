import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Columns2,
  Copy,
  Download,
  FileText,
  History,
  Loader2,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  TARGET_AI_MODELS,
  analyzeStandalonePrompt,
  applyStandaloneOptimizations,
  computePromptLineDiff,
  estimateTokens,
  getDefaultSelectedSuggestionIds,
  redactSensitiveData,
  type OptimizationStrategy,
  type PromptIssueCategory,
  type StandalonePromptSession,
  type TargetAiModelId,
} from '@glider/shared';
import { api, type AiRequestOverride, type AiStatusResponse, type EvaluatedProject } from '../api';
import { PageHeader, PromptViewer, StatusIndicator } from './ui';

interface StandalonePromptOptimizerPageProps {
  projects: EvaluatedProject[];
  aiStatus?: AiStatusResponse | null;
  aiOverride?: AiRequestOverride;
  onBackHome: () => void;
  onApplyToProject?: (projectId: string, optimizedPrompt: string) => Promise<void>;
  onNotify: (message: string) => void;
}

const CATEGORY_LABEL: Record<PromptIssueCategory, string> = {
  sensitive_data: 'Sensitive Data',
  conflicting_instructions: 'Conflict',
  ambiguity: 'Ambiguity',
  missing_requirements: 'Missing Req',
  redundancy: 'Redundancy',
  unnecessary_context: 'Unnecessary Context',
  token_reduction: 'Token Reduction',
};

const STRATEGY_META: Record<
  OptimizationStrategy,
  { label: string; desc: string }
> = {
  conservative: {
    label: 'Conservative',
    desc: 'Lossless cleanup: whitespace, duplicates, filler, and Data Safety Shield.',
  },
  balanced: {
    label: 'Balanced',
    desc: 'Recommended: adds inline metadata compaction, folder/verification tightening, and intro/outro trim.',
  },
  aggressive: {
    label: 'Aggressive',
    desc: 'Maximum savings: adds modal compression, decorative bold stripping, and optional section trims.',
  },
};

function formatUsd(val: number | null): string {
  if (val === null) return 'N/A';
  if (val === 0) return '$0.00';
  if (val < 0.001) return `$${val.toFixed(6)}`;
  if (val < 0.1) return `$${val.toFixed(4)}`;
  return `$${val.toFixed(2)}`;
}

function downloadText(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function StandalonePromptOptimizerPage({
  projects,
  aiStatus,
  aiOverride,
  onBackHome,
  onApplyToProject,
  onNotify,
}: StandalonePromptOptimizerPageProps) {
  const [title, setTitle] = useState('Standalone Prompt Optimization');
  const [sourceType, setSourceType] = useState<'paste' | 'file' | 'project_prompt'>('paste');
  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [associatedProjectId, setAssociatedProjectId] = useState<string>('');
  const [targetModel, setTargetModel] = useState<TargetAiModelId>('gpt-4o');
  const [strategy, setStrategy] = useState<OptimizationStrategy>('balanced');

  // Original prompt is preserved immutably when optimization is applied
  const [originalPrompt, setOriginalPrompt] = useState('');
  const [acceptedIds, setAcceptedIds] = useState<string[]>([]);
  const [rejectedIds, setRejectedIds] = useState<string[]>([]);
  const [compareMode, setCompareMode] = useState<'side_by_side' | 'diff'>('side_by_side');
  const [copied, setCopied] = useState(false);

  // Persisted optimization history
  const [sessions, setSessions] = useState<StandalonePromptSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [savingVersion, setSavingVersion] = useState(false);
  const [applyingProject, setApplyingProject] = useState(false);
  const [aiRefining, setAiRefining] = useState(false);
  const [aiOptimizedOverride, setAiOptimizedOverride] = useState<{
    text: string;
    model: string;
    durationMs: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingHistory(true);
    void api
      .listOptimizationSessions()
      .then((res) => {
        if (active) setSessions(res.sessions);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Collect all existing prompts & drafts across user's projects for one-click import
  const existingPromptChoices = useMemo(() => {
    const list: { key: string; label: string; projectId: string; projectName: string; content: string }[] = [];
    for (const p of projects) {
      const pName = p.workflow.projectSetup.name.trim() || 'Untitled Project';
      const activeText = (p.workflow.prompt.editedPrompt || p.workflow.prompt.generatedPrompt || '').trim();
      if (activeText) {
        list.push({
          key: `${p.id}::active`,
          label: `${pName} — Active Coding Prompt`,
          projectId: p.id,
          projectName: pName,
          content: activeText,
        });
      }
      for (const d of p.workflow.prompt.drafts) {
        if (d.content.trim()) {
          list.push({
            key: `${p.id}::draft::${d.id}`,
            label: `${pName} — Draft: ${d.title}`,
            projectId: p.id,
            projectName: pName,
            content: d.content,
          });
        }
      }
    }
    return list;
  }, [projects]);

  const analysis = useMemo(
    () => analyzeStandalonePrompt(originalPrompt, { strategy, modelId: targetModel }),
    [originalPrompt, strategy, targetModel],
  );

  // Reset accepted/rejected selection whenever strategy or prompt suggestion list changes
  const suggestionFingerprint = `${strategy}::${analysis.suggestions.map((s) => s.id).join(',')}`;
  useEffect(() => {
    const defaults = getDefaultSelectedSuggestionIds(analysis.suggestions, strategy);
    setAcceptedIds(defaults);
    setRejectedIds(
      analysis.suggestions
        .filter((s) => s.autoTransformable && !defaults.includes(s.id))
        .map((s) => s.id),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestionFingerprint]);

  const ruleAppliedResult = useMemo(
    () => applyStandaloneOptimizations(originalPrompt, acceptedIds, { modelId: targetModel }),
    [originalPrompt, acceptedIds, targetModel],
  );

  // Clear AI refinement if user changes original prompt
  useEffect(() => {
    setAiOptimizedOverride(null);
  }, [originalPrompt]);

  const appliedResult = useMemo(() => {
    if (!aiOptimizedOverride) return ruleAppliedResult;
    const origTok = ruleAppliedResult.originalTokens;
    const optTok = estimateTokens(aiOptimizedOverride.text).tokens;
    const saved = Math.max(0, origTok - optTok);
    const pct = origTok > 0 ? Math.round((saved / origTok) * 100) : 0;
    return {
      ...ruleAppliedResult,
      optimizedPrompt: aiOptimizedOverride.text,
      optimizedTokens: optTok,
      tokensSaved: saved,
      reductionPct: pct,
    };
  }, [ruleAppliedResult, aiOptimizedOverride]);

  const handleRefineWithAi = async () => {
    const sourceText = ruleAppliedResult.optimizedPrompt.trim() || originalPrompt.trim();
    if (!sourceText) return;
    setAiRefining(true);
    try {
      const res = await api.optimizePromptWithAi({
        prompt: sourceText,
        strategy,
        targetModel,
        endpointUrl: aiOverride?.endpointUrl,
        model: aiOverride?.model,
      });
      setAiOptimizedOverride({
        text: res.optimizedPrompt,
        model: res.model,
        durationMs: res.durationMs,
      });
      onNotify(`Prompt refined with Nexa AI Model in ${(res.durationMs / 1000).toFixed(1)}s`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to refine prompt with Nexa AI Model');
    } finally {
      setAiRefining(false);
    }
  };

  const diffLines = useMemo(
    () => computePromptLineDiff(originalPrompt, appliedResult.optimizedPrompt),
    [originalPrompt, appliedResult.optimizedPrompt],
  );

  const acceptSuggestion = (id: string) => {
    setAcceptedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setRejectedIds((prev) => prev.filter((x) => x !== id));
  };

  const rejectSuggestion = (id: string) => {
    setAcceptedIds((prev) => prev.filter((x) => x !== id));
    setRejectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      let importedText = raw;
      if (file.name.toLowerCase().endsWith('.json')) {
        try {
          const parsed = JSON.parse(raw) as {
            prompt?: string;
            optimizedPrompt?: string;
            originalPrompt?: string;
            workflow?: { prompt?: { editedPrompt?: string; generatedPrompt?: string } };
          };
          importedText =
            parsed.workflow?.prompt?.editedPrompt ||
            parsed.workflow?.prompt?.generatedPrompt ||
            parsed.originalPrompt ||
            parsed.optimizedPrompt ||
            parsed.prompt ||
            raw;
        } catch {
          importedText = raw;
        }
      }
      setOriginalPrompt(importedText);
      setSourceType('file');
      setSourceLabel(file.name);
      setTitle(file.name.replace(/\.[^.]+$/, ''));
      setActiveSessionId(null);
      onNotify(`Imported prompt from "${file.name}" (treated as untrusted text — never executed)`);
    } catch {
      onNotify('Could not read imported prompt file');
    } finally {
      e.target.value = '';
    }
  };

  const handleLoadExistingPrompt = (choiceKey: string) => {
    const found = existingPromptChoices.find((c) => c.key === choiceKey);
    if (!found) return;
    setOriginalPrompt(found.content);
    setSourceType('project_prompt');
    setSourceLabel(found.label);
    setAssociatedProjectId(found.projectId);
    setTitle(found.label);
    setActiveSessionId(null);
    onNotify(`Loaded "${found.label}" into Prompt Optimizer`);
  };

  const handleCopyOptimized = async () => {
    if (!appliedResult.optimizedPrompt.trim()) return;
    const safety = analysis.safetyReport;
    const textToCopy =
      safety.highCount > 0 && !acceptedIds.includes('redact_sensitive_data')
        ? redactSensitiveData(appliedResult.optimizedPrompt).redactedText
        : appliedResult.optimizedPrompt;
    await navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    onNotify(
      safety.highCount > 0 && !acceptedIds.includes('redact_sensitive_data')
        ? 'Copied optimized prompt (Data Safety Shield automatically redacted sensitive findings)'
        : 'Copied optimized prompt to clipboard',
    );
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExport = (format: 'markdown' | 'json') => {
    if (!appliedResult.optimizedPrompt.trim()) return;
    const slug = (title || 'optimized-prompt').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'prompt';
    const safeOptimized = redactSensitiveData(appliedResult.optimizedPrompt).redactedText;
    if (format === 'markdown') {
      const md = [
        `# ${title || 'Optimized Prompt'}`,
        '',
        `- **Target Model:** ${analysis.model.label} (${analysis.model.tokenizerName})`,
        `- **Strategy:** ${strategy}`,
        `- **Estimated Tokens:** ${appliedResult.originalTokens} → ${appliedResult.optimizedTokens} (Saved ${appliedResult.tokensSaved}, -${appliedResult.reductionPct}%)`,
        '',
        '## Optimized Prompt',
        '',
        safeOptimized,
      ].join('\n');
      downloadText(`${slug}-optimized.md`, md, 'text/markdown');
    } else {
      const payload = {
        schemaVersion: '1.0',
        exportedFrom: 'Glider App Studio — Prompt Optimizer',
        sanitized: true,
        title,
        targetModel: analysis.model.id,
        strategy,
        isEstimated: analysis.isEstimated,
        metrics: {
          originalTokens: appliedResult.originalTokens,
          optimizedTokens: appliedResult.optimizedTokens,
          tokensSaved: appliedResult.tokensSaved,
          reductionPct: appliedResult.reductionPct,
          estimatedCostSavingsUsd: appliedResult.estimatedCostSavingsUsd,
        },
        originalPrompt: redactSensitiveData(originalPrompt).redactedText,
        optimizedPrompt: safeOptimized,
        acceptedSuggestionIds: acceptedIds,
        rejectedSuggestionIds: rejectedIds,
        exportedAt: new Date().toISOString(),
      };
      downloadText(`${slug}-optimized.json`, JSON.stringify(payload, null, 2), 'application/json');
    }
    onNotify(`Exported sanitized optimized prompt (${format.toUpperCase()})`);
  };

  const handleSaveVersion = async () => {
    if (!originalPrompt.trim()) return;
    setSavingVersion(true);
    try {
      const linkedProj = projects.find((p) => p.id === associatedProjectId);
      const { session } = await api.saveOptimizationSession({
        sessionId: activeSessionId || undefined,
        title: title.trim() || 'Standalone Prompt Optimization',
        sourceType,
        sourceLabel: sourceLabel || undefined,
        projectId: linkedProj?.id,
        projectName: linkedProj?.workflow.projectSetup.name.trim() || undefined,
        originalPrompt,
        optimizedPrompt: appliedResult.optimizedPrompt,
        strategy,
        targetModel,
        originalTokens: appliedResult.originalTokens,
        optimizedTokens: appliedResult.optimizedTokens,
        tokensSaved: appliedResult.tokensSaved,
        reductionPct: appliedResult.reductionPct,
        estimatedCostSavingsUsd: appliedResult.estimatedCostSavingsUsd,
        acceptedSuggestionIds: acceptedIds,
        rejectedSuggestionIds: rejectedIds,
      });
      setActiveSessionId(session.id);
      setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
      const latestVer = session.versions[0]?.versionNumber || 1;
      onNotify(`Saved optimization v${latestVer} (original prompt preserved unchanged)`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save optimization version');
    } finally {
      setSavingVersion(false);
    }
  };

  const handleLoadSession = (session: StandalonePromptSession) => {
    setActiveSessionId(session.id);
    setTitle(session.title);
    setSourceType(session.sourceType);
    setSourceLabel(session.sourceLabel || '');
    setAssociatedProjectId(session.projectId || '');
    setTargetModel(session.targetModel);
    setStrategy(session.strategy);
    setOriginalPrompt(session.originalPrompt);
    onNotify(`Loaded "${session.title}" (${session.versions.length} saved version${session.versions.length === 1 ? '' : 's'})`);
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await api.deleteOptimizationSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) setActiveSessionId(null);
      onNotify('Deleted optimization history item');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete session');
    }
  };

  const handleApplyBackToProject = async () => {
    if (!associatedProjectId || !onApplyToProject || !appliedResult.optimizedPrompt.trim()) return;
    setApplyingProject(true);
    try {
      await onApplyToProject(associatedProjectId, appliedResult.optimizedPrompt);
    } finally {
      setApplyingProject(false);
    }
  };

  const maxSectionTokens = Math.max(1, ...analysis.sections.map((s) => s.tokens));

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        breadcrumbs={[
          { label: 'Engineering', onClick: onBackHome },
          { label: 'Prompt Optimizer' },
        ]}
        title="Prompt Optimizer & Token Analyzer"
        description="Side-by-side optimization for any prompt with Conservative, Balanced, and Aggressive strategies, immutable originals, and Data Safety Shield."
        badge={<StatusIndicator size="xs" tone="info" label="Heuristic Token Estimates" />}
        actions={
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Dashboard
          </button>
        }
      />

      {/* Configuration & Input Toolbar */}
      <section
        aria-label="Prompt optimizer configuration"
        className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 dark:shadow-none sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="opt-title" className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
              Session Title
            </label>
            <input
              id="opt-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Checkout API Refactor Prompt"
              className="mt-1 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="opt-model" className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
              Target AI Model
            </label>
            <select
              id="opt-model"
              value={targetModel}
              onChange={(e) => setTargetModel(e.target.value as TargetAiModelId)}
              className="mt-1 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            >
              {TARGET_AI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} {m.inputPricePer1M !== null ? `($${m.inputPricePer1M}/1M in)` : '(Local)'}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[10px] text-slate-600 dark:text-slate-400">
              Tokenizer: {analysis.model.tokenizerName} • Context: {(analysis.model.contextWindow / 1000).toLocaleString()}K
            </p>
          </div>

          <div>
            <label htmlFor="opt-project" className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
              Optional Project Association
            </label>
            <select
              id="opt-project"
              value={associatedProjectId}
              onChange={(e) => setAssociatedProjectId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Standalone (No project associated)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.workflow.projectSetup.name.trim() || 'Untitled Project'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Strategy Selector (Conservative / Balanced / Aggressive) */}
        <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
            Optimization Strategy
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Optimization strategy">
            {(['conservative', 'balanced', 'aggressive'] as OptimizationStrategy[]).map((s) => {
              const active = strategy === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setStrategy(s)}
                  className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 shadow-xs dark:border-indigo-400 dark:bg-indigo-500/20'
                      : 'border-slate-300 bg-slate-50 hover:border-slate-500 dark:border-slate-800 dark:bg-slate-950/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{STRATEGY_META[s].label}</span>
                    {active && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                    {STRATEGY_META[s].desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Prompt Input Sources: Paste / File Import / Existing Project Prompt */}
        <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="opt-original-input" className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Original Prompt (Prompt Text — Preserved Immutably)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!originalPrompt.trim()}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(originalPrompt);
                    onNotify('Prompt text copied to clipboard');
                  } catch {
                    onNotify('Clipboard copy blocked — press Ctrl+C');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-indigo-600 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const clipText = await navigator.clipboard.readText();
                    if (!clipText) {
                      onNotify('Clipboard is empty');
                      return;
                    }
                    setOriginalPrompt(clipText);
                    setSourceType('paste');
                    onNotify('Pasted prompt text from clipboard');
                  } catch {
                    onNotify('Press Ctrl+V in Prompt Text to paste');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                Paste
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Import File (.md / .txt / .json)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.markdown,.prompt,.json"
                onChange={(e) => void handleFileImport(e)}
                className="hidden"
              />

              {existingPromptChoices.length > 0 && (
                <select
                  aria-label="Load existing prompt from project"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      handleLoadExistingPrompt(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="rounded-lg border border-indigo-400 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-950 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200"
                >
                  <option value="">Load Existing Project Prompt...</option>
                  {existingPromptChoices.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <textarea
            id="opt-original-input"
            rows={7}
            value={originalPrompt}
            onChange={(e) => {
              setOriginalPrompt(e.target.value);
              setSourceType('paste');
            }}
            placeholder="Paste any coding, system, or agent prompt here — or import a .md/.txt file or select an existing project prompt above..."
            className="mt-2 w-full rounded-xl border border-slate-400 bg-white p-3.5 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </section>

      {/* Data Safety Shield Alert */}
      {analysis.safetyReport.findings.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400 bg-rose-50 px-4 py-3 text-xs text-rose-950 dark:border-rose-500/45 dark:bg-rose-950/35 dark:text-rose-100"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-300" aria-hidden="true" />
            <div>
              <strong>Data Safety Shield detected {analysis.safetyReport.findings.length} sensitive item(s)</strong> (
              {analysis.safetyReport.highCount} high, {analysis.safetyReport.mediumCount} medium,{' '}
              {analysis.safetyReport.lowCount} low). Redaction is recommended before copying or transmitting to any
              external AI model.
            </div>
          </div>
          {!acceptedIds.includes('redact_sensitive_data') && (
            <button
              type="button"
              onClick={() => acceptSuggestion('redact_sensitive_data')}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
            >
              Enable Redaction
            </button>
          )}
        </div>
      )}

      {/* Token Analysis Dashboard */}
      {originalPrompt.trim() && (
        <>
          <section aria-label="Token analysis metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-300 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/65">
              <div className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400">
                Original Tokens (Est.)
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
                ~{appliedResult.originalTokens.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                {formatUsd(appliedResult.estimatedCostOriginalUsd)} / call
              </div>
            </div>

            <div className="rounded-2xl border border-indigo-300 bg-indigo-50/70 p-4 dark:border-indigo-500/40 dark:bg-indigo-950/30">
              <div className="text-[11px] font-bold uppercase text-indigo-800 dark:text-indigo-300">
                Optimized Tokens (Est.)
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-indigo-950 dark:text-white">
                ~{appliedResult.optimizedTokens.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[10px] text-indigo-800 dark:text-indigo-300">
                {formatUsd(appliedResult.estimatedCostOptimizedUsd)} / call
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-400 bg-emerald-50/80 p-4 dark:border-emerald-500/40 dark:bg-emerald-950/30">
              <div className="text-[11px] font-bold uppercase text-emerald-900 dark:text-emerald-300">
                Tokens Saved
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-950 dark:text-emerald-200">
                -{appliedResult.tokensSaved.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[10px] text-emerald-800 dark:text-emerald-300">
                {appliedResult.appliedIds.length} optimization(s) active
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-400 bg-emerald-50/80 p-4 dark:border-emerald-500/40 dark:bg-emerald-950/30">
              <div className="text-[11px] font-bold uppercase text-emerald-900 dark:text-emerald-300">
                Reduction %
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-950 dark:text-emerald-200">
                {appliedResult.reductionPct}%
              </div>
              <div className="mt-0.5 text-[10px] text-emerald-800 dark:text-emerald-300">
                Efficiency Grade {analysis.efficiencyGrade}
              </div>
            </div>

            <div className="col-span-2 rounded-2xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-500/40 dark:bg-amber-950/25 lg:col-span-1">
              <div className="text-[11px] font-bold uppercase text-amber-900 dark:text-amber-300">
                Est. Cost Savings
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-950 dark:text-amber-200">
                {formatUsd(appliedResult.estimatedCostSavingsPer1kRunsUsd)}
              </div>
              <div className="mt-0.5 text-[10px] text-amber-900 dark:text-amber-300">
                per 1,000 runs (est.)
              </div>
            </div>
          </section>

          {/* Token Distribution by Prompt Section */}
          {analysis.sections.length > 0 && (
            <section
              aria-label="Token distribution by prompt section"
              className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <BarChart3 className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                  Token Distribution by Prompt Section (Estimated)
                </h2>
                <span className="text-[11px] text-slate-600 dark:text-slate-400">
                  {analysis.sections.length} section{analysis.sections.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {analysis.sections.map((sec) => (
                  <div key={sec.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {sec.title}{' '}
                        <span className="font-mono text-[10px] font-normal text-slate-500 dark:text-slate-400">
                          (L{sec.startLine}–L{sec.endLine})
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-indigo-800 dark:text-indigo-300">
                        ~{sec.tokens} tok ({sec.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                        style={{ width: `${Math.max(4, Math.round((sec.tokens / maxSectionTokens) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Suggestions & Quality Diagnostics (Individual Accept / Reject) */}
          <section
            aria-label="Optimization suggestions and quality analysis"
            className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Sparkles className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                Optimization Suggestions &amp; Diagnostics ({analysis.suggestions.length})
              </h2>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    const allAuto = analysis.suggestions.filter((s) => s.autoTransformable).map((s) => s.id);
                    setAcceptedIds(allAuto);
                    setRejectedIds([]);
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                >
                  Accept All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const allAuto = analysis.suggestions.filter((s) => s.autoTransformable).map((s) => s.id);
                    setAcceptedIds([]);
                    setRejectedIds(allAuto);
                  }}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700 hover:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 cursor-pointer"
                >
                  Reject All
                </button>
              </div>
            </div>

            {analysis.suggestions.length === 0 ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-400 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>
                  Prompt looks clean and lean! No redundancy, conflicts, sensitive data, or token bloat detected.
                </span>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {analysis.suggestions.map((sug) => {
                  const isAccepted = acceptedIds.includes(sug.id);
                  const isRejected = rejectedIds.includes(sug.id);
                  return (
                    <div
                      key={sug.id}
                      className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5 transition ${
                        !sug.autoTransformable
                          ? 'border-amber-300 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-950/20'
                          : isAccepted
                            ? 'border-emerald-500 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-950/25'
                            : 'border-slate-300 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!sug.autoTransformable && (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                          )}
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{sug.title}</span>
                          <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                            {CATEGORY_LABEL[sug.category]}
                          </span>
                          {sug.estimatedSavings > 0 && (
                            <span className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                              -~{sug.estimatedSavings} tok
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{sug.reason}</p>
                        {sug.evidence && (
                          <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">{sug.evidence}</p>
                        )}
                      </div>

                      {sug.autoTransformable ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            aria-pressed={isAccepted}
                            onClick={() => acceptSuggestion(sug.id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                              isAccepted
                                ? 'border-emerald-700 bg-emerald-700 text-white dark:bg-emerald-600'
                                : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                            }`}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Accept
                          </button>
                          <button
                            type="button"
                            aria-pressed={isRejected}
                            onClick={() => rejectSuggestion(sug.id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                              isRejected
                                ? 'border-rose-700 bg-rose-700 text-white dark:bg-rose-600'
                                : 'border-slate-300 bg-white text-slate-800 hover:border-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                            }`}
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="rounded-lg border border-amber-400 bg-amber-100 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200">
                          Manual Review
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Side-by-Side / Diff Comparison + Actions */}
          <section
            aria-label="Original and optimized prompt comparison"
            className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Columns2 className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Original vs. Optimized Comparison
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setCompareMode('side_by_side')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      compareMode === 'side_by_side'
                        ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Side by Side
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareMode('diff')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      compareMode === 'diff'
                        ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Line Diff
                  </button>
                </div>

                <button
                  type="button"
                  disabled={aiRefining || !originalPrompt.trim()}
                  onClick={() => void handleRefineWithAi()}
                  title={
                    aiStatus?.connected
                      ? 'Refine prompt using Nexa AI Model'
                      : 'Refine prompt using Nexa AI Model service'
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-600/50 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-900 hover:bg-cyan-100 disabled:opacity-50 dark:border-cyan-400/45 dark:bg-cyan-950/40 dark:text-cyan-200 cursor-pointer"
                >
                  {aiRefining ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {aiRefining ? 'Refining (Nexa AI)...' : 'Refine with Nexa AI'}
                </button>

                {aiOptimizedOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      setAiOptimizedOverride(null);
                      onNotify('Switched back to deterministic rule-based optimization');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear AI
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopyOptimized()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copied ? 'Copied' : 'Copy Optimized'}
                </button>

                <button
                  type="button"
                  disabled={savingVersion}
                  onClick={() => void handleSaveVersion()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 cursor-pointer"
                >
                  {savingVersion ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
                  Save New Version
                </button>

                <button
                  type="button"
                  onClick={() => handleExport('markdown')}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  .MD
                </button>

                <button
                  type="button"
                  onClick={() => handleExport('json')}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  .JSON
                </button>

                {associatedProjectId && onApplyToProject && (
                  <button
                    type="button"
                    disabled={applyingProject}
                    onClick={() => void handleApplyBackToProject()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-600 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    {applyingProject ? 'Updating...' : 'Apply to Linked Project'}
                  </button>
                )}
              </div>
            </div>

            {compareMode === 'side_by_side' ? (
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400">
                    <span>Original Prompt (Unchanged)</span>
                    <span className="font-mono">~{appliedResult.originalTokens} tokens</span>
                  </div>
                  <PromptViewer
                    text={originalPrompt}
                    onChange={setOriginalPrompt}
                    title={`Original Prompt — ${title}`}
                    showLineNumbers
                    showLegend={false}
                    maxHeightClass="max-h-80"
                    ariaLabel="Original prompt color-coded viewer"
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-emerald-500/40 bg-emerald-50/40 p-3 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase text-emerald-900 dark:text-emerald-300">
                    <span>
                      {aiOptimizedOverride
                        ? 'Nexa AI-Refined Prompt'
                        : 'Optimized Prompt (New Version Preview)'}
                    </span>
                    <span className="font-mono">
                      ~{appliedResult.optimizedTokens} tokens (-{appliedResult.reductionPct}%)
                    </span>
                  </div>
                  <PromptViewer
                    text={appliedResult.optimizedPrompt}
                    showLineNumbers
                    showLegend
                    maxHeightClass="max-h-80"
                    ariaLabel="Optimized prompt color-coded viewer"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4 max-h-96 overflow-auto rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950">
                {diffLines.map((line, idx) => (
                  <div
                    key={idx}
                    className={`whitespace-pre-wrap px-2 py-0.5 ${
                      line.kind === 'removed'
                        ? 'bg-rose-100 text-rose-950 line-through dark:bg-rose-950/60 dark:text-rose-200'
                        : line.kind === 'added'
                          ? 'bg-emerald-100 text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200'
                          : 'text-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <span className="mr-2 inline-block w-3 select-none font-bold">
                      {line.kind === 'removed' ? '-' : line.kind === 'added' ? '+' : ' '}
                    </span>
                    {line.text || ' '}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Optimization History */}
      <section
        aria-label="Optimization history"
        className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <History className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            Saved Optimization History ({sessions.length})
          </h2>
          {loadingHistory && <Loader2 className="h-4 w-4 animate-spin text-indigo-700 dark:text-indigo-400" />}
        </div>

        {!loadingHistory && sessions.length === 0 ? (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            No saved standalone optimization versions yet. Paste or import a prompt above and click{' '}
            <strong>Save New Version</strong> to track versions while keeping your original prompt intact.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {sessions.map((s) => {
              const latest = s.versions[0];
              const isCurrent = s.id === activeSessionId;
              return (
                <div
                  key={s.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-xs transition ${
                    isCurrent
                      ? 'border-indigo-600 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-500/15'
                      : 'border-slate-300 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleLoadSession(s)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-bold text-slate-900 dark:text-white">{s.title}</span>
                      <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-200">
                        {s.versions.length} version{s.versions.length === 1 ? '' : 's'}
                      </span>
                      {s.projectName && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          Project: {s.projectName}
                        </span>
                      )}
                    </div>
                    {latest && (
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <span>Model: {latest.targetModel}</span>
                        <span>•</span>
                        <span className="capitalize">Strategy: {latest.strategy}</span>
                        <span>•</span>
                        <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-300">
                          ~{latest.originalTokens} → ~{latest.optimizedTokens} tok (-{latest.reductionPct}%)
                        </span>
                        <span>•</span>
                        <span>{new Date(s.updatedAt).toLocaleString()}</span>
                      </div>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteSession(s.id)}
                    aria-label={`Delete ${s.title}`}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-rose-100 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950 dark:hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
