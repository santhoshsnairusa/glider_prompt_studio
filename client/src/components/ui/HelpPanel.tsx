import { BookOpen, Keyboard, ShieldCheck } from 'lucide-react';
import type { AppRouteId } from '../../design-system/entitlements';

export interface HelpPanelProps {
  activeRoute: AppRouteId;
  onOpenFullHelp: () => void;
  onOpenFeedback: () => void;
}

const ROUTE_TIPS: Partial<Record<AppRouteId, { title: string; tips: string[] }>> = {
  dashboard: {
    title: 'Dashboard Quick Tips',
    tips: [
      'Use Ctrl+K (or Cmd+K) anywhere to open the command palette and jump to projects or modules.',
      'Start from scratch with New Project, or import an existing codebase read-only via Reverse Engineering.',
    ],
  },
  workspace_prompt: {
    title: 'Prompt Builder & Color Legend',
    tips: [
      'Click "Color Legend" (or press Alt+L) to open the 3-tab Prompt Navigator: Outline, Color Legend, and Insights.',
      'Use "Full Screen" for Split, Edit, or Color View modes, and click "Hide Panels" to temporarily collapse surrounding UI chrome.',
      'Semantic highlighting is local-only and adds zero AI tokens; copied and exported prompts remain pure unmodified text.',
      'Run Data Safety Shield before exporting templates or pasting prompts into external AI tools.',
    ],
  },
  prompt_optimizer: {
    title: 'Prompt Optimizer Guide',
    tips: [
      'Original prompts are preserved immutably so you can safely test Conservative, Balanced, and Aggressive modes.',
      'Open Full Screen from either Original or Optimized prompt panels to edit or review semantic sections distraction-free.',
      'Review individual optimization suggestions before accepting or applying back to a project.',
    ],
  },
  reverse_engineering: {
    title: 'Read-Only Discovery Safety',
    tips: [
      'Reverse Engineering never modifies source files during scanning.',
      'Review Inferred and Needs Review items before saving into a registered project.',
    ],
  },
  project_transformation: {
    title: 'Project Transformation Guide',
    tips: [
      'Compare source vs. target architecture, review compatibility gaps, and approve the migration roadmap before generating prompts.',
      'Generated migration prompts use the shared semantic Prompt Viewer with Full Screen and Color Legend support.',
    ],
  },
  settings: {
    title: 'Settings & Prompt Theme Tips',
    tips: [
      'Visit Appearance > Prompt Editor to switch between Glider Midnight, Glider Light, High Contrast, or custom semantic colors with WCAG validation.',
      'API keys are never stored in browser storage or displayed in plaintext.',
    ],
  },
};

export function HelpPanel({ activeRoute, onOpenFullHelp, onOpenFeedback }: HelpPanelProps) {
  const contextual = ROUTE_TIPS[activeRoute] || {
    title: 'Workspace Guidance',
    tips: [
      'Interactive Workspace and Workflow View stay synchronized on the same project document.',
      'All local workspace files remain strictly on your own machine.',
    ],
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">{contextual.title}</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-slate-600 dark:text-slate-300">
          {contextual.tips.map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      </div>

      <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
          <Keyboard className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
          Keyboard Shortcuts
        </div>
        <dl className="mt-2 space-y-1 text-[11px]">
          <div className="flex justify-between">
            <dt className="text-slate-600 dark:text-slate-400">Command Palette</dt>
            <dd className="font-mono font-semibold text-slate-800 dark:text-slate-200">Ctrl + K</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-600 dark:text-slate-400">Toggle Color Legend</dt>
            <dd className="font-mono font-semibold text-slate-800 dark:text-slate-200">Alt + L</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-600 dark:text-slate-400">Close / Restore Panels</dt>
            <dd className="font-mono font-semibold text-slate-800 dark:text-slate-200">Esc</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-md border border-emerald-500/30 bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
        <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Data Safety Shield Active
        </div>
        <p className="mt-1 text-[11px] text-emerald-900/90 dark:text-emerald-200/90">
          Secrets and local paths are scanned before prompt export and never stored in browser storage.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={onOpenFullHelp}
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:border-cyan-600 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Open Full Documentation
        </button>
        <button
          type="button"
          onClick={onOpenFeedback}
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-transparent px-3 py-1.5 font-semibold text-cyan-800 hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-cyan-950/50 cursor-pointer"
        >
          Send Product Feedback
        </button>
      </div>
    </div>
  );
}
