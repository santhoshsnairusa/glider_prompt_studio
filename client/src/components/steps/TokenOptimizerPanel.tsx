import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  analyzePromptForOptimization,
  applyTokenOptimizations,
  type AppliedOptimizationRecord,
  type WorkflowState,
} from '@glider/shared';

interface TokenOptimizerPanelProps {
  promptText: string;
  workflow: WorkflowState;
  lastOptimization?: AppliedOptimizationRecord;
  onApplyRework: (result: {
    optimizedPrompt: string;
    record: AppliedOptimizationRecord;
  }) => void;
  onUndoOptimization: () => void;
}

const GRADE_STYLE: Record<'A' | 'B' | 'C' | 'D', string> = {
  A: 'border-emerald-500 bg-emerald-100 text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-200',
  B: 'border-cyan-500 bg-cyan-100 text-cyan-950 dark:border-cyan-400/50 dark:bg-cyan-500/20 dark:text-cyan-200',
  C: 'border-amber-500 bg-amber-100 text-amber-950 dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200',
  D: 'border-rose-500 bg-rose-100 text-rose-950 dark:border-rose-400/50 dark:bg-rose-500/20 dark:text-rose-200',
};

const IMPACT_STYLE: Record<'high' | 'medium' | 'low', string> = {
  high: 'border-indigo-400 bg-indigo-100 text-indigo-950 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200',
  medium: 'border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200',
  low: 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
};

export function TokenOptimizerPanel({
  promptText,
  workflow,
  lastOptimization,
  onApplyRework,
  onUndoOptimization,
}: TokenOptimizerPanelProps) {
  const report = useMemo(
    () => analyzePromptForOptimization(promptText, workflow),
    [promptText, workflow],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  // Sync default recommended suggestions whenever the available suggestion set changes
  const suggestionKey = report.suggestions.map((s) => s.id).join(',');
  useEffect(() => {
    setSelectedIds(report.suggestions.filter((s) => s.recommended).map((s) => s.id));
    setShowPreview(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestionKey]);

  const previewResult = useMemo(
    () => applyTokenOptimizations(promptText, selectedIds, workflow),
    [promptText, selectedIds, workflow],
  );

  if (!promptText.trim() || report.originalTokens === 0) {
    return null;
  }

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectSafe = () => {
    setSelectedIds(report.suggestions.filter((s) => s.risk === 'safe').map((s) => s.id));
  };

  const selectAll = () => {
    setSelectedIds(report.suggestions.map((s) => s.id));
  };

  const clearAll = () => {
    setSelectedIds([]);
  };

  const handleApply = () => {
    if (previewResult.savedTokens <= 0 && previewResult.appliedIds.length === 0) return;
    const appliedTitles = report.suggestions
      .filter((s) => previewResult.appliedIds.includes(s.id))
      .map((s) => s.title);

    onApplyRework({
      optimizedPrompt: previewResult.optimizedPrompt,
      record: {
        beforeTokens: previewResult.beforeTokens,
        afterTokens: previewResult.afterTokens,
        savedTokens: previewResult.savedTokens,
        savedPct: previewResult.savedPct,
        appliedSuggestions: appliedTitles,
        optimizedAt: new Date().toISOString(),
        previousPrompt: promptText,
      },
    });
    setShowPreview(false);
  };

  return (
    <section
      aria-label="Token optimizer"
      className="rounded-xl border border-indigo-300 bg-white p-5 shadow-xs dark:border-indigo-500/40 dark:bg-slate-900/65 dark:shadow-none"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Wand2 className="h-4 w-4 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Token Optimizer &amp; Prompt Rework Suggestions
            </h3>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${GRADE_STYLE[report.efficiencyGrade]}`}
            >
              Efficiency Grade {report.efficiencyGrade}
            </span>
            {report.potentialSavings > 0 && (
              <span className="rounded-full border border-emerald-500 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-200">
                Up to -{report.potentialSavings.toLocaleString()} tokens (-{report.potentialSavingsPct}%)
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
            Select suggestions below to rework your coding prompt for lower token cost without losing technical precision.
          </p>
        </div>

        {lastOptimization?.previousPrompt && (
          <button
            type="button"
            onClick={onUndoOptimization}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-indigo-400 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Undo Last Optimization
          </button>
        )}
      </div>

      {/* Last applied optimization banner */}
      {lastOptimization && lastOptimization.savedTokens > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-100">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>
              Last optimization saved ~{lastOptimization.savedTokens.toLocaleString()} tokens (
              {lastOptimization.beforeTokens.toLocaleString()} → {lastOptimization.afterTokens.toLocaleString()}, -
              {lastOptimization.savedPct}%)
            </span>
          </div>
          <span className="text-[11px] opacity-90">
            {lastOptimization.appliedSuggestions.length} suggestion(s) applied
          </span>
        </div>
      )}

      {/* Suggestions List or Lean State */}
      {report.suggestions.length === 0 ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-400 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100">
          <Sparkles className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
          <span>
            <strong>Your prompt is already lean (Grade A)!</strong> No redundant prose, filler phrases, or bloated
            formatting detected at ~{report.originalTokens.toLocaleString()} tokens.
          </span>
        </div>
      ) : (
        <>
          {/* Selection toolbar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {report.suggestions.length} Optimization Suggestion{report.suggestions.length === 1 ? '' : 's'} Found (
              {selectedIds.length} selected)
            </span>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={selectSafe}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-indigo-400 cursor-pointer"
              >
                Recommended (Safe)
              </button>
              <button
                type="button"
                onClick={selectAll}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-indigo-400 cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={clearAll}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700 hover:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="mt-2.5 space-y-2">
            {report.suggestions.map((sug) => {
              const checked = selectedIds.includes(sug.id);
              return (
                <label
                  key={sug.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                    checked
                      ? 'border-indigo-600 bg-indigo-50/70 dark:border-indigo-400/70 dark:bg-indigo-500/15'
                      : 'border-slate-300 bg-slate-50 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-950/70 dark:hover:border-slate-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleId(sug.id)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-400 text-indigo-700 dark:border-slate-600 dark:bg-slate-950"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{sug.title}</span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${IMPACT_STYLE[sug.impact]}`}
                        >
                          {sug.impact} impact
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            sug.risk === 'safe'
                              ? 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200'
                              : 'border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200'
                          }`}
                        >
                          {sug.risk === 'safe' ? 'Lossless / Safe' : 'Optional Trim'}
                        </span>
                      </div>

                      <span className="font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        -{sug.estimatedSavings.toLocaleString()} tokens
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">{sug.reason}</p>
                  </div>
                </label>
              );
            })}
          </div>

          {/* Live Before / After Bar & Apply Actions */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Current:{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  ~{previewResult.beforeTokens.toLocaleString()}
                </strong>
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Reworked:{' '}
                <strong className="font-mono text-emerald-800 dark:text-emerald-300">
                  ~{previewResult.afterTokens.toLocaleString()}
                </strong>
              </span>
              {previewResult.savedTokens > 0 && (
                <span className="rounded-full border border-emerald-500 bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-200">
                  -{previewResult.savedTokens.toLocaleString()} tokens (-{previewResult.savedPct}%)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-600 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 cursor-pointer"
              >
                {showPreview ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Hide Preview
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Preview Reworked
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={selectedIds.length === 0 || previewResult.savedTokens === 0}
                onClick={handleApply}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                Apply Selected &amp; Rework Prompt
              </button>
            </div>
          </div>

          {showPreview && selectedIds.length > 0 && (
            <div className="mt-3 rounded-xl border border-indigo-300 bg-slate-100 p-3.5 dark:border-indigo-500/40 dark:bg-slate-950">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-indigo-900 dark:text-indigo-300">
                <span>Reworked Prompt Preview (~{previewResult.afterTokens.toLocaleString()} tokens)</span>
                <span>Not yet applied</span>
              </div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-900 dark:text-slate-100">
                {previewResult.optimizedPrompt}
              </pre>
            </div>
          )}
        </>
      )}
    </section>
  );
}
