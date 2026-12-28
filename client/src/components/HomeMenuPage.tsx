import { useMemo } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  FolderOpen,
  FolderPlus,
  Lightbulb,
  Lock,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { UserPlan } from '@glider/shared';
import type { EvaluatedProject } from '../api';
import {
  getRequiredEditionForFeature,
  hasEntitlement,
  resolveEditionFromPlan,
  type AppRouteId,
  type FeatureKey,
} from '../design-system/entitlements';
import {
  EmptyState,
  PageHeader,
  StandardDataGrid,
  StatusIndicator,
  TokenCounter,
  WorkspacePanel,
  type DataGridColumn,
} from './ui';

interface HomeMenuPageProps {
  userName: string;
  userPlan?: UserPlan;
  projects: EvaluatedProject[];
  storageMode: 'mongodb' | 'local-fallback' | 'unknown';
  localFolderName?: string;
  onNewProject: () => void;
  onOpenProjectMenu: () => void;
  onOpenReverseEngineering: () => void;
  onOpenPromptOptimizer: () => void;
  onNavigate: (route: AppRouteId) => void;
  onSelectProject: (projectId: string) => void;
}

interface PrimaryActionDef {
  id: string;
  title: string;
  description: string;
  icon: typeof FolderPlus;
  feature?: FeatureKey;
  onClick: () => void;
}

export function HomeMenuPage({
  userName,
  userPlan,
  projects,
  storageMode,
  localFolderName,
  onNewProject,
  onOpenProjectMenu,
  onOpenReverseEngineering,
  onOpenPromptOptimizer,
  onNavigate,
  onSelectProject,
}: HomeMenuPageProps) {
  const edition = resolveEditionFromPlan(userPlan);

  const primaryActions: PrimaryActionDef[] = [
    {
      id: 'new_project',
      title: 'New Project',
      description: 'Create a guided workspace with stack presets, architecture, Git setup, stories, and prompts.',
      icon: FolderPlus,
      onClick: onNewProject,
    },
    {
      id: 'open_project',
      title: 'Open Project',
      description: 'Reopen registered projects or import existing local .glider/workflow.json workspaces.',
      icon: FolderOpen,
      onClick: onOpenProjectMenu,
    },
    {
      id: 'reverse_engineering',
      title: 'Open with Reverse Engineering',
      description: 'Scan a local folder or Git repo read-only to extract stack, APIs, schemas, and stories.',
      icon: ScanSearch,
      feature: 'static_reverse_engineering',
      onClick: onOpenReverseEngineering,
    },
    {
      id: 'prompt_optimizer',
      title: 'Prompt Optimizer',
      description: 'Analyze and optimize any prompt side by side with token estimates and Data Safety Shield.',
      icon: Wand2,
      feature: 'prompt_optimizer_basic',
      onClick: onOpenPromptOptimizer,
    },
    {
      id: 'project_transformation',
      title: 'Project Transformation',
      description: 'Plan technology migrations, architecture modernization, gap analysis, and rollback steps.',
      icon: ArrowLeftRight,
      feature: 'project_transformation',
      onClick: () => onNavigate('project_transformation'),
    },
    {
      id: 'brainstorm_studio',
      title: 'Brainstorm Studio',
      description: 'Capture engineering ideas, compare trade-offs, and promote structured items into stories.',
      icon: Lightbulb,
      feature: 'brainstorm_studio',
      onClick: () => onNavigate('brainstorm_studio'),
    },
  ];

  const recentProjects = useMemo(
    () => [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [projects],
  );

  const recentPrompts = useMemo(
    () =>
      recentProjects
        .filter((p) => Boolean((p.workflow.prompt.editedPrompt || p.workflow.prompt.generatedPrompt).trim()))
        .slice(0, 4),
    [recentProjects],
  );

  const pendingVerifications = useMemo(
    () =>
      recentProjects
        .filter(
          (p) =>
            p.evaluation.milestones.promptGeneration.completed &&
            !p.evaluation.milestones.implementationVerification.completed,
        )
        .slice(0, 5),
    [recentProjects],
  );

  const totalEstimatedTokens = useMemo(
    () =>
      projects.reduce(
        (acc, p) => acc + (p.evaluation.milestones.promptGeneration.tokenEstimate || 0),
        0,
      ),
    [projects],
  );

  const projectColumns: DataGridColumn<EvaluatedProject>[] = [
    {
      id: 'name',
      header: 'Project',
      sortValue: (p) => p.workflow.projectSetup.name || 'Untitled Project',
      searchValue: (p) =>
        `${p.workflow.projectSetup.name} ${p.workflow.projectSetup.description} ${p.workflow.stackArchitecture.frontend} ${p.workflow.stackArchitecture.backend}`,
      accessor: (p) => (
        <div className="min-w-0">
          <div className="font-semibold text-slate-900 dark:text-white">
            {p.workflow.projectSetup.name.trim() || 'Untitled Project'}
          </div>
          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {[p.workflow.stackArchitecture.frontend, p.workflow.stackArchitecture.backend]
              .filter(Boolean)
              .join(' + ') || 'Stack not configured'}
          </div>
        </div>
      ),
    },
    {
      id: 'progress',
      header: 'Progress',
      sortValue: (p) => p.evaluation.progressPercent,
      accessor: (p) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-cyan-600 dark:bg-cyan-400"
              style={{ width: `${p.evaluation.progressPercent}%` }}
            />
          </div>
          <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
            {p.evaluation.completedCount}/{p.evaluation.totalSteps}
          </span>
        </div>
      ),
    },
    {
      id: 'prompt',
      header: 'Prompt',
      sortValue: (p) => (p.evaluation.milestones.promptGeneration.completed ? 1 : 0),
      accessor: (p) => (
        <StatusIndicator
          size="xs"
          tone={p.evaluation.milestones.promptGeneration.completed ? 'info' : 'neutral'}
          label={p.evaluation.milestones.promptGeneration.completed ? 'Generated' : 'Pending'}
        />
      ),
    },
    {
      id: 'verify',
      header: 'Verification',
      sortValue: (p) => (p.evaluation.milestones.implementationVerification.completed ? 2 : 0),
      accessor: (p) => (
        <StatusIndicator
          size="xs"
          stepStatus={p.evaluation.milestones.implementationVerification.status}
        />
      ),
    },
    {
      id: 'updated',
      header: 'Updated',
      sortValue: (p) => p.updatedAt,
      accessor: (p) => (
        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
          {new Date(p.updatedAt).toLocaleDateString()}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[{ label: 'Workspace' }, { label: 'Dashboard' }]}
        title={`Welcome back, ${userName}`}
        description="Unified engineering workspace for structured project planning, prompt synthesis, reverse engineering, and verification."
        badge={
          <span className={`rounded border px-2 py-0.5 text-[11px] font-bold ${edition.badgeClass}`}>
            {edition.label}
          </span>
        }
        actions={
          <>
            <button
              type="button"
              onClick={onOpenProjectMenu}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Open Project
            </button>
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 dark:hover:bg-cyan-500 cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              New Project
            </button>
          </>
        }
      />

      {/* Six Standardized Primary Actions */}
      <section aria-labelledby="dashboard-primary-actions">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 id="dashboard-primary-actions" className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Primary Actions
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Entitlements resolved for {edition.label}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {primaryActions.map((action) => {
            const Icon = action.icon;
            const entitled = !action.feature || hasEntitlement(userPlan, action.feature);
            const reqEd = action.feature ? getRequiredEditionForFeature(action.feature) : null;

            return (
              <button
                key={action.id}
                type="button"
                onClick={action.onClick}
                className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 text-left transition hover:border-cyan-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-cyan-400 cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-cyan-700 group-hover:border-cyan-600/40 group-hover:bg-cyan-50 dark:border-slate-700 dark:bg-slate-800 dark:text-cyan-300">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    {!entitled && reqEd ? (
                      <span className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-900 dark:bg-violet-950/60 dark:text-violet-200">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        {reqEd.shortLabel}
                      </span>
                    ) : (
                      <span className="rounded border border-emerald-600/30 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                        Available
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900 group-hover:text-cyan-800 dark:text-white dark:group-hover:text-cyan-300">
                    {action.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {action.description}
                  </p>
                </div>

                <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                  <span>{entitled ? 'Open' : `Explore ${reqEd?.shortLabel}`}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Workspace Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Projects
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
            {projects.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Active Prompts
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
            {recentPrompts.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Pending Verification
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
            {pendingVerifications.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Sync &amp; Storage
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <StatusIndicator
              size="xs"
              tone={storageMode === 'mongodb' ? 'success' : 'info'}
              label={storageMode === 'mongodb' ? 'MongoDB' : 'Local Store'}
            />
            {localFolderName && (
              <span className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {localFolderName}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Recent Projects Data Grid */}
      <WorkspacePanel
        title="Recent Projects"
        subtitle="Select any project to resume in Interactive Workspace or Workflow View."
        headerRight={
          projects.length > 0 && (
            <button
              type="button"
              onClick={onOpenProjectMenu}
              className="text-xs font-semibold text-cyan-800 hover:underline dark:text-cyan-300 cursor-pointer"
            >
              View All ({projects.length})
            </button>
          )
        }
      >
        {recentProjects.length === 0 ? (
          <EmptyState
            title="No projects registered yet"
            description="Create a new project workspace or scan an existing codebase with Reverse Engineering."
            action={
              <>
                <button
                  type="button"
                  onClick={onNewProject}
                  className="rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                >
                  New Project
                </button>
                <button
                  type="button"
                  onClick={onOpenReverseEngineering}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  Reverse Engineering
                </button>
              </>
            }
          />
        ) : (
          <StandardDataGrid
            rows={recentProjects}
            columns={projectColumns}
            getRowId={(p) => p.id}
            pageSize={6}
            searchPlaceholder="Filter recent projects..."
            onRowClick={(p) => onSelectProject(p.id)}
            renderRowActions={(p) => (
              <button
                type="button"
                onClick={() => onSelectProject(p.id)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-cyan-600 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
              >
                Open
              </button>
            )}
            ariaLabel="Recent projects"
          />
        )}
      </WorkspacePanel>

      {/* Conditional Secondary Dashboard Sections — only shown when data exists */}
      {(recentPrompts.length > 0 || pendingVerifications.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {recentPrompts.length > 0 && (
            <WorkspacePanel
              title="Recently Generated Prompts"
              subtitle={`Combined estimated volume across workspace: ~${totalEstimatedTokens.toLocaleString()} tokens`}
            >
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {recentPrompts.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectProject(p.id)}
                        className="flex items-center gap-1.5 truncate text-xs font-semibold text-slate-900 hover:text-cyan-700 dark:text-white dark:hover:text-cyan-300 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                        <span className="truncate">{p.workflow.projectSetup.name || 'Untitled Project'}</span>
                      </button>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {p.workflow.prompt.drafts.length} saved draft(s) · Style: {p.workflow.prompt.style}
                      </div>
                    </div>
                    <TokenCounter
                      compact
                      tokens={p.evaluation.milestones.promptGeneration.tokenEstimate}
                      source="estimated"
                    />
                  </li>
                ))}
              </ul>
            </WorkspacePanel>
          )}

          {pendingVerifications.length > 0 && (
            <WorkspacePanel
              title="Pending Verification Tasks"
              subtitle="Projects with generated prompts awaiting recorded implementation verification."
            >
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {pendingVerifications.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectProject(p.id)}
                        className="flex items-center gap-1.5 truncate text-xs font-semibold text-slate-900 hover:text-cyan-700 dark:text-white dark:hover:text-cyan-300 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <span className="truncate">{p.workflow.projectSetup.name || 'Untitled Project'}</span>
                      </button>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {p.evaluation.steps.verify_results.summary}
                      </div>
                    </div>
                    <StatusIndicator
                      size="xs"
                      stepStatus={p.evaluation.milestones.implementationVerification.status}
                    />
                  </li>
                ))}
              </ul>
            </WorkspacePanel>
          )}
        </div>
      )}
    </div>
  );
}
