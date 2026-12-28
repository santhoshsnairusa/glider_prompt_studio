import type { ReactNode } from 'react';

export interface ToolbarAction {
  id: string;
  label: string;
  icon?: ReactNode;
  variant?: 'primary' | 'secondary' | 'subtle' | 'danger';
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}

export interface ActionToolbarProps {
  actions: ToolbarAction[];
  rightSlot?: ReactNode;
  ariaLabel?: string;
  className?: string;
}

const VARIANT_CLASSES: Record<NonNullable<ToolbarAction['variant']>, string> = {
  primary:
    'border-cyan-700 bg-cyan-700 text-white hover:bg-cyan-800 dark:border-cyan-600 dark:bg-cyan-600 dark:hover:bg-cyan-500',
  secondary:
    'border-slate-300 bg-white text-slate-800 hover:border-cyan-600 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-cyan-400 dark:hover:text-cyan-200',
  subtle:
    'border-transparent bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
  danger:
    'border-red-600/40 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-900/50',
};

export function ActionToolbar({
  actions,
  rightSlot,
  ariaLabel = 'Actions',
  className = '',
}: ActionToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label={ariaLabel}
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/80 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            disabled={action.disabled}
            title={action.title || action.label}
            onClick={action.onClick}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${
              VARIANT_CLASSES[action.variant || 'secondary']
            }`}
          >
            {action.icon}
            <span>{action.label}</span>
          </button>
        ))}
      </div>
      {rightSlot && <div className="flex flex-wrap items-center gap-2">{rightSlot}</div>}
    </div>
  );
}
