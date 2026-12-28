import { useRef, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  FolderGit2,
  Layers,
  ListChecks,
  Maximize,
  Settings2,
  ShieldCheck,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { StepId, WorkflowEvaluation, WorkflowState } from '@glider/shared';
import { STATUS_META } from '../StatusBadge';
import { StatusIndicator } from './StatusIndicator';

const STEP_ICONS: Record<StepId, typeof Settings2> = {
  project_setup: Settings2,
  stack_architecture: Layers,
  workspace_git: FolderGit2,
  story_feature: ListChecks,
  prompt: Sparkles,
  verify_results: ShieldCheck,
};

export interface WorkflowViewerProps {
  workflow: WorkflowState;
  evaluation: WorkflowEvaluation;
  selectedStepId: StepId;
  onSelectStep: (stepId: StepId) => void;
  onOpenStep: (stepId: StepId) => void;
}

/**
 * Interactive visual workflow canvas supporting zoom, pan, node selection,
 * contextual tooltips, milestone markers, and feature/story relationship chips.
 */
export function WorkflowViewer({
  workflow,
  evaluation,
  selectedStepId,
  onSelectStep,
  onOpenStep,
}: WorkflowViewerProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setDragging(true);
    dragOrigin.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setPan({
      x: dragOrigin.current.panX + (e.clientX - dragOrigin.current.x),
      y: dragOrigin.current.panY + (e.clientY - dragOrigin.current.y),
    });
  };

  const handleMouseUp = () => setDragging(false);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const stories = workflow.storyFeature.items;

  return (
    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Canvas Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Interactive Workflow Graph
          </span>
          <span className="hidden text-slate-500 dark:text-slate-400 sm:inline">
            Drag canvas to pan · Click any node to inspect · Double-click to open stage
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out workflow map"
            className="rounded border border-slate-300 bg-white p-1 text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="w-11 text-center font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in workflow map"
            className="rounded border border-slate-300 bg-white p-1 text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Reset zoom and pan"
            title="Reset view"
            className="ml-1 inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Maximize className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Zoomable & Pannable Graph Viewport */}
      <div
        role="region"
        aria-label="Project workflow nodes"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`relative overflow-x-auto overflow-y-hidden bg-slate-50/70 p-5 dark:bg-slate-950/70 ${
          dragging ? 'cursor-grabbing select-none' : 'cursor-grab'
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'top left',
          }}
          className="inline-flex min-w-full flex-col gap-4 transition-transform duration-75"
        >
          {/* Primary Pipeline Row */}
          <div className="flex items-stretch gap-2">
            {evaluation.orderedSteps.map((step, idx) => {
              const Icon = STEP_ICONS[step.stepId];
              const meta = STATUS_META[step.status];
              const isSelected = step.stepId === selectedStepId;

              return (
                <div key={step.stepId} className="flex items-stretch gap-2">
                  {idx > 0 && (
                    <div className="flex flex-col items-center justify-center">
                      {step.stepId === 'verify_results' && (
                        <span className="mb-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                          Handoff
                        </span>
                      )}
                      <ArrowRight
                        className={`h-4 w-4 shrink-0 ${
                          evaluation.orderedSteps[idx - 1].status === 'complete'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    aria-pressed={isSelected}
                    title={`${step.title} — ${meta.label}. ${step.summary}`}
                    onClick={() => onSelectStep(step.stepId)}
                    onDoubleClick={() => onOpenStep(step.stepId)}
                    className={`flex w-44 shrink-0 flex-col justify-between rounded-lg border-2 p-3 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-cyan-600 bg-cyan-50/70 shadow-sm dark:border-cyan-400 dark:bg-cyan-950/45'
                        : `${meta.ringClass} bg-white hover:border-cyan-500/70 dark:bg-slate-900`
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-200 bg-slate-100 font-mono text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {step.order}
                        </span>
                        <Icon className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                      </div>
                      <div className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
                        {step.title}
                      </div>
                      <div className="mt-1.5">
                        <StatusIndicator stepStatus={step.status} size="xs" />
                      </div>
                      <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {step.summary}
                      </p>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-200 pt-2 text-[10px] font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      <span>{step.decisions.length} decisions</span>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenStep(step.stepId);
                        }}
                        className="inline-flex items-center gap-0.5 text-cyan-800 hover:underline dark:text-cyan-300"
                      >
                        Open
                        <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Story & Feature Relationships Strip */}
          {stories.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Linked Features &amp; Stories ({stories.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {stories.map((item) => {
                  const isActive = item.id === workflow.storyFeature.activeItemId;
                  const verified = item.acceptanceCriteria.filter((c) => c.verified).length;
                  const total = item.acceptanceCriteria.filter((c) => c.text.trim()).length;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenStep('story_feature')}
                      className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        isActive
                          ? 'border-cyan-600 bg-cyan-50 text-cyan-950 dark:border-cyan-400 dark:bg-cyan-950/50 dark:text-cyan-100'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span className="uppercase text-[9px] font-bold opacity-75">{item.kind}</span>
                      <span className="max-w-[180px] truncate">{item.title || 'Untitled item'}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        {verified}/{total} AC
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
