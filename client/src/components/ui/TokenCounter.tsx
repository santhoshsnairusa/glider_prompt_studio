import { Gauge } from 'lucide-react';

export interface TokenCounterProps {
  tokens: number;
  maxContextTokens?: number;
  source?: 'estimated' | 'provider_reported';
  estimatedCostUsd?: number | null;
  label?: string;
  compact?: boolean;
}

function formatCost(usd: number): string {
  if (usd === 0) return '$0.00';
  if (usd < 0.001) return `$${usd.toFixed(6)}`;
  if (usd < 0.1) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

export function TokenCounter({
  tokens,
  maxContextTokens,
  source = 'estimated',
  estimatedCostUsd,
  label,
  compact = false,
}: TokenCounterProps) {
  const pct =
    maxContextTokens && maxContextTokens > 0
      ? Math.min(100, Math.round((tokens / maxContextTokens) * 100))
      : null;

  const barTone =
    pct !== null && pct > 85
      ? 'bg-red-600 dark:bg-red-400'
      : pct !== null && pct > 60
        ? 'bg-amber-600 dark:bg-amber-400'
        : 'bg-cyan-600 dark:bg-cyan-400';

  if (compact) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        title={
          source === 'provider_reported'
            ? 'Provider-reported token usage'
            : 'Heuristic estimated token count (not provider-reported)'
        }
      >
        <Gauge className="h-3 w-3 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
        <span>
          {source === 'estimated' ? '~' : ''}
          {tokens.toLocaleString()} tok
        </span>
        <span className="rounded bg-white px-1 py-0.2 text-[9px] font-sans uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-400">
          {source === 'provider_reported' ? 'Reported' : 'Est.'}
        </span>
        {typeof estimatedCostUsd === 'number' && (
          <span className="text-emerald-800 dark:text-emerald-300">{formatCost(estimatedCostUsd)}</span>
        )}
      </span>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Gauge className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
          {label || 'Token Usage'}
        </span>
        <span
          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
            source === 'provider_reported'
              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          {source === 'provider_reported' ? 'Provider Reported' : 'Estimated'}
        </span>
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="font-mono text-lg font-bold text-slate-900 dark:text-white">
          {source === 'estimated' ? '~' : ''}
          {tokens.toLocaleString()}
          <span className="ml-1 font-sans text-xs font-normal text-slate-600 dark:text-slate-400">
            tokens
          </span>
        </span>
        {typeof estimatedCostUsd === 'number' && (
          <span className="font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            Est. {formatCost(estimatedCostUsd)}
          </span>
        )}
      </div>

      {pct !== null && maxContextTokens && (
        <div className="mt-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className={`h-full rounded-full transition-all ${barTone}`} style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-600 dark:text-slate-400">
            <span>{pct}% of context window</span>
            <span>{maxContextTokens.toLocaleString()} max</span>
          </div>
        </div>
      )}
    </div>
  );
}
