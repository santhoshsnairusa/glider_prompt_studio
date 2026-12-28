import { useState } from 'react';
import { BookOpen, Bot, Bug, CheckSquare, Loader2, Plus, Sparkles, Square, Trash2 } from 'lucide-react';
import {
  createWorkItem,
  getActiveWorkItem,
  type StepEvaluation,
  type StoryFeatureData,
  type WorkflowState,
  type WorkItem,
  type WorkItemKind,
  type WorkItemPriority,
} from '@glider/shared';
import { api, type AiRequestOverride, type AiStatusResponse } from '../../api';
import { BlockerManager, MissingInfoCallout } from '../StatusBadge';

interface StoryFeatureStepProps {
  workflow: WorkflowState;
  evaluation: StepEvaluation;
  aiStatus?: AiStatusResponse | null;
  aiOverride?: AiRequestOverride;
  onNotify?: (message: string) => void;
  onChange: (next: StoryFeatureData) => void;
}

const KIND_META: Record<WorkItemKind, { label: string; badge: string; Icon: typeof Sparkles }> = {
  story: {
    label: 'Story',
    badge:
      'bg-sky-100 text-sky-950 border-sky-500 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/50',
    Icon: BookOpen,
  },
  feature: {
    label: 'Feature',
    badge:
      'bg-indigo-100 text-indigo-950 border-indigo-500 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/50',
    Icon: Sparkles,
  },
  bugfix: {
    label: 'Bug Fix',
    badge:
      'bg-rose-100 text-rose-950 border-rose-500 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/50',
    Icon: Bug,
  },
};

export function StoryFeatureStep({
  workflow,
  evaluation,
  aiStatus,
  aiOverride,
  onNotify,
  onChange,
}: StoryFeatureStepProps) {
  const data = workflow.storyFeature;
  const activeItem = getActiveWorkItem(workflow) || createWorkItem();
  const [newCriterion, setNewCriterion] = useState('');
  const [suggestingAi, setSuggestingAi] = useState(false);

  const handleAiSuggestStory = async () => {
    if (!activeItem.title.trim() && !activeItem.summary.trim()) {
      onNotify?.('Enter a title or description first so Nexa AI can suggest acceptance criteria.');
      return;
    }
    setSuggestingAi(true);
    try {
      const stackSummary = [
        workflow.stackArchitecture.frontend,
        workflow.stackArchitecture.backend,
        workflow.stackArchitecture.architecturePattern,
      ]
        .filter(Boolean)
        .join(', ');

      const res = await api.suggestStoryWithAi({
        kind: activeItem.kind,
        title: activeItem.title,
        summary: activeItem.summary,
        projectName: workflow.projectSetup.name || undefined,
        stackSummary: stackSummary || undefined,
        existingCriteria: activeItem.acceptanceCriteria.map((c) => c.text),
        endpointUrl: aiOverride?.endpointUrl,
        model: aiOverride?.model,
      });

      const existingSet = new Set(
        activeItem.acceptanceCriteria.map((c) => c.text.trim().toLowerCase()),
      );
      const addedCriteria = res.acceptanceCriteria
        .filter((text) => text && !existingSet.has(text.trim().toLowerCase()))
        .map((text, idx) => ({
          id: `ac-ai-${Date.now().toString(36)}-${idx}`,
          text,
          verified: false,
        }));

      updateActiveItem((item) => ({
        ...item,
        summary: item.summary.trim() ? item.summary : res.refinedSummary || item.summary,
        impactedAreas: item.impactedAreas.trim() ? item.impactedAreas : res.impactedAreas || item.impactedAreas,
        technicalConstraints: item.technicalConstraints.trim()
          ? item.technicalConstraints
          : res.technicalConstraints || item.technicalConstraints,
        nonGoals: item.nonGoals.trim() ? item.nonGoals : res.nonGoals || item.nonGoals,
        acceptanceCriteria: [...item.acceptanceCriteria, ...addedCriteria],
      }));

      onNotify?.(
        `Added ${addedCriteria.length} AI-suggested acceptance criteria via Nexa AI Model`,
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to generate AI suggestions');
    } finally {
      setSuggestingAi(false);
    }
  };

  const updateActiveItem = (updater: (item: WorkItem) => WorkItem) => {
    const exists = data.items.some((i) => i.id === activeItem.id);
    const updatedItem = { ...updater(activeItem), updatedAt: new Date().toISOString() };
    const nextItems = exists
      ? data.items.map((i) => (i.id === activeItem.id ? updatedItem : i))
      : [...data.items, updatedItem];
    onChange({
      ...data,
      items: nextItems,
      activeItemId: updatedItem.id,
    });
  };

  const addNewWorkItem = (kind: WorkItemKind) => {
    const item = createWorkItem({ kind });
    onChange({
      ...data,
      items: [...data.items, item],
      activeItemId: item.id,
    });
  };

  const deleteWorkItem = (id: string) => {
    if (data.items.length <= 1) return;
    const remaining = data.items.filter((i) => i.id !== id);
    onChange({
      ...data,
      items: remaining,
      activeItemId: data.activeItemId === id ? remaining[0].id : data.activeItemId,
    });
  };

  const addCriterion = () => {
    const text = newCriterion.trim();
    if (!text) return;
    updateActiveItem((item) => ({
      ...item,
      acceptanceCriteria: [
        ...item.acceptanceCriteria,
        {
          id: `ac-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          text,
          verified: false,
        },
      ],
    }));
    setNewCriterion('');
  };

  const labelClass = 'block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300';
  const inputClass =
    'mt-1.5 w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400';

  return (
    <div className="space-y-6">
      <MissingInfoCallout missingInfo={evaluation.missingInfo} blockers={evaluation.blockers} />

      {/* Work item switcher */}
      <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/65">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Work Items ({data.items.length})</h3>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Select the active story, feature, or bug fix used for prompt generation and verification.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['story', 'feature', 'bugfix'] as WorkItemKind[]).map((kind) => {
              const meta = KIND_META[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => addNewWorkItem(kind)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 hover:border-indigo-600 hover:text-indigo-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-indigo-400 cursor-pointer"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  New {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {data.items.map((item) => {
            const isSelected = item.id === activeItem.id;
            const meta = KIND_META[item.kind];
            const Icon = meta.Icon;
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => onChange({ ...data, activeItemId: item.id })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onChange({ ...data, activeItemId: item.id });
                  }
                }}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-100 text-indigo-950 font-semibold dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-slate-500'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="max-w-[200px] truncate font-semibold">
                  {item.title.trim() || `Untitled ${meta.label}`}
                </span>
                <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {item.acceptanceCriteria.length} AC
                </span>
                {data.items.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteWorkItem(item.id);
                    }}
                    aria-label={`Delete ${item.title || meta.label}`}
                    className="rounded p-0.5 text-slate-600 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-300 cursor-pointer"
                    title="Delete work item"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Work Item Form */}
      <div className="space-y-4 rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/50 dark:shadow-none">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-3">
            <span className={labelClass}>Item Type</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5" role="group" aria-label="Work item type">
              {(['story', 'feature', 'bugfix'] as WorkItemKind[]).map((kind) => {
                const meta = KIND_META[kind];
                const active = activeItem.kind === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateActiveItem((i) => ({ ...i, kind }))}
                    className={`rounded-lg border px-2 py-2 text-xs font-bold transition cursor-pointer ${
                      active
                        ? meta.badge
                        : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-7">
            <label htmlFor="wi-title" className={labelClass}>
              Title <span className="text-rose-700 dark:text-rose-400">*</span>
            </label>
            <input
              id="wi-title"
              type="text"
              value={activeItem.title}
              onChange={(e) => updateActiveItem((i) => ({ ...i, title: e.target.value }))}
              placeholder="e.g., Add OAuth login flow and session refresh"
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="wi-priority" className={labelClass}>
              Priority
            </label>
            <select
              id="wi-priority"
              value={activeItem.priority}
              onChange={(e) =>
                updateActiveItem((i) => ({ ...i, priority: e.target.value as WorkItemPriority }))
              }
              className={inputClass}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="wi-summary" className={labelClass}>
            Description / Problem Statement <span className="text-rose-700 dark:text-rose-400">*</span>
          </label>
          <textarea
            id="wi-summary"
            rows={3}
            value={activeItem.summary}
            onChange={(e) => updateActiveItem((i) => ({ ...i, summary: e.target.value }))}
            placeholder="Describe user context, expected behavior, or reproduction steps for a bug fix..."
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="wi-impacted" className={labelClass}>
              Impacted Modules / Files
            </label>
            <input
              id="wi-impacted"
              type="text"
              value={activeItem.impactedAreas}
              onChange={(e) => updateActiveItem((i) => ({ ...i, impactedAreas: e.target.value }))}
              placeholder="server/src/routes, client/src/..."
              className={`${inputClass} text-xs`}
            />
          </div>
          <div>
            <label htmlFor="wi-constraints" className={labelClass}>
              Technical Constraints
            </label>
            <input
              id="wi-constraints"
              type="text"
              value={activeItem.technicalConstraints}
              onChange={(e) => updateActiveItem((i) => ({ ...i, technicalConstraints: e.target.value }))}
              placeholder="Backwards compatible, p95 < 150ms..."
              className={`${inputClass} text-xs`}
            />
          </div>
          <div>
            <label htmlFor="wi-nongoals" className={labelClass}>
              Non-Goals (Out of Scope)
            </label>
            <input
              id="wi-nongoals"
              type="text"
              value={activeItem.nonGoals}
              onChange={(e) => updateActiveItem((i) => ({ ...i, nonGoals: e.target.value }))}
              placeholder="No billing changes..."
              className={`${inputClass} text-xs`}
            />
          </div>
        </div>

        {/* Acceptance Criteria */}
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="new-ac-input" className={labelClass}>
              Acceptance Criteria <span className="text-rose-700 dark:text-rose-400">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={suggestingAi || (!activeItem.title.trim() && !activeItem.summary.trim())}
                onClick={() => void handleAiSuggestStory()}
                title={
                  aiStatus?.connected
                    ? 'Generate acceptance criteria & scoping notes with Nexa AI Model'
                    : 'Generate acceptance criteria with Nexa AI Model service'
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-600/50 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-900 hover:bg-cyan-100 disabled:opacity-45 dark:border-cyan-400/40 dark:bg-cyan-950/40 dark:text-cyan-200 dark:hover:bg-cyan-900/50 cursor-pointer"
              >
                {suggestingAi ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {suggestingAi ? 'Generating...' : 'AI Suggest Criteria'}
              </button>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {activeItem.acceptanceCriteria.length} criteria defined (reused in Prompt &amp; Verify results)
              </span>
            </div>
          </div>

          <div className="mt-2.5 flex gap-2">
            <input
              id="new-ac-input"
              type="text"
              value={newCriterion}
              onChange={(e) => setNewCriterion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCriterion();
                }
              }}
              placeholder="e.g., Given a saved workflow, switching tabs displays identical statuses and decisions."
              className="flex-1 rounded-lg border border-slate-400 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
            />
            <button
              type="button"
              onClick={addCriterion}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Criterion
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {activeItem.acceptanceCriteria.length === 0 && (
              <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
                No acceptance criteria added yet. Add at least one measurable criterion above.
              </div>
            )}

            {activeItem.acceptanceCriteria.map((ac, idx) => (
              <div
                key={ac.id}
                className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
              >
                <button
                  type="button"
                  aria-label={`Toggle criterion ${idx + 1} verified`}
                  aria-pressed={ac.verified}
                  onClick={() =>
                    updateActiveItem((item) => ({
                      ...item,
                      acceptanceCriteria: item.acceptanceCriteria.map((c) =>
                        c.id === ac.id ? { ...c, verified: !c.verified } : c,
                      ),
                    }))
                  }
                  className="text-slate-600 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400 cursor-pointer"
                  title="Toggle verification check"
                >
                  {ac.verified ? (
                    <CheckSquare className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Square className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <span className="w-5 font-mono text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  aria-label={`Acceptance criterion ${idx + 1}`}
                  value={ac.text}
                  onChange={(e) =>
                    updateActiveItem((item) => ({
                      ...item,
                      acceptanceCriteria: item.acceptanceCriteria.map((c) =>
                        c.id === ac.id ? { ...c, text: e.target.value } : c,
                      ),
                    }))
                  }
                  className="flex-1 bg-transparent text-sm text-slate-900 focus:outline-none dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateActiveItem((item) => ({
                      ...item,
                      acceptanceCriteria: item.acceptanceCriteria.filter((c) => c.id !== ac.id),
                    }))
                  }
                  aria-label={`Remove criterion ${idx + 1}`}
                  className="rounded p-1 text-slate-600 hover:bg-rose-100 hover:text-rose-800 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-200 cursor-pointer"
                  title="Remove criterion"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <BlockerManager
        blockers={data.blockers}
        onChange={(blockers) => onChange({ ...data, blockers })}
      />
    </div>
  );
}
