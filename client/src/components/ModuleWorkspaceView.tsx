import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Copy,
  FolderPlus,
  Loader2,
  Plus,
  Share2,
  Sparkles,
} from 'lucide-react';
import {
  STACK_PRESETS,
  createBlankWorkflow,
  createWorkItem,
  type AuthUser,
  type WorkflowState,
} from '@glider/shared';
import { api, type AiRequestOverride, type AiStatusResponse, type EvaluatedProject } from '../api';
import {
  EDITIONS,
  resolveEditionFromPlan,
  type AppRouteId,
} from '../design-system/entitlements';
import {
  EmptyState,
  FeatureGate,
  PageHeader,
  PromptViewer,
  StandardDataGrid,
  StatusIndicator,
  TextArea,
  TextInput,
  TokenCounter,
  WorkspacePanel,
  type DataGridColumn,
} from './ui';

export interface ModuleWorkspaceViewProps {
  route:
    | 'brainstorm_studio'
    | 'templates'
    | 'blueprints'
    | 'prompt_library'
    | 'project_knowledge'
    | 'usage_analytics'
    | 'team_management';
  user: AuthUser;
  projects: EvaluatedProject[];
  activeProject: EvaluatedProject | null;
  aiStatus?: AiStatusResponse | null;
  aiOverride?: AiRequestOverride;
  onBackHome: () => void;
  onNavigate: (route: AppRouteId) => void;
  onSelectProject: (projectId: string) => void;
  onImportWorkflow: (wf: WorkflowState) => Promise<void>;
  onAddStoryToActiveProject?: (title: string, summary: string) => void;
  onOpenShareModal?: () => void;
  onNotify: (msg: string) => void;
}

interface PromptLibraryEntry {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  kind: 'Active Prompt' | 'Saved Draft';
  tokens: number;
  savedAt: string;
  content: string;
}

export function ModuleWorkspaceView({
  route,
  user,
  projects,
  activeProject,
  aiStatus,
  aiOverride,
  onBackHome,
  onNavigate,
  onSelectProject,
  onImportWorkflow,
  onAddStoryToActiveProject,
  onOpenShareModal,
  onNotify,
}: ModuleWorkspaceViewProps) {
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaNotes, setIdeaNotes] = useState('');
  const [brainstormingAi, setBrainstormingAi] = useState(false);
  const [aiBrainstormResult, setAiBrainstormResult] = useState<{
    refinedTitle: string;
    refinedSummary: string;
    stories: { title: string; summary: string; acceptanceCriteria: string[] }[];
    tradeoffs: string[];
    model: string;
  } | null>(null);
  const [previewPromptEntry, setPreviewPromptEntry] = useState<PromptLibraryEntry | null>(null);

  const handleAiBrainstorm = async () => {
    if (!ideaTitle.trim() && !ideaNotes.trim()) {
      onNotify('Enter an idea title or notes before running Nexa AI Brainstorm.');
      return;
    }
    setBrainstormingAi(true);
    try {
      const stackSummary = activeProject
        ? [
            activeProject.workflow.stackArchitecture.frontend,
            activeProject.workflow.stackArchitecture.backend,
            activeProject.workflow.stackArchitecture.architecturePattern,
          ]
            .filter(Boolean)
            .join(', ')
        : undefined;
      const res = await api.brainstormWithAi({
        title: ideaTitle.trim() || 'Untitled Capability',
        notes: ideaNotes.trim(),
        projectName: activeProject?.workflow.projectSetup.name || undefined,
        stackSummary,
        endpointUrl: aiOverride?.endpointUrl,
        model: aiOverride?.model,
      });
      setAiBrainstormResult(res);
      if (!ideaTitle.trim()) setIdeaTitle(res.refinedTitle);
      if (!ideaNotes.trim()) setIdeaNotes(res.refinedSummary);
      onNotify(`Generated ${res.stories.length} story candidates via Nexa AI Model`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to brainstorm with Nexa AI Model');
    } finally {
      setBrainstormingAi(false);
    }
  };

  const promptEntries = useMemo<PromptLibraryEntry[]>(() => {
    const list: PromptLibraryEntry[] = [];
    for (const p of projects) {
      const name = p.workflow.projectSetup.name || 'Untitled Project';
      const current = p.workflow.prompt.editedPrompt || p.workflow.prompt.generatedPrompt;
      if (current.trim()) {
        list.push({
          id: `${p.id}-active`,
          projectId: p.id,
          projectName: name,
          title: 'Active Coding Prompt',
          kind: 'Active Prompt',
          tokens: p.evaluation.milestones.promptGeneration.tokenEstimate,
          savedAt: p.workflow.prompt.generatedAt || p.updatedAt,
          content: current,
        });
      }
      for (const d of p.workflow.prompt.drafts) {
        list.push({
          id: `${p.id}-${d.id}`,
          projectId: p.id,
          projectName: name,
          title: d.title,
          kind: 'Saved Draft',
          tokens: d.tokenEstimate,
          savedAt: d.savedAt,
          content: d.content,
        });
      }
    }
    return list.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }, [projects]);

  const promptColumns: DataGridColumn<PromptLibraryEntry>[] = [
    {
      id: 'title',
      header: 'Prompt / Draft',
      sortValue: (r) => r.title,
      searchValue: (r) => `${r.title} ${r.projectName} ${r.content}`,
      accessor: (r) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">{r.title}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.projectName}</div>
        </div>
      ),
    },
    {
      id: 'kind',
      header: 'Type',
      sortValue: (r) => r.kind,
      accessor: (r) => (
        <StatusIndicator size="xs" tone={r.kind === 'Active Prompt' ? 'info' : 'neutral'} label={r.kind} />
      ),
    },
    {
      id: 'tokens',
      header: 'Est. Tokens',
      sortValue: (r) => r.tokens,
      accessor: (r) => <TokenCounter compact tokens={r.tokens} source="estimated" />,
    },
    {
      id: 'savedAt',
      header: 'Updated',
      sortValue: (r) => r.savedAt,
      accessor: (r) => (
        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
          {new Date(r.savedAt).toLocaleString()}
        </span>
      ),
    },
  ];

  const backButton = (
    <button
      type="button"
      onClick={onBackHome}
      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      Dashboard
    </button>
  );

  if (route === 'brainstorm_studio') {
    return (
      <div className="space-y-6 pb-8">
        <PageHeader
          breadcrumbs={[{ label: 'Engineering' }, { label: 'Brainstorm Studio' }]}
          title="Brainstorm Studio"
          description="Structure feature ideas, scope constraints, and promote them directly into your active project's backlog."
          actions={backButton}
        />
        <FeatureGate
          plan={user.plan}
          feature="brainstorm_studio"
          featureName="Brainstorm Studio"
          description="Structured ideation and story promotion are available on Advanced and Transform editions."
          onViewSubscription={() => onNavigate('subscription')}
        >
          <WorkspacePanel
            title="Promote Idea to Feature / Story"
            subtitle={
              activeProject
                ? `Target project: ${activeProject.workflow.projectSetup.name}`
                : 'Select a project in the top header to promote brainstormed ideas directly into Features & Stories.'
            }
          >
            <div className="space-y-3">
              <TextInput
                label="Idea / Capability Title"
                value={ideaTitle}
                onChange={setIdeaTitle}
                placeholder="e.g., Role-based audit log export"
                required
              />
              <TextArea
                label="Context, Trade-Offs & Scope Notes"
                value={ideaNotes}
                onChange={setIdeaNotes}
                rows={4}
                placeholder="Describe problem statement, constraints, and non-goals..."
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!activeProject || !ideaTitle.trim()}
                  onClick={() => {
                    if (!activeProject || !ideaTitle.trim()) return;
                    onAddStoryToActiveProject?.(ideaTitle.trim(), ideaNotes.trim());
                    setIdeaTitle('');
                    setIdeaNotes('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-45 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add to Active Project Stories
                </button>
                <button
                  type="button"
                  disabled={brainstormingAi || (!ideaTitle.trim() && !ideaNotes.trim())}
                  onClick={() => void handleAiBrainstorm()}
                  title={
                    aiStatus?.connected
                      ? 'Expand into structured stories & trade-offs with Nexa AI Model'
                      : 'Expand idea with Nexa AI Model service'
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-cyan-600/50 bg-cyan-50 px-3.5 py-2 text-xs font-semibold text-cyan-900 hover:bg-cyan-100 disabled:opacity-45 dark:border-cyan-400/45 dark:bg-cyan-950/40 dark:text-cyan-200 cursor-pointer"
                >
                  {brainstormingAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {brainstormingAi ? 'Brainstorming (Nexa AI)...' : 'AI Expand Idea'}
                </button>
              </div>

              {aiBrainstormResult && (
                <div className="mt-4 space-y-3 rounded-lg border border-cyan-500/35 bg-cyan-50/40 p-3.5 dark:bg-cyan-950/20">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      AI Breakdown — {aiBrainstormResult.refinedTitle}
                    </div>
                    <span className="font-mono text-[10px] text-cyan-800 dark:text-cyan-300">
                      Nexa AI Model
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {aiBrainstormResult.refinedSummary}
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {aiBrainstormResult.stories.map((st, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col justify-between gap-2 rounded-md border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">{st.title}</div>
                          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">{st.summary}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!activeProject}
                          onClick={() => {
                            if (!activeProject) return;
                            const criteriaBlock = st.acceptanceCriteria.length
                              ? `\n\nSuggested Acceptance Criteria:\n- ${st.acceptanceCriteria.join('\n- ')}`
                              : '';
                            onAddStoryToActiveProject?.(st.title, `${st.summary}${criteriaBlock}`);
                          }}
                          className="inline-flex w-fit items-center gap-1 rounded border border-cyan-600/50 bg-cyan-50 px-2.5 py-1 text-[11px] font-semibold text-cyan-900 hover:bg-cyan-100 disabled:opacity-45 dark:bg-cyan-950/40 dark:text-cyan-200 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          Promote Story
                        </button>
                      </div>
                    ))}
                  </div>
                  {aiBrainstormResult.tradeoffs.length > 0 && (
                    <div className="text-[11px] text-slate-700 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">Trade-offs &amp; Risks:</strong>{' '}
                      {aiBrainstormResult.tradeoffs.join(' · ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </WorkspacePanel>
        </FeatureGate>
      </div>
    );
  }

  if (route === 'blueprints' || route === 'templates') {
    return (
      <div className="space-y-6 pb-8">
        <PageHeader
          breadcrumbs={[
            { label: 'Resources' },
            { label: route === 'blueprints' ? 'Blueprints' : 'Templates' },
          ]}
          title={route === 'blueprints' ? 'Architecture Blueprints' : 'Project Templates'}
          description="Launch pre-configured stack and architecture blueprints directly into a new project workspace."
          actions={backButton}
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {STACK_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{preset.name}</h3>
                  <StatusIndicator size="xs" tone="info" label={preset.architecturePattern} />
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{preset.tagline}</p>
                <dl className="mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <div>
                    <strong>Frontend:</strong> {preset.frontend || 'None'}
                  </div>
                  <div>
                    <strong>Backend:</strong> {preset.backend || 'None'}
                  </div>
                  <div>
                    <strong>API:</strong> {preset.apiStyle}
                  </div>
                </dl>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const wf = createBlankWorkflow(`${preset.name} Project`, '');
                  wf.stackArchitecture = {
                    ...wf.stackArchitecture,
                    mode: 'preset',
                    presetId: preset.id,
                    frontend: preset.frontend,
                    frontendLanguage: preset.frontendLanguage,
                    styling: preset.styling,
                    stateManagement: preset.stateManagement,
                    backend: preset.backend,
                    backendLanguage: preset.backendLanguage,
                    apiStyle: preset.apiStyle,
                    architecturePattern: preset.architecturePattern,
                    databases: preset.databases.map((d, idx) => ({
                      ...d,
                      id: `db-${idx + 1}`,
                    })),
                    noDatabaseRequired: preset.databases.length === 0,
                    authentication: preset.authentication,
                    testingStrategy: preset.testingStrategy,
                    deploymentTarget: preset.deploymentTarget,
                  };
                  wf.storyFeature.items = [createWorkItem({ title: 'Initial implementation milestone' })];
                  wf.storyFeature.activeItemId = wf.storyFeature.items[0].id;
                  await onImportWorkflow(wf);
                }}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Use Blueprint
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (route === 'prompt_library') {
    return (
      <div className="space-y-6 pb-8">
        <PageHeader
          breadcrumbs={[{ label: 'Resources' }, { label: 'Prompt Library' }]}
          title="Prompt Library"
          description="All active coding prompts and saved drafts across your registered projects."
          actions={backButton}
        />

        <WorkspacePanel title={`Prompts & Drafts (${promptEntries.length})`}>
          <StandardDataGrid
            rows={promptEntries}
            columns={promptColumns}
            getRowId={(r) => r.id}
            searchPlaceholder="Search prompts by title, project, or content..."
            exportFileName="glider-prompt-library"
            emptyTitle="No saved prompts yet"
            emptyDescription="Generate a prompt inside any project's Prompt Builder to see it listed here."
            renderRowActions={(r) => (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewPromptEntry(r)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                >
                  Inspect
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(r.content);
                    onNotify(`Copied "${r.title}"`);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProject(r.projectId)}
                  className="rounded bg-cyan-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                >
                  Open Project
                </button>
              </div>
            )}
          />
        </WorkspacePanel>

        {previewPromptEntry && (
          <WorkspacePanel
            title={`Prompt Preview — ${previewPromptEntry.title}`}
            subtitle={`${previewPromptEntry.projectName} · ${previewPromptEntry.kind}`}
            headerRight={
              <button
                type="button"
                onClick={() => setPreviewPromptEntry(null)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                Close Preview
              </button>
            }
          >
            <PromptViewer
              text={previewPromptEntry.content}
              showLegend
              showCopyButton
              maxHeightClass="max-h-96"
              ariaLabel={`${previewPromptEntry.title} semantic prompt viewer`}
            />
          </WorkspacePanel>
        )}
      </div>
    );
  }

  if (route === 'project_knowledge') {
    return (
      <div className="space-y-6 pb-8">
        <PageHeader
          breadcrumbs={[{ label: 'Resources' }, { label: 'Project Knowledge' }]}
          title="Project Knowledge Base"
          description="Consolidated architecture notes, goals, and constraints across your registered workspaces."
          actions={backButton}
        />
        <FeatureGate
          plan={user.plan}
          feature="project_knowledge"
          featureName="Project Knowledge"
          description="Centralized architecture decisions, impact analysis, and searchable workspace context are available on Advanced and Transform editions."
          onViewSubscription={() => onNavigate('subscription')}
        >
          {projects.length === 0 ? (
            <EmptyState title="No project knowledge recorded yet" description="Create or import a project to populate project knowledge." />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {projects.map((p) => (
                <WorkspacePanel
                  key={p.id}
                  title={p.workflow.projectSetup.name || 'Untitled Project'}
                  subtitle={p.workflow.stackArchitecture.architecturePattern || 'Architecture unspecified'}
                  headerRight={
                    <button
                      type="button"
                      onClick={() => onSelectProject(p.id)}
                      className="text-xs font-semibold text-cyan-800 hover:underline dark:text-cyan-300 cursor-pointer"
                    >
                      Open
                    </button>
                  }
                >
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {p.workflow.stackArchitecture.architectureNotes ||
                      p.workflow.projectSetup.description ||
                      'No architecture notes recorded yet.'}
                  </p>
                </WorkspacePanel>
              ))}
            </div>
          )}
        </FeatureGate>
      </div>
    );
  }

  if (route === 'usage_analytics') {
    const verifiedCount = projects.filter(
      (p) => p.evaluation.milestones.implementationVerification.completed,
    ).length;
    const totalDrafts = projects.reduce((acc, p) => acc + p.workflow.prompt.drafts.length, 0);
    const totalEstTokens = projects.reduce(
      (acc, p) => acc + p.evaluation.milestones.promptGeneration.tokenEstimate,
      0,
    );

    return (
      <div className="space-y-6 pb-8">
        <PageHeader
          breadcrumbs={[{ label: 'Administration' }, { label: 'Usage and Analytics' }]}
          title="Usage & Analytics"
          description="Live metrics computed from your registered workspaces, drafts, and verification outcomes."
          actions={backButton}
        />
        <FeatureGate
          plan={user.plan}
          feature="usage_analytics"
          featureName="Usage & Analytics"
          description="Workspace throughput, estimated token volume, and verification completion analytics are available on Advanced and Transform editions."
          onViewSubscription={() => onNavigate('subscription')}
        >
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <WorkspacePanel title="Projects">
              <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white">{projects.length}</div>
            </WorkspacePanel>
            <WorkspacePanel title="Verified Projects">
              <div className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                {verifiedCount}
              </div>
            </WorkspacePanel>
            <WorkspacePanel title="Saved Drafts">
              <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white">{totalDrafts}</div>
            </WorkspacePanel>
            <WorkspacePanel title="Est. Active Tokens">
              <div className="font-mono text-2xl font-bold text-cyan-700 dark:text-cyan-400">
                ~{totalEstTokens.toLocaleString()}
              </div>
            </WorkspacePanel>
          </div>
        </FeatureGate>
      </div>
    );
  }

  // team_management
  const edition = resolveEditionFromPlan(user.plan);
  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[{ label: 'Administration' }, { label: 'Team Management' }]}
        title="Team Management & Sharing"
        description="Manage collaborator access across shared projects."
        actions={
          <>
            {activeProject && onOpenShareModal && (
              <button
                type="button"
                onClick={onOpenShareModal}
                className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Share Active Project
              </button>
            )}
            {backButton}
          </>
        }
      />
      <FeatureGate
        plan={user.plan}
        feature="team_management"
        featureName="Team Management & Project Sharing"
        description={`Current edition: ${edition.label}. Upgrade to ${EDITIONS.advanced.label} or ${EDITIONS.transform.label} to share workspaces with editor or viewer roles.`}
        onViewSubscription={() => onNavigate('subscription')}
      >
        <WorkspacePanel
          title="Shared Projects Overview"
          subtitle="Collaborator access is enforced on both frontend and backend APIs."
        >
          <div className="space-y-2">
            {projects.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {p.workflow.projectSetup.name || 'Untitled Project'}
                  </span>
                  <span className="ml-2 text-slate-500 dark:text-slate-400">
                    {(p.sharedWith?.length || 0)} collaborator(s)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusIndicator size="xs" tone="info" label={p.accessRole || 'owner'} />
                  <button
                    type="button"
                    onClick={() => onSelectProject(p.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-800 hover:underline dark:text-cyan-300 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Open
                  </button>
                </div>
              </div>
            ))}
          </div>
        </WorkspacePanel>
      </FeatureGate>
    </div>
  );
}
