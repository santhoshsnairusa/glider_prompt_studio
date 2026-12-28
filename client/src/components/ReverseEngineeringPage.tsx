import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Database,
  FileCode2,
  FolderOpen,
  GitBranch,
  HardDrive,
  Layers,
  ListChecks,
  Loader2,
  Lock,
  ScanSearch,
  Server,
  ShieldCheck,
} from 'lucide-react';
import {
  createWorkItem,
  slugify,
  type DiscoveredStoryCandidate,
  type DiscoveryClassification,
  type ReverseEngineeringResult,
  type WorkflowState,
} from '@glider/shared';
import { api } from '../api';
import {
  isBrowserDirectoryPickerSupported,
  pickReadOnlyLocalFolder,
  readBrowserFolderSnapshot,
  type BrowserDirectoryHandle,
} from '../services/localWorkspaceFs';
import { FolderBrowserModal } from './FolderBrowserModal';
import { PageHeader, StatusIndicator } from './ui';

interface ReverseEngineeringPageProps {
  serverLocalFsAvailable: boolean;
  prefill?: { localPath?: string; browserHandle?: BrowserDirectoryHandle } | null;
  onBackHome: () => void;
  onRegisterProject: (workflow: WorkflowState) => Promise<void>;
  onNotify: (message: string) => void;
}

const CLASSIFICATION_STYLE: Record<DiscoveryClassification, { label: string; badgeClass: string }> = {
  discovered: {
    label: 'Discovered',
    badgeClass:
      'border-emerald-500 bg-emerald-100 text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  inferred: {
    label: 'Inferred',
    badgeClass:
      'border-indigo-400 bg-indigo-100 text-indigo-950 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200',
  },
  needs_review: {
    label: 'Needs Review',
    badgeClass:
      'border-amber-500 bg-amber-100 text-amber-950 dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200',
  },
  not_available: {
    label: 'Not Available',
    badgeClass:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

function ClassificationBadge({ kind }: { kind: DiscoveryClassification }) {
  const meta = CLASSIFICATION_STYLE[kind];
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}>
      {meta.label}
    </span>
  );
}

type ReviewTab = 'identity' | 'stack' | 'architecture' | 'stories';

export function ReverseEngineeringPage({
  serverLocalFsAvailable,
  prefill,
  onBackHome,
  onRegisterProject,
  onNotify,
}: ReverseEngineeringPageProps) {
  const [sourceMode, setSourceMode] = useState<'local' | 'git'>('local');
  const [analysisEngine, setAnalysisEngine] = useState<
    'static' | 'external_ai' | 'local_ai' | 'cloud_ai' | 'hybrid'
  >('static');
  const [localPath, setLocalPath] = useState(prefill?.localPath || '');
  const [browserHandle, setBrowserHandle] = useState<BrowserDirectoryHandle | null>(
    prefill?.browserHandle || null,
  );
  const [gitUrl, setGitUrl] = useState('');
  const [authorizedReadOnly, setAuthorizedReadOnly] = useState(false);
  const [browserModalOpen, setBrowserModalOpen] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [progressNote, setProgressNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<ReverseEngineeringResult | null>(null);
  const [reviewTab, setReviewTab] = useState<ReviewTab>('identity');

  // Editable draft state for user review & approval before registering
  const [draftWorkflow, setDraftWorkflow] = useState<WorkflowState | null>(null);
  const [draftStories, setDraftStories] = useState<DiscoveredStoryCandidate[]>([]);
  const [registering, setRegistering] = useState(false);

  const browserPickerSupported = isBrowserDirectoryPickerSupported();

  useEffect(() => {
    if (prefill?.localPath) setLocalPath(prefill.localPath);
    if (prefill?.browserHandle) setBrowserHandle(prefill.browserHandle);
  }, [prefill]);

  const handlePickBrowserDir = async () => {
    setError(null);
    try {
      const handle = await pickReadOnlyLocalFolder();
      if (handle) {
        setBrowserHandle(handle);
        if (!localPath.trim()) setLocalPath(handle.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to pick local directory');
    }
  };

  const handleRunDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (sourceMode === 'local') {
      if (!authorizedReadOnly) {
        setError('Please check the explicit read-only workspace authorization box before starting discovery.');
        return;
      }
      if (!browserHandle && !localPath.trim()) {
        setError('Select a local workspace folder or enter a local directory path.');
        return;
      }
    } else if (!gitUrl.trim()) {
      setError('Enter a valid https:// Git repository URL.');
      return;
    }

    setAnalyzing(true);
    setProgressNote(
      sourceMode === 'git'
        ? 'Cloning repository shallowly in read-only isolation and scanning manifests, routes, schemas, and auth...'
        : browserHandle
          ? `Reading safe source & config files from "${browserHandle.name}" in read-only mode...`
          : 'Inspecting local workspace files in read-only mode (no files will be modified)...',
    );

    try {
      let res: { result: ReverseEngineeringResult };
      if (sourceMode === 'git') {
        res = await api.analyzeReverseEngineering({ sourceType: 'git', repoUrl: gitUrl.trim() });
      } else if (browserHandle && (!serverLocalFsAvailable || !localPath.includes('\\') && !localPath.startsWith('/'))) {
        const snapshotFiles = await readBrowserFolderSnapshot(browserHandle);
        if (snapshotFiles.length === 0) {
          throw new Error('No inspectable source or configuration files were found in the selected folder.');
        }
        setProgressNote(`Analyzing ${snapshotFiles.length} read-only file(s) from "${browserHandle.name}"...`);
        res = await api.analyzeReverseEngineering({
          sourceType: 'snapshot',
          folderName: browserHandle.name,
          files: snapshotFiles,
        });
      } else {
        res = await api.analyzeReverseEngineering({
          sourceType: 'local',
          localPath: localPath.trim(),
          authorized: true,
        });
      }

      setResult(res.result);
      setDraftWorkflow(res.result.populatedWorkflow);
      setDraftStories(res.result.stories);
      setReviewTab('identity');
      onNotify(`Discovery complete — inspected ${res.result.filesScannedCount} file(s) in read-only mode`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reverse engineering discovery failed');
    } finally {
      setAnalyzing(false);
      setProgressNote('');
    }
  };

  const handleToggleStoryApproval = (storyId: string) => {
    setDraftStories((prev) =>
      prev.map((s) => (s.id === storyId ? { ...s, approved: !s.approved } : s)),
    );
  };

  const handleUpdateStoryField = (
    storyId: string,
    field: 'title' | 'inferredUserStory' | 'implementedBehavior',
    value: string,
  ) => {
    setDraftStories((prev) => prev.map((s) => (s.id === storyId ? { ...s, [field]: value } : s)));
  };

  const handleUpdateStoryCriteria = (storyId: string, rawLines: string) => {
    const nextCriteria = rawLines
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    setDraftStories((prev) =>
      prev.map((s) => (s.id === storyId ? { ...s, acceptanceCriteria: nextCriteria } : s)),
    );
  };

  const handleApproveAndRegister = async () => {
    if (!draftWorkflow) return;
    setRegistering(true);
    setError(null);
    try {
      const approvedStories = draftStories.filter((s) => s.approved);
      const workItems = approvedStories.map((st) =>
        createWorkItem({
          id: st.id,
          kind: st.kind,
          title: st.title,
          priority: st.priority,
          summary: `${st.inferredUserStory}\n\nObserved behavior: ${st.implementedBehavior}`,
          impactedAreas: st.sources.join(', '),
          technicalConstraints: st.missingOrAmbiguous.join(' '),
          acceptanceCriteria: st.acceptanceCriteria.map((text, idx) => ({
            id: `${st.id}-ac-${idx + 1}`,
            text,
            verified: false,
          })),
        }),
      );

      const finalWorkflow: WorkflowState = {
        ...draftWorkflow,
        currentStepId: 'project_setup',
        activeTab: 'interactive',
        projectSetup: {
          ...draftWorkflow.projectSetup,
          slug: slugify(draftWorkflow.projectSetup.name || 'imported-project'),
        },
        storyFeature: {
          items: workItems.length > 0 ? workItems : draftWorkflow.storyFeature.items,
          activeItemId: (workItems[0] || draftWorkflow.storyFeature.items[0])?.id || '',
          blockers: [],
        },
        // Guarantee no fabricated prompts or verification records
        prompt: {
          ...draftWorkflow.prompt,
          generatedPrompt: '',
          editedPrompt: '',
          drafts: [],
        },
        verification: {
          ...draftWorkflow.verification,
          records: [],
          latestRecord: undefined,
        },
      };

      await onRegisterProject(finalWorkflow);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register discovered project');
    } finally {
      setRegistering(false);
    }
  };

  const inputClass =
    'mt-1 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100';

  const wizardStage = !result
    ? analyzing
      ? 4
      : localPath.trim() || gitUrl.trim() || browserHandle
        ? 3
        : 1
    : reviewTab === 'stories'
      ? 7
      : reviewTab === 'architecture'
        ? 6
        : 5;

  const wizardStepLabels = [
    '1. Select Project',
    '2. Configure Scope',
    '3. Select Engine',
    '4. Scan Source',
    '5. Review Findings',
    '6. Map Templates',
    '7. Approve & Save',
  ];

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        breadcrumbs={[
          { label: 'Workspace', onClick: onBackHome },
          { label: 'Reverse Engineering' },
        ]}
        title="Reverse Engineering Wizard"
        description="Read-only source code discovery to extract stack, architecture, modules, APIs, schemas, security findings, and inferred stories."
        badge={<StatusIndicator size="xs" tone="success" label="Read-Only Safe" />}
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

      {/* 7-Step Guided Wizard Indicator */}
      <nav
        aria-label="Reverse engineering wizard steps"
        className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
      >
        <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
          {wizardStepLabels.map((label, idx) => {
            const stepNum = idx + 1;
            const active = stepNum === wizardStage;
            const done = stepNum < wizardStage;
            return (
              <li
                key={label}
                aria-current={active ? 'step' : undefined}
                className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold ${
                  active
                    ? 'border-cyan-600 bg-cyan-50 text-cyan-950 dark:border-cyan-400 dark:bg-cyan-950/50 dark:text-cyan-100'
                    : done
                      ? 'border-emerald-500/40 bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200'
                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                }`}
              >
                {label}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Execution Engine Selector */}
      <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">Analysis Execution Engine</div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Static Analysis runs deterministically locally. External AI, Local AI, Cloud AI, and Hybrid modes enrich reviewed findings.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'static', label: 'Static Analysis' },
                { id: 'external_ai', label: 'External AI' },
                { id: 'local_ai', label: 'Local AI' },
                { id: 'cloud_ai', label: 'Cloud AI' },
                { id: 'hybrid', label: 'Hybrid' },
              ] as const
            ).map((eng) => (
              <button
                key={eng.id}
                type="button"
                aria-pressed={analysisEngine === eng.id}
                onClick={() => setAnalysisEngine(eng.id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  analysisEngine === eng.id
                    ? 'border-cyan-600 bg-cyan-700 text-white dark:border-cyan-400 dark:bg-cyan-600'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                }`}
              >
                {eng.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Read-only safety notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-xs text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        <div>
          <strong>Read-Only Discovery Guarantee:</strong> Source files are treated strictly as untrusted text data and
          are never modified or executed. Secret files (<code className="font-mono">.env</code>, keys, certificates) are
          automatically skipped, and prior prompts or unconfirmed requirements are never fabricated.
        </div>
      </div>

      {/* Step 1: Source Input Form */}
      <form
        onSubmit={(e) => void handleRunDiscovery(e)}
        className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 dark:shadow-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">1. Select Codebase Source</h2>
          <div
            role="tablist"
            aria-label="Discovery source type"
            className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'local'}
              onClick={() => setSourceMode('local')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                sourceMode === 'local'
                  ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
              Local Workspace
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'git'}
              onClick={() => setSourceMode('git')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                sourceMode === 'git'
                  ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              Git Repository
            </button>
          </div>
        </div>

        {sourceMode === 'local' ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                aria-label="Local project path"
                value={localPath}
                onChange={(e) => {
                  setLocalPath(e.target.value);
                  setBrowserHandle(null);
                }}
                placeholder="e.g., C:\WorkSpace\my-legacy-project"
                className="w-full min-w-0 rounded-xl border border-slate-400 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 sm:flex-1"
              />
              {serverLocalFsAvailable && (
                <button
                  type="button"
                  onClick={() => setBrowserModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-indigo-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Browse...
                </button>
              )}
              {browserPickerSupported && (
                <button
                  type="button"
                  onClick={() => void handlePickBrowserDir()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 dark:border-emerald-400/60 dark:bg-emerald-500/20 dark:text-emerald-200 cursor-pointer"
                >
                  <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                  {browserHandle ? `Selected: ${browserHandle.name}` : 'Pick Folder on This PC'}
                </button>
              )}
            </div>

            <label className="flex items-start gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={authorizedReadOnly}
                onChange={(e) => setAuthorizedReadOnly(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-400 text-emerald-700 dark:border-slate-600 dark:bg-slate-950"
              />
              <span>
                I explicitly authorize Glider App Studio to inspect this local workspace in <strong>read-only mode</strong>{' '}
                (no files will be created, modified, or executed).
              </span>
            </label>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            <label htmlFor="rev-git-url" className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              HTTPS Git Repository URL
            </label>
            <input
              id="rev-git-url"
              type="url"
              value={gitUrl}
              onChange={(e) => setGitUrl(e.target.value)}
              placeholder="https://github.com/org/existing-project.git"
              className="w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
            />
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Cloned shallowly (<code className="font-mono">--depth 1</code>) into an isolated temporary folder,
              analyzed read-only, and deleted immediately after discovery completes.
            </p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {analyzing && progressNote ? (
              <span className="inline-flex items-center gap-2 font-medium text-emerald-800 dark:text-emerald-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {progressNote}
              </span>
            ) : (
              <span>Populated fields are tagged as Discovered, Inferred, Needs Review, or Not Available.</span>
            )}
          </div>

          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
          >
            {analyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ScanSearch className="h-4 w-4" aria-hidden="true" />
            )}
            {analyzing ? 'Scanning Codebase...' : 'Run Read-Only Discovery'}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-400 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/35 dark:text-rose-200"
          >
            {error}
          </div>
        )}
      </form>

      {/* Step 2: Review, Edit & Approve Discovered Templates */}
      {result && draftWorkflow && (
        <section aria-label="Reverse engineering review and approval" className="space-y-5">
          {/* Discovery Summary Banner */}
          <div className="rounded-2xl border border-indigo-300 bg-indigo-50/60 p-4 dark:border-indigo-500/40 dark:bg-indigo-950/30 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Review, Edit &amp; Approve Populated Templates
                </h2>
                <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                  Scanned <strong>{result.filesScannedCount}</strong> file(s) across{' '}
                  <strong>{result.directoriesScannedCount}</strong> folder(s) •{' '}
                  <strong>{result.apiEndpoints.length}</strong> API endpoints •{' '}
                  <strong>{result.databaseEntities.length}</strong> DB models •{' '}
                  <strong>{draftStories.filter((s) => s.approved).length}/{draftStories.length}</strong> stories approved
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${CLASSIFICATION_STYLE.discovered.badgeClass}`}>
                  {result.summaryCounts.discovered} Discovered
                </span>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${CLASSIFICATION_STYLE.inferred.badgeClass}`}>
                  {result.summaryCounts.inferred} Inferred
                </span>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${CLASSIFICATION_STYLE.needs_review.badgeClass}`}>
                  {result.summaryCounts.needsReview} Needs Review
                </span>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${CLASSIFICATION_STYLE.not_available.badgeClass}`}>
                  {result.summaryCounts.notAvailable} Not Available
                </span>
              </div>
            </div>
          </div>

          {/* Review Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'identity', label: 'Project Identity & Goals', icon: FileCode2 },
                { id: 'stack', label: 'Stack & Architecture', icon: Layers },
                { id: 'architecture', label: `APIs, Schemas & Rules (${result.apiEndpoints.length + result.databaseEntities.length})`, icon: Server },
                { id: 'stories', label: `Inferred Stories (${draftStories.filter((s) => s.approved).length})`, icon: ListChecks },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReviewTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    reviewTab === t.id
                      ? 'border-indigo-600 bg-indigo-700 text-white dark:border-indigo-400 dark:bg-indigo-600'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Review Tab Panels */}
          <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 dark:shadow-none">
            {reviewTab === 'identity' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="rev-name" className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        Project Name
                      </label>
                      <ClassificationBadge kind={result.fields.projectName.classification} />
                    </div>
                    <input
                      id="rev-name"
                      type="text"
                      value={draftWorkflow.projectSetup.name}
                      onChange={(e) =>
                        setDraftWorkflow((prev) =>
                          prev
                            ? {
                                ...prev,
                                projectSetup: { ...prev.projectSetup, name: e.target.value },
                              }
                            : prev,
                        )
                      }
                      className={inputClass}
                    />
                    {result.fields.projectName.sources.length > 0 && (
                      <p className="mt-1 font-mono text-[10px] text-slate-600 dark:text-slate-400">
                        Source: {result.fields.projectName.sources.join(', ')}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="rev-env" className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        Target Environment
                      </label>
                      <ClassificationBadge kind={result.fields.targetEnvironment.classification} />
                    </div>
                    <select
                      id="rev-env"
                      value={draftWorkflow.projectSetup.targetEnvironment}
                      onChange={(e) =>
                        setDraftWorkflow((prev) =>
                          prev
                            ? {
                                ...prev,
                                projectSetup: {
                                  ...prev.projectSetup,
                                  targetEnvironment: e.target.value as WorkflowState['projectSetup']['targetEnvironment'],
                                },
                              }
                            : prev,
                        )
                      }
                      className={inputClass}
                    >
                      <option value="fullstack">Full-Stack Web Application</option>
                      <option value="web">Frontend Web App</option>
                      <option value="api">Backend API / Microservice</option>
                      <option value="mobile">Mobile App</option>
                      <option value="desktop">Desktop App</option>
                      <option value="cli">CLI / Automation Tool</option>
                      <option value="library">Shared Package / SDK</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="rev-desc" className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        Project Description
                      </label>
                      <ClassificationBadge kind={result.fields.description.classification} />
                    </div>
                    <textarea
                      id="rev-desc"
                      rows={3}
                      value={draftWorkflow.projectSetup.description}
                      onChange={(e) =>
                        setDraftWorkflow((prev) =>
                          prev
                            ? { ...prev, projectSetup: { ...prev.projectSetup, description: e.target.value } }
                            : prev,
                        )
                      }
                      placeholder="Review or write a clear description of this project's purpose..."
                      className={inputClass}
                    />
                    {result.fields.description.sources.length > 0 && (
                      <p className="mt-1 font-mono text-[10px] text-slate-600 dark:text-slate-400">
                        Source: {result.fields.description.sources.join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="rev-goals" className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        Goals &amp; Future Modification Objectives
                      </label>
                      <ClassificationBadge kind="needs_review" />
                    </div>
                    <textarea
                      id="rev-goals"
                      rows={2}
                      value={draftWorkflow.projectSetup.goals}
                      onChange={(e) =>
                        setDraftWorkflow((prev) =>
                          prev ? { ...prev, projectSetup: { ...prev.projectSetup, goals: e.target.value } } : prev,
                        )
                      }
                      placeholder="Not fabricated automatically — add your confirmed goals for upcoming work..."
                      className={inputClass}
                    />
                  </div>
                </div>

                {/* Unresolved questions & technical debt */}
                {(result.unresolvedQuestions.length > 0 || result.technicalDebt.length > 0) && (
                  <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 dark:border-slate-800 md:grid-cols-2">
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-500/40 dark:bg-amber-950/25">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950 dark:text-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Unresolved Questions (Needs Review)
                      </div>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-950 dark:text-amber-100">
                        {result.unresolvedQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-slate-300 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Observed Technical Debt &amp; Notes
                      </div>
                      {result.technicalDebt.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                          No obvious missing test or container config signals flagged.
                        </p>
                      ) : (
                        <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                          {result.technicalDebt.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {reviewTab === 'stack' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {(
                    [
                      ['frontend', 'Frontend Framework', result.fields.frontend],
                      ['backend', 'Backend Framework', result.fields.backend],
                      ['architecturePattern', 'Architecture Pattern', result.fields.architecturePattern],
                      ['apiStyle', 'API Style', result.fields.apiStyle],
                      ['styling', 'Styling', result.fields.styling],
                      ['stateManagement', 'State Management', result.fields.stateManagement],
                      ['authentication', 'Authentication & AuthZ', result.fields.authentication],
                      ['testingStrategy', 'Testing Strategy', result.fields.testingStrategy],
                      ['deploymentTarget', 'Deployment Target', result.fields.deploymentTarget],
                    ] as const
                  ).map(([fieldKey, label, meta]) => (
                    <div key={fieldKey}>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`rev-stack-${fieldKey}`}
                          className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300"
                        >
                          {label}
                        </label>
                        <ClassificationBadge kind={meta.classification} />
                      </div>
                      <input
                        id={`rev-stack-${fieldKey}`}
                        type="text"
                        value={draftWorkflow.stackArchitecture[fieldKey]}
                        onChange={(e) =>
                          setDraftWorkflow((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  stackArchitecture: {
                                    ...prev.stackArchitecture,
                                    [fieldKey]: e.target.value,
                                  },
                                }
                              : prev,
                          )
                        }
                        placeholder="Not available — enter manually if applicable"
                        className={inputClass}
                      />
                      {meta.sources.length > 0 && (
                        <p className="mt-1 truncate font-mono text-[10px] text-slate-600 dark:text-slate-400">
                          Source: {meta.sources.join(', ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Discovered Dependencies Summary */}
                {result.dependencies.length > 0 && (
                  <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      Discovered Dependencies ({result.dependencies.length})
                    </h3>
                    <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                      {result.dependencies.slice(0, 50).map((dep, idx) => (
                        <span
                          key={`${dep.name}-${idx}`}
                          className="rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                          title={`Source: ${dep.sourceFile} (${dep.scope})`}
                        >
                          {dep.name}@{dep.version}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {reviewTab === 'architecture' && (
              <div className="space-y-5">
                {/* Modules */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                    Discovered Modules ({result.modules.length})
                  </h3>
                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {result.modules.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/70"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono font-bold text-slate-900 dark:text-white">{m.name}</span>
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-200">
                            {m.layer}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{m.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* API Endpoints */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                    Discovered API Endpoints ({result.apiEndpoints.length})
                  </h3>
                  {result.apiEndpoints.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      No Express/FastAPI/Flask route handlers detected automatically.
                    </p>
                  ) : (
                    <div className="mt-2 max-h-56 overflow-auto rounded-xl border border-slate-300 dark:border-slate-800">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 text-[11px] uppercase text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                          <tr>
                            <th className="px-3 py-2">Method</th>
                            <th className="px-3 py-2">Path</th>
                            <th className="px-3 py-2">Auth</th>
                            <th className="px-3 py-2">Source Reference</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {result.apiEndpoints.map((ep, i) => (
                            <tr key={`${ep.method}-${ep.path}-${i}`} className="bg-white dark:bg-slate-900/40">
                              <td className="px-3 py-1.5 font-mono font-bold text-indigo-800 dark:text-indigo-300">
                                {ep.method}
                              </td>
                              <td className="px-3 py-1.5 font-mono text-slate-900 dark:text-slate-100">{ep.path}</td>
                              <td className="px-3 py-1.5">
                                {ep.authProtected ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-800 dark:text-emerald-300">
                                    <Lock className="h-3 w-3" aria-hidden="true" /> Protected
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Public / Review</span>
                                )}
                              </td>
                              <td className="px-3 py-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                {ep.sourceFile}
                                {ep.line ? `:${ep.line}` : ''}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Database Entities & Auth */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      <Database className="h-3.5 w-3.5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                      Database Models / Schemas ({result.databaseEntities.length})
                    </h3>
                    {result.databaseEntities.length === 0 ? (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">No ORM/ODM schemas detected.</p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {result.databaseEntities.map((ent, idx) => (
                          <div
                            key={`${ent.name}-${idx}`}
                            className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/70"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {ent.name}{' '}
                                <span className="font-mono font-normal text-slate-600 dark:text-slate-400">
                                  ({ent.collectionOrTable})
                                </span>
                              </span>
                              <ClassificationBadge kind={ent.classification} />
                            </div>
                            <p className="mt-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                              Fields: {ent.fields.join(', ') || 'See source'}
                            </p>
                            <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              Source: {ent.sourceFile}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      <Lock className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      Auth &amp; Business Rules ({result.authMechanisms.length + result.businessRules.length})
                    </h3>
                    <div className="mt-2 space-y-2">
                      {result.authMechanisms.map((a, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3 text-xs dark:border-emerald-500/35 dark:bg-emerald-950/25"
                        >
                          <div className="font-bold text-emerald-950 dark:text-emerald-200">{a.mechanism}</div>
                          <div className="mt-0.5 font-mono text-[10px] text-emerald-800 dark:text-emerald-300">
                            Sources: {a.sources.join(', ')}
                          </div>
                        </div>
                      ))}
                      {result.businessRules.map((br) => (
                        <div
                          key={br.id}
                          className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/70"
                        >
                          <div className="font-bold text-slate-900 dark:text-white">{br.title}</div>
                          <p className="mt-0.5 text-slate-700 dark:text-slate-300">{br.description}</p>
                          <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            Source: {br.sourceFile}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {reviewTab === 'stories' && (
              <div className="space-y-4">
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Review inferred Epics, Features, User Stories, and Acceptance Criteria below. Edit any text or
                  uncheck stories you do not want to import before approving.
                </p>

                {draftStories.map((st) => (
                  <div
                    key={st.id}
                    className={`rounded-xl border p-4 transition ${
                      st.approved
                        ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-500/40 dark:bg-indigo-950/20'
                        : 'border-slate-300 bg-slate-50 opacity-70 dark:border-slate-800 dark:bg-slate-950/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={st.approved}
                          onChange={() => handleToggleStoryApproval(st.id)}
                          className="h-4 w-4 rounded border-slate-400 text-indigo-700 dark:border-slate-600 dark:bg-slate-950"
                        />
                        <span>Include in Project</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          Epic: {st.epic}
                        </span>
                        <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          Feature: {st.feature}
                        </span>
                        <ClassificationBadge kind={st.classification} />
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="md:col-span-2">
                        <label className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                          Story Title
                        </label>
                        <input
                          type="text"
                          value={st.title}
                          onChange={(e) => handleUpdateStoryField(st.id, 'title', e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                          Inferred User Story
                        </label>
                        <textarea
                          rows={2}
                          value={st.inferredUserStory}
                          onChange={(e) => handleUpdateStoryField(st.id, 'inferredUserStory', e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                          Observed Implemented Behavior
                        </label>
                        <textarea
                          rows={2}
                          value={st.implementedBehavior}
                          onChange={(e) => handleUpdateStoryField(st.id, 'implementedBehavior', e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                          Inferred Acceptance Criteria (one per line)
                        </label>
                        <textarea
                          rows={3}
                          value={st.acceptanceCriteria.join('\n')}
                          onChange={(e) => handleUpdateStoryCriteria(st.id, e.target.value)}
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600 dark:text-slate-400">
                      <span className="font-mono">Sources: {st.sources.join(', ') || 'None'}</span>
                      {st.missingOrAmbiguous.length > 0 && (
                        <span className="text-amber-800 dark:text-amber-300">
                          Review: {st.missingOrAmbiguous[0]}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Approve & Register Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400 bg-emerald-50 p-4 dark:border-emerald-500/40 dark:bg-emerald-950/30">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-950 dark:text-emerald-100">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>
                Approving registers this discovered baseline into your existing Glider workspace (no previous prompts
                fabricated; you can refine any step anytime).
              </span>
            </div>
            <button
              type="button"
              disabled={registering || !draftWorkflow.projectSetup.name.trim()}
              onClick={() => void handleApproveAndRegister()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 sm:w-auto cursor-pointer"
            >
              {registering ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-4 w-4" aria-hidden="true" />
              )}
              {registering ? 'Registering Project...' : 'Approve & Register Glider Project'}
            </button>
          </div>
        </section>
      )}

      <FolderBrowserModal
        open={browserModalOpen}
        initialPath={localPath}
        onClose={() => setBrowserModalOpen(false)}
        onSelect={(selected) => {
          setLocalPath(selected);
          setBrowserHandle(null);
        }}
      />
    </div>
  );
}
