import { useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Gauge,
  HelpCircle,
  Info,
  X,
} from 'lucide-react';
import { estimateTokens, scanTextForSensitiveData } from '@glider/shared';
import type { EvaluatedProject } from '../../api';
import type { AppRouteId } from '../../design-system/entitlements';
import { HelpPanel } from './HelpPanel';
import { StatusIndicator } from './StatusIndicator';
import { TokenCounter } from './TokenCounter';

export interface ContextPanelProps {
  open: boolean;
  activeRoute: AppRouteId;
  activeProject: EvaluatedProject | null;
  onClose: () => void;
  onOpenFullHelp: () => void;
  onOpenFeedback: () => void;
}

type ContextTab = 'context' | 'tokens' | 'validation' | 'help';

export function ContextPanel({
  open,
  activeRoute,
  activeProject,
  onClose,
  onOpenFullHelp,
  onOpenFeedback,
}: ContextPanelProps) {
  const [tab, setTab] = useState<ContextTab>('context');
  const [width, setWidth] = useState(300);
  const draggingRef = useRef(false);

  if (!open) return null;

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => {
      if (!draggingRef.current) return;
      const next = Math.min(460, Math.max(240, startW + (startX - ev.clientX)));
      setWidth(next);
    };
    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const promptText =
    activeProject?.workflow.prompt.editedPrompt ||
    activeProject?.workflow.prompt.generatedPrompt ||
    '';
  const tokenStats = estimateTokens(promptText);
  const safetyStatus = scanTextForSensitiveData(promptText).status;
  const blockers = activeProject
    ? activeProject.evaluation.orderedSteps.flatMap((s) =>
        s.blockers.map((b) => ({ step: s.shortTitle, text: b })),
      )
    : [];
  const missing = activeProject
    ? activeProject.evaluation.orderedSteps.flatMap((s) =>
        s.missingInfo.map((m) => ({ step: s.shortTitle, text: m })),
      )
    : [];

  return (
    <aside
      aria-label="Contextual inspector panel"
      style={{ width: `${width}px` }}
      className="relative hidden shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0f172a] xl:flex"
    >
      {/* Left drag resize handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize contextual panel"
        onMouseDown={startResize}
        className="absolute inset-y-0 left-0 w-1.5 cursor-col-resize hover:bg-cyan-500/40"
      />

      <div className="flex h-10 shrink-0 items-center justify-between border-b border-slate-200 px-3 dark:border-slate-800">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Inspector
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Hide contextual panel"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Contextual panel sections"
        className="grid grid-cols-4 border-b border-slate-200 bg-slate-50 p-1 text-[11px] dark:border-slate-800 dark:bg-slate-950"
      >
        {(
          [
            { id: 'context', label: 'Context', Icon: Info },
            { id: 'tokens', label: 'Tokens', Icon: Gauge },
            { id: 'validation', label: 'Checks', Icon: AlertTriangle },
            { id: 'help', label: 'Help', Icon: HelpCircle },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`flex flex-col items-center gap-0.5 rounded py-1 font-semibold cursor-pointer ${
              tab === id
                ? 'bg-white text-cyan-800 shadow-xs dark:bg-slate-800 dark:text-cyan-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {tab === 'context' && (
          <>
            {activeProject ? (
              <div className="space-y-3">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Active Project
                  </div>
                  <div className="mt-1 font-bold text-slate-900 dark:text-white">
                    {activeProject.workflow.projectSetup.name || 'Untitled Project'}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {activeProject.workflow.projectSetup.description || 'No description yet.'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <StatusIndicator
                      tone="info"
                      size="xs"
                      label={`${activeProject.evaluation.completedCount}/${activeProject.evaluation.totalSteps} steps`}
                    />
                    <StatusIndicator
                      tone={activeProject.evaluation.milestones.implementationVerification.completed ? 'success' : 'neutral'}
                      size="xs"
                      label={
                        activeProject.evaluation.milestones.implementationVerification.completed
                          ? 'Verified'
                          : 'Unverified'
                      }
                    />
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Stack &amp; Dependencies
                  </div>
                  <dl className="mt-2 space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Frontend</dt>
                      <dd className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {activeProject.workflow.stackArchitecture.frontend || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Backend</dt>
                      <dd className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {activeProject.workflow.stackArchitecture.backend || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Architecture</dt>
                      <dd className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {activeProject.workflow.stackArchitecture.architecturePattern || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Databases</dt>
                      <dd className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {activeProject.workflow.stackArchitecture.noDatabaseRequired
                          ? 'Stateless'
                          : activeProject.workflow.stackArchitecture.databases.map((d) => d.engine).join(', ') || '—'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Activity className="h-3 w-3" aria-hidden="true" />
                    Recent Activity
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <li>Updated: {new Date(activeProject.updatedAt).toLocaleString()}</li>
                    <li>Drafts saved: {activeProject.workflow.prompt.drafts.length}</li>
                    <li>Verifications: {activeProject.workflow.verification.records.length}</li>
                  </ul>
                </div>
              </div>
            ) : (
              <p className="text-slate-500 dark:text-slate-400">
                Select or open a project to view contextual metadata, stack dependencies, and activity.
              </p>
            )}
          </>
        )}

        {tab === 'tokens' && (
          <div className="space-y-3">
            <TokenCounter
              tokens={tokenStats.tokens}
              maxContextTokens={128_000}
              source="estimated"
              label="Active Project Prompt"
            />
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <div className="flex justify-between">
                <span>Characters</span>
                <span className="font-mono font-semibold">{tokenStats.characters.toLocaleString()}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Words</span>
                <span className="font-mono font-semibold">{tokenStats.words.toLocaleString()}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Data Safety</span>
                <span className="font-semibold capitalize">{safetyStatus}</span>
              </div>
            </div>
          </div>
        )}

        {tab === 'validation' && (
          <div className="space-y-3">
            {!activeProject ? (
              <p className="text-slate-500 dark:text-slate-400">No active project selected.</p>
            ) : blockers.length === 0 && missing.length === 0 ? (
              <StatusIndicator tone="success" label="All workflow checks passed" />
            ) : (
              <>
                {blockers.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                      Blockers ({blockers.length})
                    </div>
                    {blockers.map((b, i) => (
                      <div
                        key={i}
                        className="rounded border border-red-300 bg-red-50 p-2 text-[11px] text-red-900 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200"
                      >
                        <strong className="block">{b.step}</strong>
                        <span>{b.text}</span>
                      </div>
                    ))}
                  </div>
                )}
                {missing.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Remaining Items ({missing.length})
                    </div>
                    {missing.map((m, i) => (
                      <div
                        key={i}
                        className="rounded border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200"
                      >
                        <strong className="block">{m.step}</strong>
                        <span>{m.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'help' && (
          <HelpPanel
            activeRoute={activeRoute}
            onOpenFullHelp={onOpenFullHelp}
            onOpenFeedback={onOpenFeedback}
          />
        )}
      </div>
    </aside>
  );
}
