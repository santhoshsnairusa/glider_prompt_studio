import { useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Contrast,
  Database,
  FolderGit2,
  HelpCircle,
  Layers,
  Lightbulb,
  ListChecks,
  Map,
  Moon,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { StepId } from '@glider/shared';
import type { ThemeMode } from '../theme';
import { StatusBadge } from './StatusBadge';
import gliderLogo from '../assets/glider_logo_ai.png';

interface HelpGuidePageProps {
  hasActiveProject: boolean;
  activeProjectName?: string;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  onBackToWorkspace: () => void;
  onJumpToStep: (stepId: StepId) => void;
  onOpenWorkflowView: () => void;
}

interface StepGuideItem {
  stepId: StepId;
  order: number;
  title: string;
  subtitle: string;
  milestone?: string;
  Icon: typeof Settings2;
  accent: string;
  actions: string[];
  completeWhen: string;
  tip: string;
}

const STEP_GUIDES: StepGuideItem[] = [
  {
    stepId: 'project_setup',
    order: 1,
    title: 'Project setup',
    subtitle: 'Anchor your workspace identity, goals, and target folder on disk.',
    Icon: Settings2,
    accent: 'text-sky-700 dark:text-sky-300',
    actions: [
      'Enter a clear Project Name, Description, and measurable Goals.',
      'Set the Local Workspace Path (for example, C:\\WorkSpace\\MyApp) where files should be scaffolded.',
      'Optionally specify Owner/Team, target environment, visibility, or any upfront blockers.',
    ],
    completeWhen: 'Project name, description, and local workspace path are filled in with zero active blockers.',
    tip: 'If you leave Local Workspace Path empty, Step 3 (Workspace and Git) automatically flags itself Blocked so you know what to fix first.',
  },
  {
    stepId: 'stack_architecture',
    order: 2,
    title: 'Stack and architecture',
    subtitle: 'Pick a curated preset or manually configure every layer and database.',
    Icon: Layers,
    accent: 'text-indigo-700 dark:text-indigo-300',
    actions: [
      'Choose Select Preset for a fast starting stack (MERN TypeScript, Next.js + Postgres, FastAPI + React, Microservices, or Expo Mobile), or switch to Manual Configure.',
      'Customize frontend, backend, API style, architecture pattern, auth, testing, and architectural guidelines.',
      'Add one or more databases with roles (primary, cache, vector, search) — or check "No database required" for stateless apps.',
    ],
    completeWhen: 'At least a frontend or backend, an architecture pattern, and a database decision are set.',
    tip: 'Your stack and architecture choices automatically drive the folder tree in Step 3 and the technical guidelines in Step 5.',
  },
  {
    stepId: 'workspace_git',
    order: 3,
    title: 'Workspace and Git',
    subtitle: 'Preview the generated folder tree, scaffold locally, and get ready-to-run Git commands.',
    Icon: FolderGit2,
    accent: 'text-cyan-800 dark:text-cyan-300',
    actions: [
      'Inspect the live Folder Structure Preview and click files (README.md, .gitignore, .env.example) to check starter contents.',
      'Add custom folders/files or hide defaults you do not need.',
      'Run Dry-Run Check first if you want a safe preview, then click Scaffold Local Workspace to create folders and starter files on disk.',
      'Configure your remote URL, default branch, and commit convention, then copy the generated Git setup script or run git init locally.',
    ],
    completeWhen: 'Local workspace is scaffolded without errors and no blockers remain.',
    tip: 'By default, scaffolding skips existing files so your work is never overwritten unless you explicitly check "Overwrite existing files".',
  },
  {
    stepId: 'story_feature',
    order: 4,
    title: 'Story or feature',
    subtitle: 'Define the exact story, feature, or bug fix with testable acceptance criteria.',
    Icon: ListChecks,
    accent: 'text-violet-700 dark:text-violet-300',
    actions: [
      'Select Story, Feature, or Bug Fix and set priority.',
      'Write a focused title and clear problem statement / expected behavior.',
      'Add impacted modules, technical constraints, and non-goals so the coding prompt stays tightly scoped.',
      'Add concrete, verifiable Acceptance Criteria (these flow directly into both the Prompt and Verify results checklist).',
    ],
    completeWhen: 'Active work item has a title, description, and at least one acceptance criterion.',
    tip: 'You can keep multiple work items in one project and switch the active item whenever you move to the next feature or bug fix.',
  },
  {
    stepId: 'prompt',
    order: 5,
    title: 'Prompt',
    subtitle: 'Generate, customize, estimate tokens, save drafts, and export reusable templates.',
    milestone: 'Milestone 1: Prompt Generation',
    Icon: Sparkles,
    accent: 'text-indigo-700 dark:text-indigo-300',
    actions: [
      'Pick a Prompt Style (Detailed Implementation, Plan-First, TDD, or Bug Triage) and toggle optional sections.',
      'Click Generate Coding Prompt to synthesize all decisions from Steps 1–4.',
      'Refine the prompt directly in the editor while watching the live Token Estimate & context window budget bars.',
      'Use the Token Optimizer panel right below the editor to inspect token-saving suggestions, preview the reworked prompt, and apply selected optimizations (with one-click Undo).',
      'Click Copy Prompt to paste into your coding assistant, save named Drafts to your workspace, or export JSON/Markdown templates to Google Drive, OneDrive, or local disk.',
    ],
    completeWhen: 'A non-empty coding prompt is generated and stays in sync with Steps 1–4.',
    tip: 'If you revisit Steps 1–4 and edit stack or acceptance criteria, Step 5 automatically flags the prompt as out of sync and offers one-click Regenerate.',
  },
  {
    stepId: 'verify_results',
    order: 6,
    title: 'Verify results',
    subtitle: 'Validate the implementation against acceptance criteria and record the final outcome.',
    milestone: 'Milestone 2: Implementation Verification',
    Icon: ShieldCheck,
    accent: 'text-emerald-700 dark:text-emerald-300',
    actions: [
      'After running your coding prompt and implementing the change, check off each Acceptance Criterion synced from Step 4.',
      'Choose an outcome: Passed, Passed w/ Notes, Failed, or Blocked.',
      'Enter a concise Result Summary, test/build commands executed, commit/PR reference, and evidence notes.',
      'Click Record Verification Result to save the audit entry and update both tabs.',
    ],
    completeWhen: 'ONLY when you explicitly record a Passed or Passed w/ Notes verification result.',
    tip: 'Recording Failed or Blocked marks this step Blocked so the Workflow View clearly highlights what needs another iteration before closing.',
  },
];

const FAQS = [
  {
    q: 'Why is "Verify results" still Not Started even after I generated and copied my prompt?',
    a: 'Prompt Generation (Step 5) and Implementation Verification (Step 6) are intentionally tracked as separate milestones. Generating a prompt only proves you are ready to build — Step 6 stays open until you actually run the implementation, check acceptance criteria, and click "Record Verification Result".',
  },
  {
    q: 'How do Interactive Workflow and Workflow View stay in sync?',
    a: 'Both tabs read and write the exact same saved project workflow. Any change you make in Interactive Workflow auto-saves and updates statuses, decisions, blockers, and artifacts in Workflow View immediately. From Workflow View, click any step and press "Open step" to jump straight to edit it.',
  },
  {
    q: 'Can I revisit earlier steps after generating a prompt?',
    a: 'Yes! You can click any step in the stepper bar at any time. If you modify Project setup, Stack & architecture, Workspace, or Story/Feature after generating a prompt, Glider App Studio detects the change and shows an "out of sync" banner on Step 5 so you can regenerate with one click.',
  },
  {
    q: 'How do Google Drive and OneDrive blueprint & template exports work?',
    a: 'In Step 5, choose JSON Template (full reusable Blueprint you can re-import later via the sidebar upload icon) or Markdown Guide. If GOOGLE_CLIENT_ID / ONEDRIVE_CLIENT_ID are configured in .env (or if you paste a temporary OAuth Bearer token), Glider App Studio uploads directly via Google Drive v3 or Microsoft Graph API. Without OAuth credentials, it downloads the template file locally so you can upload it immediately.',
  },
  {
    q: 'Are my projects private from other users?',
    a: 'Yes! Every account has its own private workspace — your projects, drafts, and custom stack lists are visible only to you. On the Team or Enterprise editions, you can use the Share button in the top header to invite specific teammates as Viewers or Editors.',
  },
  {
    q: 'Where are my project files stored?',
    a: 'All project-related files stay strictly on your own local machine in the specific folder you select in Step 1 (via "Choose Folder on This PC" or "Browse..."). Both your scaffolded project folders/files and all Glider App Studio artifacts (.glider/workflow.json, .glider/project-spec.md, .glider/prompts/latest-prompt.md, .glider/drafts/*.md, .glider/verification/verification-log.md, and .glider/exports/*) are written directly to your local folder — never stored on a remote server disk.',
  },
];

export function HelpGuidePage({
  hasActiveProject,
  activeProjectName,
  theme,
  onSetTheme,
  onBackToWorkspace,
  onJumpToStep,
  onOpenWorkflowView,
}: HelpGuidePageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-14">
      {/* Top Hero Banner */}
      <div className="rounded-2xl border border-indigo-300 bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-4 shadow-sm dark:border-indigo-500/35 dark:from-indigo-950/60 dark:via-slate-900 dark:to-slate-950 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-700">
                <img src={gliderLogo} alt="Glider App Studio logo" className="h-full w-full object-contain" />
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400 bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Glider App Studio — Guide &amp; Help
              </div>
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              From Idea to Application
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              <strong className="text-slate-900 dark:text-white">Glider App Studio</strong> brings together{' '}
              <strong className="text-slate-900 dark:text-white">Prompt Builder</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">Blueprints</strong>, and{' '}
              <strong className="text-slate-900 dark:text-white">Workflows</strong> into six connected steps shared
              between <strong className="text-slate-900 dark:text-white">Interactive Workflow</strong> and{' '}
              <strong className="text-slate-900 dark:text-white">Workflow View</strong>. Follow the guide below to move
              from initial idea to verified implementation cleanly.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-indigo-300 bg-white px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
                Prompt Builder — Token-optimized coding prompts &amp; drafts
              </span>
              <span className="rounded-full border border-indigo-300 bg-white px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
                Blueprints — Stack presets, scaffolding &amp; reusable templates
              </span>
              <span className="rounded-full border border-indigo-300 bg-white px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
                Workflows — Interactive steps, visual map &amp; verification
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Color theme mode"
              className="inline-flex rounded-xl border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  theme === 'light'
                    ? 'bg-indigo-700 text-white'
                    : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                White
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Dark
              </button>
            </div>

            <button
              type="button"
              onClick={onBackToWorkspace}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-400 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition hover:border-indigo-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to {activeProjectName ? `"${activeProjectName}"` : 'Workspace'}
            </button>
          </div>
        </div>

        {/* Quick 6-Step Visual Flow Pills + 2 Locked Enterprise Stages */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {STEP_GUIDES.map((s) => (
            <div key={s.stepId} className="flex items-center gap-2">
              <button
                type="button"
                disabled={!hasActiveProject}
                onClick={() => onJumpToStep(s.stepId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 transition hover:border-indigo-600 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-indigo-400 dark:hover:text-white cursor-pointer"
                title={hasActiveProject ? `Jump to Step ${s.order}: ${s.title}` : 'Select or create a project first'}
              >
                <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                  {s.order}.
                </span>
                <span>{s.title}</span>
              </button>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            </div>
          ))}
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-amber-500 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-950 dark:border-amber-400/50 dark:bg-amber-500/15 dark:text-amber-200">
            7. Build Code (Pro)
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-amber-500 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-950 dark:border-amber-400/50 dark:bg-amber-500/15 dark:text-amber-200">
            8. Deploy (Pro)
          </span>
        </div>
      </div>

      {/* WCAG Accessibility & Theme Notice */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-300 bg-indigo-100 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200">
            <Contrast className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            <div className="font-bold text-slate-900 dark:text-white">
              WCAG 2.1 AA/AAA Contrast & Accessibility (Dark & White Modes)
            </div>
            <p className="mt-0.5">
              Switch between <strong>White Mode</strong> and <strong>Dark Mode</strong> from the header, sidebar, or this
              Help page. Both themes maintain ≥ 4.5:1 text contrast, ≥ 3:1 control borders, high-visibility keyboard focus
              outlines, ARIA landmarks, and reduced-motion support.
            </p>
          </div>
        </div>
      </div>

      {/* Dual-Tab Model & Two Milestones */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 dark:shadow-none">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Sliders className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            Two Tabs, One Source of Truth
          </div>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            <li className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/75">
              <strong className="text-indigo-800 dark:text-indigo-300">1. Interactive Workflow:</strong> Your hands-on
              workspace to define stack, scaffold local folders, add stories with acceptance criteria, generate/edit
              prompts, save drafts, export templates, and log verification results.
            </li>
            <li className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/75">
              <strong className="text-cyan-800 dark:text-cyan-300">2. Workflow View:</strong> A read-only visual pipeline
              map showing every step&apos;s status, decisions, blockers, and generated files or prompts. Click any node
              to inspect it, then press <strong>Open step</strong> to jump straight to editing.
            </li>
          </ul>
          {hasActiveProject && (
            <button
              type="button"
              onClick={onOpenWorkflowView}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline dark:text-cyan-300 cursor-pointer"
            >
              <Map className="h-3.5 w-3.5" aria-hidden="true" />
              Open Workflow View for current project
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 dark:shadow-none">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            Separate Milestones & Step Statuses
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            Prompt creation and implementation verification are tracked independently so a generated prompt is never
            mistaken for verified code:
          </p>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 dark:border-indigo-500/40 dark:bg-indigo-950/35">
              <span className="font-semibold text-indigo-950 dark:text-indigo-200">Milestone 1: Prompt Generation</span>
              <span className="text-[11px] font-medium text-indigo-800 dark:text-indigo-300">
                Complete when prompt is generated
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-400 bg-emerald-50 px-3 py-2 dark:border-emerald-500/40 dark:bg-emerald-950/35">
              <span className="font-semibold text-emerald-950 dark:text-emerald-200">Milestone 2: Verification</span>
              <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                Complete only when result is recorded
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <StatusBadge status="not_started" size="xs" />
            <StatusBadge status="in_progress" size="xs" />
            <StatusBadge status="blocked" size="xs" />
            <StatusBadge status="complete" size="xs" />
          </div>
          <p className="mt-2 text-[11px] text-slate-700 dark:text-slate-300">
            Missing required fields are highlighted directly inside the relevant step; explicit blockers or failed
            verifications turn a step <span className="font-semibold text-rose-800 dark:text-rose-300">Blocked</span>{' '}
            across both tabs.
          </p>
        </div>
      </div>

      {/* Detailed Step-by-Step Walkthrough */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Step-by-Step Walkthrough</h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Follow Steps 1 through 6 in order for a new project, or jump directly to any step to refine earlier decisions.
          </p>
        </div>

        <div className="space-y-3.5">
          {STEP_GUIDES.map((guide) => {
            const Icon = guide.Icon;
            return (
              <div
                key={guide.stepId}
                className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs transition hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none dark:hover:border-slate-700"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                      <Icon className={`h-5 w-5 ${guide.accent}`} aria-hidden="true" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-900 dark:bg-slate-800 dark:text-slate-200">
                          Step {guide.order}
                        </span>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{guide.title}</h3>
                        {guide.milestone && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              guide.stepId === 'prompt'
                                ? 'border-indigo-400 bg-indigo-100 text-indigo-900 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200'
                                : 'border-emerald-500 bg-emerald-100 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                            }`}
                          >
                            {guide.milestone}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{guide.subtitle}</p>
                    </div>
                  </div>

                  {hasActiveProject && (
                    <button
                      type="button"
                      onClick={() => onJumpToStep(guide.stepId)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
                    >
                      Open Step {guide.order}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      What to do
                    </div>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-800 dark:text-slate-100">
                      {guide.actions.map((act, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-700 dark:text-indigo-400"
                            aria-hidden="true"
                          />
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2.5 lg:col-span-5">
                    <div className="rounded-xl border border-emerald-400 bg-emerald-50 p-3 text-xs dark:border-emerald-500/35 dark:bg-emerald-950/30">
                      <div className="font-bold text-emerald-900 dark:text-emerald-300">Marked Complete when:</div>
                      <p className="mt-1 text-emerald-950 dark:text-emerald-100">{guide.completeWhen}</p>
                    </div>
                    <div className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-xs dark:border-amber-500/35 dark:bg-amber-950/30">
                      <div className="flex items-center gap-1.5 font-bold text-amber-950 dark:text-amber-300">
                        <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                        Tip
                      </div>
                      <p className="mt-1 text-amber-950 dark:text-amber-100">{guide.tip}</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Getting Results Loop: Iterate & Re-Verify */}
      <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 dark:shadow-none">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <RefreshCw className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          Recommended Loop to Get Reliable Coding Results
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              num: '01',
              title: 'Configure & Scope',
              body: 'Complete Steps 1–4 with clear acceptance criteria and non-goals so your coding assistant has full context.',
            },
            {
              num: '02',
              title: 'Generate & Copy Prompt',
              body: 'In Step 5, generate the prompt, check the token estimate, save a draft snapshot, and copy it to your coding agent.',
            },
            {
              num: '03',
              title: 'Implement & Test',
              body: 'Run the implementation in your scaffolded local workspace, execute builds/tests, and verify each acceptance criterion.',
            },
            {
              num: '04',
              title: 'Record Result or Iterate',
              body: 'In Step 6, record Passed to close the milestone — or record Failed/Blocked, refine Step 4/5, regenerate, and re-verify.',
            },
          ].map((card) => (
            <div
              key={card.num}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/80"
            >
              <div className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300">{card.num}</div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{card.title}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">{card.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Drafts, Cloud Export, Data Safety & Persistence Reference */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Data Safety Shield
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            Scans prompts locally for API keys, DB credentials, JWTs, private keys, and user paths with one-click
            redaction, sanitized cloud exports, and full workspace JSON backup/restore in the sidebar.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
            <Database className="h-4 w-4" aria-hidden="true" />
            Automatic Workspace Sync
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            Every edit, step position, and active tab is persisted automatically so you can close the browser and resume
            exactly where you left off.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
            <CloudUpload className="h-4 w-4" aria-hidden="true" />
            Drive &amp; OneDrive Export
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            Export your entire project workflow as a reusable <code className="font-mono font-semibold">.json</code>{' '}
            template (sanitized by default) or a shareable <code className="font-mono font-semibold">.md</code> guide.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
            <AlertOctagon className="h-4 w-4" aria-hidden="true" />
            Blocker Visibility
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            Flag blockers on any step to immediately mark it <strong>Blocked</strong> in the stepper bar, project list,
            and Workflow View summary panel.
          </p>
        </div>
      </div>

      {/* FAQ Accordion */}
      <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/65 dark:shadow-none">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <HelpCircle className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
          Frequently Asked Questions
        </div>
        <div className="mt-4 space-y-2">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-slate-300 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/75"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900 cursor-pointer"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                  )}
                </button>
                {isOpen && (
                  <div className="border-t border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-slate-200 pt-4 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
        <strong className="font-semibold text-slate-800 dark:text-slate-200">Glider App Studio</strong> — From idea to
        application &bull; A product of{' '}
        <strong className="font-semibold text-slate-800 dark:text-slate-200">Nexawaretech LLC</strong>. &copy;{' '}
        {new Date().getFullYear()} Nexawaretech LLC. All rights reserved.
      </footer>
    </div>
  );
}
