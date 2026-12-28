import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  Info,
  Lock,
} from 'lucide-react';
import type { StepStatus } from '@glider/shared';
import { STATUS_META } from '../StatusBadge';

export type SemanticStatus =
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'locked';

const TONE_MAP: Record<
  SemanticStatus,
  { badgeClass: string; Icon: typeof Circle }
> = {
  neutral: {
    badgeClass:
      'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
    Icon: Circle,
  },
  info: {
    badgeClass:
      'border-blue-600/40 bg-blue-50 text-blue-900 dark:border-blue-400/50 dark:bg-blue-950/60 dark:text-blue-200',
    Icon: Info,
  },
  success: {
    badgeClass:
      'border-emerald-600/45 bg-emerald-50 text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-950/60 dark:text-emerald-200',
    Icon: CheckCircle2,
  },
  warning: {
    badgeClass:
      'border-amber-600/50 bg-amber-50 text-amber-950 dark:border-amber-400/50 dark:bg-amber-950/60 dark:text-amber-200',
    Icon: AlertTriangle,
  },
  error: {
    badgeClass:
      'border-red-600/50 bg-red-50 text-red-950 dark:border-red-400/50 dark:bg-red-950/60 dark:text-red-200',
    Icon: AlertOctagon,
  },
  locked: {
    badgeClass:
      'border-violet-600/40 bg-violet-50 text-violet-950 dark:border-violet-400/50 dark:bg-violet-950/60 dark:text-violet-200',
    Icon: Lock,
  },
};

export interface StatusIndicatorProps {
  label?: string;
  tone?: SemanticStatus;
  stepStatus?: StepStatus;
  size?: 'xs' | 'sm';
  className?: string;
}

/**
 * Accessible status indicator that always pairs a semantic icon with text
 * (never relying on color alone).
 */
export function StatusIndicator({
  label,
  tone = 'neutral',
  stepStatus,
  size = 'sm',
  className = '',
}: StatusIndicatorProps) {
  const padding = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  const iconSize = size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5';

  if (stepStatus) {
    const meta = STATUS_META[stepStatus];
    const Icon = meta.Icon || Clock;
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border font-semibold ${padding} ${meta.badgeClass} ${className}`}
      >
        <Icon className={`${iconSize} shrink-0`} aria-hidden="true" />
        <span>{label || meta.label}</span>
      </span>
    );
  }

  const meta = TONE_MAP[tone];
  const Icon = meta.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold ${padding} ${meta.badgeClass} ${className}`}
    >
      <Icon className={`${iconSize} shrink-0`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
