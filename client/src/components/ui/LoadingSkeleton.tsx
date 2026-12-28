export interface LoadingSkeletonProps {
  variant?: 'page' | 'table' | 'cards' | 'inline';
  rows?: number;
  label?: string;
}

export function LoadingSkeleton({
  variant = 'page',
  rows = 4,
  label = 'Loading content...',
}: LoadingSkeletonProps) {
  if (variant === 'inline') {
    return (
      <div role="status" aria-label={label} className="space-y-2 py-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-800"
            style={{ width: `${Math.max(45, 95 - i * 12)}%` }}
          />
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        role="status"
        aria-label={label}
        className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="h-4 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3">
              <div className="h-4 w-1/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-1/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div className="ml-auto h-4 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div role="status" aria-label={label} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-2 h-3 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-1.5 h-3 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-4 h-7 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div role="status" aria-label={label} className="space-y-4 p-2">
      <div className="h-6 w-56 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-4 w-96 max-w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-3">
        <div className="h-28 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-28 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-28 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="h-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
