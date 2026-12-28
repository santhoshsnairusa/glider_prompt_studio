import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import type { PromptInsightsReport, PromptTheme } from '@glider/shared';

export interface PromptInsightsProps {
  insights: PromptInsightsReport;
  theme: PromptTheme;
}

export function PromptInsights({ insights, theme }: PromptInsightsProps) {
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto text-xs">
      {/* Core Estimated Metrics */}
      <div className="grid grid-cols-2 gap-2">
        <div
          style={{
            backgroundColor: theme.colors.editorBackground,
            borderColor: theme.colors.editorBorder,
          }}
          className="rounded-md border p-2.5"
        >
          <div style={{ color: theme.colors.lineNumbers }} className="text-[10px] font-semibold uppercase">
            Est. Tokens
          </div>
          <div style={{ color: theme.colors.instructions }} className="mt-0.5 font-mono text-base font-bold">
            ~{insights.totalEstimatedTokens.toLocaleString()}
          </div>
          <div style={{ color: theme.colors.lineNumbers }} className="text-[9px]">
            Heuristic estimate
          </div>
        </div>

        <div
          style={{
            backgroundColor: theme.colors.editorBackground,
            borderColor: theme.colors.editorBorder,
          }}
          className="rounded-md border p-2.5"
        >
          <div style={{ color: theme.colors.lineNumbers }} className="text-[10px] font-semibold uppercase">
            Completeness
          </div>
          <div style={{ color: theme.colors.generatedIndicator }} className="mt-0.5 font-mono text-base font-bold">
            {insights.completenessPct}%
          </div>
          <div style={{ color: theme.colors.lineNumbers }} className="text-[9px]">
            {insights.totalSections} sections
          </div>
        </div>
      </div>

      <div
        style={{
          backgroundColor: theme.colors.editorBackground,
          borderColor: theme.colors.editorBorder,
          color: theme.colors.defaultText,
        }}
        className="flex justify-between rounded-md border px-3 py-2 font-mono text-[11px]"
      >
        <span>Words: {insights.totalWords.toLocaleString()}</span>
        <span>Chars: {insights.totalCharacters.toLocaleString()}</span>
      </div>

      {/* Diagnostics */}
      {insights.missingRequiredSections.length > 0 && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 p-2.5">
          <div className="font-bold text-red-400">
            Missing Required Sections ({insights.missingRequiredSections.length})
          </div>
          <ul className="mt-1 list-disc pl-4 text-[11px] text-red-200">
            {insights.missingRequiredSections.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {insights.unresolvedPlaceholders.length > 0 && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5">
          <div className="flex items-center gap-1.5 font-bold text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Unresolved Placeholders ({insights.unresolvedPlaceholders.length})
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {insights.unresolvedPlaceholders.map((p) => (
              <code
                key={p}
                className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-200"
              >
                {p}
              </code>
            ))}
          </div>
        </div>
      )}

      {insights.duplicateSections.length > 0 && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5">
          <div className="font-bold text-amber-400">
            Duplicate Sections ({insights.duplicateSections.length})
          </div>
          <ul className="mt-1 list-disc pl-4 text-[11px] text-amber-200">
            {insights.duplicateSections.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {insights.repeatedInstructions.length > 0 && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5">
          <div className="font-bold text-amber-400">
            Repeated Instructions ({insights.repeatedInstructions.length})
          </div>
          <ul className="mt-1 list-disc pl-4 text-[11px] text-amber-200">
            {insights.repeatedInstructions.slice(0, 4).map((r, i) => (
              <li key={i} className="truncate">
                {r}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Optimization Opportunities */}
      <div
        style={{
          backgroundColor: theme.colors.editorBackground,
          borderColor: theme.colors.editorBorder,
        }}
        className="rounded-md border p-2.5"
      >
        <div className="flex items-center gap-1.5 font-bold" style={{ color: theme.colors.instructions }}>
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Optimization Opportunities ({insights.optimizationOpportunities.length})
        </div>
        {insights.optimizationOpportunities.length === 0 ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-[11px]" style={{ color: theme.colors.generatedIndicator }}>
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Prompt looks lean and well-structured.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1.5 text-[11px]">
            {insights.optimizationOpportunities.map((op) => (
              <li
                key={op.id}
                style={{ borderColor: theme.colors.editorBorder, color: theme.colors.defaultText }}
                className="flex items-center justify-between gap-2 rounded border px-2 py-1"
              >
                <span className="truncate">{op.title}</span>
                <span style={{ color: theme.colors.generatedIndicator }} className="shrink-0 font-mono text-[10px]">
                  -~{op.estimatedSavings}t
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
