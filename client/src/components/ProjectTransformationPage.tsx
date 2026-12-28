import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Sparkles,
} from 'lucide-react';
import {
  estimateTokens,
  type StackCatalog,
  type UserPlan,
} from '@glider/shared';
import type { EvaluatedProject } from '../api';
import {
  ComparisonView,
  EmptyState,
  FeatureGate,
  PageHeader,
  PromptViewer,
  SearchableSelect,
  StatusIndicator,
  TextArea,
  TokenCounter,
  WorkspacePanel,
} from './ui';

export interface ProjectTransformationPageProps {
  userPlan?: UserPlan;
  projects: EvaluatedProject[];
  activeProject: EvaluatedProject | null;
  stackCatalog: StackCatalog;
  onBackHome: () => void;
  onViewSubscription: () => void;
  onNotify: (message: string) => void;
}

export function ProjectTransformationPage({
  userPlan,
  projects,
  activeProject,
  stackCatalog,
  onBackHome,
  onViewSubscription,
  onNotify,
}: ProjectTransformationPageProps) {
  const [sourceProjectId, setSourceProjectId] = useState<string>(activeProject?.id || projects[0]?.id || '');
  const sourceProject = useMemo(
    () => projects.find((p) => p.id === sourceProjectId) || activeProject || null,
    [projects, sourceProjectId, activeProject],
  );

  const [targetFrontend, setTargetFrontend] = useState('');
  const [targetBackend, setTargetBackend] = useState('');
  const [targetArchitecture, setTargetArchitecture] = useState('');
  const [targetDatabase, setTargetDatabase] = useState('');
  const [rollbackNotes, setRollbackNotes] = useState(
    'Maintain parallel deployment routes, feature-flag traffic cutover, and keep backward-compatible schema migrations.',
  );
  const [approved, setApproved] = useState(false);

  const sourceStack = sourceProject?.workflow.stackArchitecture;

  const compatibilityFindings = useMemo(() => {
    if (!sourceStack) return [];
    const findings: { area: string; status: 'success' | 'warning' | 'info'; detail: string }[] = [];
    if (targetFrontend && targetFrontend !== sourceStack.frontend) {
      findings.push({
        area: 'Frontend Migration',
        status: 'warning',
        detail: `${sourceStack.frontend || 'None'} → ${targetFrontend}: Component & state layer adaptation required.`,
      });
    }
    if (targetBackend && targetBackend !== sourceStack.backend) {
      findings.push({
        area: 'Backend Runtime',
        status: 'warning',
        detail: `${sourceStack.backend || 'None'} → ${targetBackend}: Preserve existing API contracts and auth middleware.`,
      });
    }
    if (targetArchitecture && targetArchitecture !== sourceStack.architecturePattern) {
      findings.push({
        area: 'Architecture Pattern',
        status: 'info',
        detail: `${sourceStack.architecturePattern || 'Unspecified'} → ${targetArchitecture}: Verify module boundaries & service contracts.`,
      });
    }
    if (targetDatabase) {
      const currentDbs = sourceStack.databases.map((d) => d.engine).join(', ') || 'Stateless';
      findings.push({
        area: 'Data Layer',
        status: currentDbs.includes(targetDatabase) ? 'success' : 'warning',
        detail: `${currentDbs} → ${targetDatabase}: Plan dual-write or schema migration scripts.`,
      });
    }
    return findings;
  }, [sourceStack, targetFrontend, targetBackend, targetArchitecture, targetDatabase]);

  const migrationPrompt = useMemo(() => {
    if (!sourceProject || !sourceStack) return '';
    const name = sourceProject.workflow.projectSetup.name || 'Project';
    const stories = sourceProject.workflow.storyFeature.items.map((s) => `- [${s.kind}] ${s.title}`).join('\n');
    return [
      `# Project Transformation Blueprint: ${name}`,
      '',
      '## Source Technology Profile',
      `- Frontend: ${sourceStack.frontend || 'None'}`,
      `- Backend: ${sourceStack.backend || 'None'}`,
      `- Architecture: ${sourceStack.architecturePattern || 'Unspecified'}`,
      `- Databases: ${sourceStack.noDatabaseRequired ? 'None' : sourceStack.databases.map((d) => d.engine).join(', ') || 'None'}`,
      '',
      '## Target Architecture Configuration',
      `- Target Frontend: ${targetFrontend || sourceStack.frontend || 'Unchanged'}`,
      `- Target Backend: ${targetBackend || sourceStack.backend || 'Unchanged'}`,
      `- Target Architecture: ${targetArchitecture || sourceStack.architecturePattern || 'Unchanged'}`,
      `- Target Database: ${targetDatabase || 'Unchanged'}`,
      '',
      '## Feature Parity & Stories to Preserve',
      stories || '- Preserve all existing project workflows and API contracts.',
      '',
      '## Migration Roadmap & Rollback Strategy',
      '1. Freeze API contract tests and baseline functional equivalence assertions.',
      '2. Introduce target modules incrementally behind feature flags.',
      '3. Verify data consistency and run regression tests.',
      `4. Rollback Plan: ${rollbackNotes}`,
    ].join('\n');
  }, [sourceProject, sourceStack, targetFrontend, targetBackend, targetArchitecture, targetDatabase, rollbackNotes]);

  const tokenStats = useMemo(() => estimateTokens(migrationPrompt), [migrationPrompt]);

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          { label: 'Workspace', onClick: onBackHome },
          { label: 'Project Transformation' },
        ]}
        title="Project Transformation"
        description="Side-by-side modernization, technology migration, compatibility assessment, and migration prompt generation."
        actions={
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Dashboard
          </button>
        }
      />

      <FeatureGate
        plan={userPlan}
        feature="project_transformation"
        featureName="Project Transformation Workspace"
        description="Technology migration, architecture modernization, compatibility assessment, migration roadmaps, and functional equivalence verification are available in the Transform Edition."
        onViewSubscription={onViewSubscription}
      >
        {projects.length === 0 ? (
          <EmptyState
            title="No source projects available"
            description="Create or reverse-engineer a project first to plan a technology or architecture transformation."
          />
        ) : (
          <div className="space-y-5">
            <WorkspacePanel title="Source Project Selection">
              <div className="max-w-md">
                <SearchableSelect
                  label="Select Source Project"
                  value={sourceProject?.id || ''}
                  onChange={setSourceProjectId}
                  options={projects.map((p) => ({
                    value: p.id,
                    label: p.workflow.projectSetup.name || 'Untitled Project',
                  }))}
                />
              </div>
            </WorkspacePanel>

            {sourceProject && sourceStack && (
              <>
                <ComparisonView
                  leftTitle="Source Technology Profile"
                  rightTitle="Target Architecture Configuration"
                  leftMeta={
                    <StatusIndicator size="xs" tone="neutral" label={sourceStack.architecturePattern || 'Current'} />
                  }
                  rightMeta={
                    <StatusIndicator
                      size="xs"
                      tone={approved ? 'success' : 'info'}
                      label={approved ? 'Approved' : 'Draft Plan'}
                    />
                  }
                  leftContent={
                    <dl className="space-y-2 text-xs">
                      <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                        <dt className="text-slate-500">Frontend</dt>
                        <dd className="font-semibold text-slate-900 dark:text-slate-100">{sourceStack.frontend || '—'}</dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                        <dt className="text-slate-500">Backend</dt>
                        <dd className="font-semibold text-slate-900 dark:text-slate-100">{sourceStack.backend || '—'}</dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                        <dt className="text-slate-500">Architecture</dt>
                        <dd className="font-semibold text-slate-900 dark:text-slate-100">
                          {sourceStack.architecturePattern || '—'}
                        </dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                        <dt className="text-slate-500">Databases</dt>
                        <dd className="font-semibold text-slate-900 dark:text-slate-100">
                          {sourceStack.noDatabaseRequired
                            ? 'None'
                            : sourceStack.databases.map((d) => d.engine).join(', ') || '—'}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Features &amp; Stories</dt>
                        <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {sourceProject.workflow.storyFeature.items.length}
                        </dd>
                      </div>
                    </dl>
                  }
                  rightContent={
                    <div className="space-y-3">
                      <SearchableSelect
                        label="Target Frontend"
                        value={targetFrontend}
                        onChange={(v) => {
                          setTargetFrontend(v);
                          setApproved(false);
                        }}
                        placeholder="Keep current or choose target..."
                        options={stackCatalog.frontendFrameworks.map((f) => ({ value: f, label: f }))}
                      />
                      <SearchableSelect
                        label="Target Backend"
                        value={targetBackend}
                        onChange={(v) => {
                          setTargetBackend(v);
                          setApproved(false);
                        }}
                        placeholder="Keep current or choose target..."
                        options={stackCatalog.backendFrameworks.map((b) => ({ value: b, label: b }))}
                      />
                      <SearchableSelect
                        label="Target Architecture Pattern"
                        value={targetArchitecture}
                        onChange={(v) => {
                          setTargetArchitecture(v);
                          setApproved(false);
                        }}
                        placeholder="Keep current or choose pattern..."
                        options={stackCatalog.architecturePatterns.map((a) => ({ value: a, label: a }))}
                      />
                      <SearchableSelect
                        label="Target Primary Database"
                        value={targetDatabase}
                        onChange={(v) => {
                          setTargetDatabase(v);
                          setApproved(false);
                        }}
                        placeholder="Keep current or choose database..."
                        options={stackCatalog.databaseEngines.map((d) => ({ value: d, label: d }))}
                      />
                    </div>
                  }
                />

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <WorkspacePanel
                    title="Compatibility & Gap Assessment"
                    subtitle="Calculated directly from source vs. target stack differences."
                  >
                    {compatibilityFindings.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Select one or more target technologies above to analyze compatibility gaps.
                      </p>
                    ) : (
                      <ul className="space-y-2 text-xs">
                        {compatibilityFindings.map((f, i) => (
                          <li
                            key={i}
                            className="flex items-start justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950"
                          >
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-slate-100">{f.area}</div>
                              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{f.detail}</div>
                            </div>
                            <StatusIndicator size="xs" tone={f.status} label={f.status} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </WorkspacePanel>

                  <WorkspacePanel
                    title="Deployment & Rollback Planning"
                    headerRight={
                      <button
                        type="button"
                        onClick={() => {
                          setApproved(true);
                          onNotify('Target architecture and transformation plan approved');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {approved ? 'Plan Approved' : 'Approve Target Plan'}
                      </button>
                    }
                  >
                    <TextArea
                      label="Rollback & Cutover Controls"
                      value={rollbackNotes}
                      onChange={setRollbackNotes}
                      rows={4}
                    />
                  </WorkspacePanel>
                </div>

                <WorkspacePanel
                  title="Generated Migration Prompt"
                  subtitle="Synthesized from your source project and approved target decisions."
                  headerRight={
                    <div className="flex items-center gap-2">
                      <TokenCounter compact tokens={tokenStats.tokens} source="estimated" />
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(migrationPrompt);
                          onNotify('Copied migration prompt to clipboard');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy Prompt
                      </button>
                    </div>
                  }
                >
                  <PromptViewer
                    text={migrationPrompt}
                    showLineNumbers
                    showLegend
                    maxHeightClass="max-h-96"
                    ariaLabel="Generated migration prompt color-coded viewer"
                  />
                  <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <Sparkles className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                    <span>Functional equivalence checklist maps directly to the source project&apos;s acceptance criteria.</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </div>
                </WorkspacePanel>
              </>
            )}
          </div>
        )}
      </FeatureGate>
    </div>
  );
}
