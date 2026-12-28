import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Columns2,
  Contrast,
  Cpu,
  Database,
  Expand,
  FolderGit2,
  HelpCircle,
  Keyboard,
  Layers,
  Lightbulb,
  ListChecks,
  Map,
  Moon,
  Palette,
  RefreshCw,
  ScanSearch,
  Search,
  Settings2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Wand2,
} from 'lucide-react';
import type { StepId } from '@glider/shared';
import type { ThemeMode } from '../theme';
import { EDITIONS, type AppRouteId } from '../design-system/entitlements';
import { StatusBadge } from './StatusBadge';
import { PageHeader, StatusIndicator, WorkspacePanel } from './ui';

interface HelpGuidePageProps {
  hasActiveProject: boolean;
  activeProjectName?: string;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  onBackToWorkspace: () => void;
  onJumpToStep: (stepId: StepId) => void;
  onOpenWorkflowView: () => void;
  onNavigate?: (route: AppRouteId) => void;
}

type HelpTabId = 'new_features' | 'workflow' | 'prompt_highlighting' | 'shortcuts_editions' | 'faq';

interface FeatureDocCard {
  id: string;
  title: string;
  badge: string;
  badgeTone: 'info' | 'success' | 'warning' | 'locked';
  icon: typeof Palette;
  summary: string;
  highlights: string[];
  route?: AppRouteId;
  actionLabel?: string;
}

const NEW_FEATURE_DOCS: readonly FeatureDocCard[] = [
  {
    id: 'semantic_highlighting',
    title: 'Semantic Prompt Highlighting & Interactive Color Legend (GPS-UI-001)',
    badge: 'New · Glider Midnight',
    badgeTone: 'info',
    icon: Palette,
    summary:
      'Local, deterministic semantic highlighting across all prompt editors and viewers with the Glider Midnight default theme (#0F172A canvas, #E2E8F0 text, #C084FC headings, #67E8F9 instructions).',
    highlights: [
      '52 semantic categories across 7 groups with automatic section alias recognition (e.g., "Tech Stack" -> Technology Stack, "DB" -> Database, "Solution Architecture" -> Architecture).',
      '14-language fenced code block highlighting (C#, TypeScript, JavaScript, Python, SQL, JSON, YAML, HTML, CSS, XML, Bash, PowerShell, Dockerfile, Markdown).',
      'Dockable 3-tab Prompt Navigator: Outline (collapsible sections + per-section estimated tokens), Color Legend (search, filters, Prev/Next occurrence navigation, per-category toggle), and Insights (completeness, missing sections, unresolved placeholders, optimization opportunities).',
      'Zero external AI calls and zero extra tokens — copied and exported prompts remain pure unmodified text.',
    ],
    route: 'settings',
    actionLabel: 'Customize in Settings',
  },
  {
    id: 'fullscreen_editable',
    title: 'Editable Full Screen Prompt Viewer & Hide Panels (Zen Mode)',
    badge: 'New',
    badgeTone: 'success',
    icon: Expand,
    summary:
      'Review and edit prompts in a full-viewport workspace that temporarily hides surrounding sidebar, header, status bar, and inspector components.',
    highlights: [
      'Click "Full Screen" from the Prompt Editor toolbar or any Prompt Viewer bar (Prompt Builder, Prompt Optimizer, Workflow View, Prompt Library, Project Transformation).',
      'Switch seamlessly between Split (live editor + live color-coded preview), Edit (full-width editor), and Color View (full-width semantic review).',
      'Click "Hide Panels" to temporarily collapse toolbars, compact legend, and navigator into a minimal floating pill — press Esc to restore panels or exit Full Screen.',
    ],
  },
  {
    id: 'reverse_engineering',
    title: 'Read-Only Reverse Engineering Wizard',
    badge: 'Basic & Advanced',
    badgeTone: 'success',
    icon: ScanSearch,
    summary:
      'Import an existing local workspace or Git repository in strictly read-only mode to discover stack, architecture, modules, APIs, database entities, security, and candidate stories.',
    highlights: [
      '7-step guided wizard with execution engine selector (Static Analysis, External AI, Local AI, Cloud AI, Hybrid).',
      'Never modifies or executes source files; automatically skips .env, private keys, and credential files.',
      'Classifies findings as Discovered, Inferred, Needs Review, or Not Available and never fabricates prior prompts or verification results.',
    ],
    route: 'reverse_engineering',
    actionLabel: 'Open Reverse Engineering',
  },
  {
    id: 'prompt_optimizer',
    title: 'Standalone Prompt Optimizer & Token Analyzer',
    badge: 'All Editions',
    badgeTone: 'info',
    icon: Wand2,
    summary:
      'Optimize any standalone or project prompt for GPT-4o, GPT-4.1, Claude 3.7 Sonnet, Gemini 2.5 Pro/Flash, DeepSeek V3, or Local LLMs with side-by-side and line-diff comparison.',
    highlights: [
      'Conservative, Balanced, and Aggressive optimization modes with per-suggestion Accept/Reject controls.',
      'Preserves the original prompt immutably across versioned sessions and clearly separates heuristic token estimates from provider-reported usage.',
      'Includes per-section token distribution, estimated cost savings, Data Safety Shield scanning, and one-click Apply to Linked Project.',
    ],
    route: 'prompt_optimizer',
    actionLabel: 'Open Prompt Optimizer',
  },
  {
    id: 'project_transformation',
    title: 'Project Transformation & Modernization Workspace',
    badge: 'Transform Edition',
    badgeTone: 'locked',
    icon: ArrowLeftRight,
    summary:
      'Plan technology migrations and architecture modernization with side-by-side source vs. target profiles, compatibility gap assessments, rollback plans, and migration prompt generation.',
    highlights: [
      'Compares your existing project stack against target frontend, backend, architecture pattern, and database choices.',
      'Generates a reviewable compatibility report, rollback strategy, and color-coded migration prompt.',
    ],
    route: 'project_transformation',
    actionLabel: 'Open Transformation',
  },
  {
    id: 'enterprise_shell',
    title: 'Enterprise App Shell, Command Palette & Settings Console',
    badge: 'Standardized UI',
    badgeTone: 'info',
    icon: Columns2,
    summary:
      'Unified enterprise workspace shell featuring Global Header, collapsible Left Navigation Sidebar, resizable Contextual Inspector, Global Status Bar, and 14-category Settings.',
    highlights: [
      'Press Ctrl+K (or Cmd+K) anywhere to search and jump to any project, workflow stage, or module.',
      'Supports Light, Dark, and System themes plus Comfortable and Compact workspace density modes.',
      'Includes Brainstorm Studio, Blueprints, Prompt Library (with inline semantic inspector), Project Knowledge, Usage & Analytics, and Team Management.',
    ],
    route: 'dashboard',
    actionLabel: 'Go to Dashboard',
  },
];

interface StepGuideItem {
  stepId: StepId;
  order: number;
  title: string;
  subtitle: string;
  milestone?: string;
  Icon: typeof Settings2;
  actions: string[];
  completeWhen: string;
  tip: string;
}

const STEP_GUIDES: StepGuideItem[] = [
  {
    stepId: 'project_setup',
    order: 1,
    title: 'Project Setup',
    subtitle: 'Anchor your workspace identity, goals, and target folder on disk.',
    Icon: Settings2,
    actions: [
      'Enter Project Name, Description, and measurable Goals.',
      'Set the Local Workspace Path or connect a local folder via Browser File System Access.',
      'Specify Owner/Team, target environment, visibility, or upfront blockers.',
    ],
    completeWhen: 'Project name, description, and local workspace path are filled in with zero active blockers.',
    tip: 'If Local Workspace Path is empty, Workspace & Git flags itself Blocked so you know what to configure first.',
  },
  {
    stepId: 'stack_architecture',
    order: 2,
    title: 'Technology Stack & Architecture (Stages 2–3)',
    subtitle: 'Pick a curated preset or manually configure frontend, backend, architecture, and databases.',
    Icon: Cpu,
    actions: [
      'Use Technology Stack stage to choose presets or customize frontend/backend frameworks and languages.',
      'Use Architecture stage to select architecture patterns, API styles, multiple databases (or Stateless), authentication, testing, and deployment.',
      'Add custom options anytime via Settings > Workspace & Stack Lists.',
    ],
    completeWhen: 'At least a frontend or backend, an architecture pattern, and a database decision are set.',
    tip: 'Stack & architecture decisions automatically drive the generated folder tree and prompt technical guidelines.',
  },
  {
    stepId: 'workspace_git',
    order: 4,
    title: 'Workspace and Git',
    subtitle: 'Preview the generated folder tree, scaffold locally, and run Git initialization.',
    Icon: FolderGit2,
    actions: [
      'Inspect starter files (README.md, .gitignore, .env.example) and add custom folders or files.',
      'Run Dry-Run Check first, then scaffold folders and .glider artifacts directly onto your local machine.',
      'Copy generated Git setup commands or initialize Git locally.',
    ],
    completeWhen: 'Local workspace is scaffolded without errors and no blockers remain.',
    tip: 'Scaffolding skips existing files by default so your work is never overwritten unless you opt in.',
  },
  {
    stepId: 'story_feature',
    order: 5,
    title: 'Features and Stories',
    subtitle: 'Define stories, features, or bug fixes with testable acceptance criteria.',
    Icon: ListChecks,
    actions: [
      'Select Story, Feature, or Bug Fix and set priority.',
      'Document impacted areas, technical constraints, and explicit non-goals.',
      'Add concrete Acceptance Criteria that flow into both the Prompt and Implementation Verification.',
    ],
    completeWhen: 'Active work item has a title, summary, and at least one acceptance criterion.',
    tip: 'You can promote ideas directly from Brainstorm Studio into your active project backlog.',
  },
  {
    stepId: 'prompt',
    order: 6,
    title: 'Prompt Generation',
    subtitle: 'Synthesize, color-inspect, edit in Full Screen, optimize tokens, and export templates.',
    milestone: 'Milestone 1: Prompt Generation',
    Icon: Sparkles,
    actions: [
      'Choose a Prompt Style (Detailed, Plan-First, TDD, or Bug Triage) and toggle context sections.',
      'Edit in Split, Edit, Color View, or Full Screen mode with Glider Midnight semantic highlighting and the 3-tab Navigator.',
      'Use Token Optimizer, Data Safety Shield, Import AI Response, named Drafts, and Google Drive / OneDrive / local template export.',
    ],
    completeWhen: 'A non-empty coding prompt is generated and stays in sync with upstream decisions.',
    tip: 'Press Alt+L to toggle the interactive Color Legend or click Full Screen to temporarily hide all surrounding panels.',
  },
  {
    stepId: 'verify_results',
    order: 7,
    title: 'Implementation Verification',
    subtitle: 'Verify acceptance criteria and record the implementation audit outcome.',
    milestone: 'Milestone 2: Implementation Verification',
    Icon: ShieldCheck,
    actions: [
      'Check off each Acceptance Criterion synced from Features and Stories.',
      'Select an outcome: Passed, Passed w/ Notes, Failed, or Blocked.',
      'Record summary, tests run, commit/PR reference, and evidence notes.',
    ],
    completeWhen: 'ONLY when you explicitly record a Passed or Passed w/ Notes verification result.',
    tip: 'Failed or Blocked outcomes mark the stage Blocked across Interactive Workspace and Workflow View.',
  },
];

const KEYBOARD_SHORTCUTS = [
  { keys: 'Ctrl + K / Cmd + K', scope: 'Global', description: 'Open Command Palette to search projects, workflow stages, and modules' },
  { keys: 'Alt + L', scope: 'Prompt Editor / Viewer', description: 'Toggle the interactive Semantic Color Legend & Prompt Navigator (configurable in Settings)' },
  { keys: 'Esc', scope: 'Full Screen / Panels', description: 'Restore hidden Zen toolbars -> close unpinned Color Legend -> exit Full Screen / dialogs' },
  { keys: 'Drag Canvas / Zoom +/-', scope: 'Workflow View', description: 'Pan and zoom the visual workflow graph; double-click any node to open that stage' },
];

const FAQS = [
  {
    q: 'Does semantic color highlighting add HTML or extra tokens when I copy or export a prompt?',
    a: 'No. Semantic highlighting is purely visual and runs locally in your browser with zero external AI calls and zero extra tokens. Copy, Download, Draft Save, Cloud Export, and AI submission always use your exact original unmodified prompt text.',
  },
  {
    q: 'How do I edit a prompt in Full Screen and temporarily hide the other panels?',
    a: 'Click the "Full Screen" button in the Prompt Editor toolbar (or in any Prompt Viewer bar). Inside Full Screen, choose Split (live editor + color preview), Edit, or Color View. Click "Hide Panels" to temporarily collapse toolbars, the legend, and navigator for a pure distraction-free canvas — press Esc or click "Show Toolbars" to restore everything.',
  },
  {
    q: 'How do I customize Glider Midnight colors or switch to High Contrast (WCAG AAA) mode?',
    a: 'Go to Settings > Appearance > Prompt Editor (or click the gear icon inside the Color Legend panel). You can choose from 7 themes (Glider Midnight, Glider Light, Developer Dark, Deep Ocean, High Contrast Dark, High Contrast Light, Custom), pick custom hex colors per category with live WCAG contrast validation, toggle AAA mode, and import/export theme JSON. Preferences persist per authenticated account.',
  },
  {
    q: 'Why is "Implementation Verification" still pending after I generated my prompt?',
    a: 'Prompt Generation (Milestone 1) and Implementation Verification (Milestone 2) are tracked independently so a generated prompt is never mistaken for verified code. Milestone 2 becomes Complete only after you check acceptance criteria and record a passing result.',
  },
  {
    q: 'How do Interactive Workspace and Workflow View stay synchronized?',
    a: 'Both tabs share the exact same saved project document. Changes in Interactive Workspace auto-save and immediately update the zoomable/pannable Workflow View map, milestones, decisions, blockers, and artifacts.',
  },
  {
    q: 'Does Reverse Engineering modify my source code or upload secrets?',
    a: 'Never. Reverse Engineering treats all files strictly as read-only untrusted text, automatically skips .env/key/credential files, never executes repository code, and never fabricates prior prompts or verification records.',
  },
  {
    q: 'Where are my project files stored, and are my projects private?',
    a: 'Every user account is strictly isolated (projects, drafts, stack catalogs, and prompt theme preferences). Local project files and .glider/* artifacts stay strictly on your own local machine via localhost or browser File System Access. Team sharing is available on Advanced and Transform editions.',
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
  onNavigate,
}: HelpGuidePageProps) {
  const [activeTab, setActiveTab] = useState<HelpTabId>('new_features');
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const q = searchQuery.trim().toLowerCase();

  const filteredFeatures = useMemo(() => {
    if (!q) return NEW_FEATURE_DOCS;
    return NEW_FEATURE_DOCS.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.highlights.some((h) => h.toLowerCase().includes(q)),
    );
  }, [q]);

  const filteredFaqs = useMemo(() => {
    if (!q) return FAQS;
    return FAQS.filter(
      (item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q),
    );
  }, [q]);

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        breadcrumbs={[{ label: 'Resources' }, { label: 'Documentation & Help' }]}
        title="Glider Prompt Studio — Documentation & Help"
        description="Complete guide to semantic prompt highlighting (GPS-UI-001), editable full-screen review, reverse engineering, prompt optimization, project transformation, and synchronized workflows."
        badge={<StatusIndicator size="xs" tone="info" label="v1.0 · GPS-UI-001" />}
        actions={
          <>
            <div
              role="group"
              aria-label="Quick light or dark mode"
              className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold cursor-pointer ${
                  theme === 'light' ? 'bg-cyan-700 text-white' : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                Light
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold cursor-pointer ${
                  theme === 'dark' ? 'bg-cyan-600 text-white' : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Dark
              </button>
            </div>
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to {activeProjectName || 'Workspace'}
            </button>
          </>
        }
        tabs={[
          { id: 'new_features', label: 'New Features', badge: NEW_FEATURE_DOCS.length, icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> },
          { id: 'prompt_highlighting', label: 'Prompt Color Legend', icon: <Palette className="h-3.5 w-3.5" aria-hidden="true" /> },
          { id: 'workflow', label: 'Workflow Guide', icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" /> },
          { id: 'shortcuts_editions', label: 'Shortcuts & Editions', icon: <Keyboard className="h-3.5 w-3.5" aria-hidden="true" /> },
          { id: 'faq', label: 'FAQ', badge: FAQS.length, icon: <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
        ]}
        activeTabId={activeTab}
        onSelectTab={(id) => setActiveTab(id as HelpTabId)}
      />

      {/* Quick Search Bar */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          aria-label="Search documentation and FAQs"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search features, shortcuts, themes, or FAQs..."
          className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {/* TAB 1: NEW FEATURES OVERVIEW */}
      {activeTab === 'new_features' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredFeatures.map((feat) => {
              const Icon = feat.icon;
              return (
                <WorkspacePanel
                  key={feat.id}
                  title={feat.title}
                  headerRight={<StatusIndicator size="xs" tone={feat.badgeTone} label={feat.badge} />}
                >
                  <div className="space-y-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-cyan-700 dark:border-slate-700 dark:bg-slate-800 dark:text-cyan-300">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <p className="leading-relaxed text-slate-700 dark:text-slate-300">{feat.summary}</p>
                    </div>
                    <ul className="space-y-1.5 pl-1 text-slate-700 dark:text-slate-200">
                      {feat.highlights.map((h, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                    {feat.route && onNavigate && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => onNavigate(feat.route!)}
                          className="inline-flex items-center gap-1 rounded-md border border-cyan-600/40 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-900 hover:bg-cyan-100 dark:bg-cyan-950/50 dark:text-cyan-200 cursor-pointer"
                        >
                          <span>{feat.actionLabel || 'Open Module'}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </WorkspacePanel>
              );
            })}
          </div>

          {/* Core Safety & Sync Callouts */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Data Safety Shield
              </div>
              <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                Locally detects API keys, DB URIs, JWTs, private keys, and home paths with one-click redaction and sanitized exports.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 font-bold text-cyan-700 dark:text-cyan-400">
                <CloudUpload className="h-4 w-4" aria-hidden="true" />
                Local-First &amp; Cloud Export
              </div>
              <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                Project files and .glider artifacts sync locally on your PC, with optional sanitized JSON/Markdown export to Google Drive or OneDrive.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 font-bold text-violet-700 dark:text-violet-400">
                <Contrast className="h-4 w-4" aria-hidden="true" />
                WCAG 2.1 AA / AAA Accessibility
              </div>
              <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                Validated color contrast, keyboard focus outlines, reduced-motion compliance, and optional High Contrast AAA themes.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SEMANTIC PROMPT HIGHLIGHTING & FULL SCREEN GUIDE */}
      {activeTab === 'prompt_highlighting' && (
        <div className="space-y-4">
          <WorkspacePanel
            title="Glider Midnight Default Palette & Semantic Categories (GPS-UI-001)"
            subtitle="Centralized single-source-of-truth registry powering editors, legends, outlines, and settings."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
              <div className="space-y-2 rounded-lg border border-slate-700 bg-[#0F172A] p-4 font-mono text-[#E2E8F0]">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  Glider Midnight Core Tokens
                </div>
                <div className="flex justify-between"><span>Editor Background</span><span className="text-[#94A3B8]">#0F172A</span></div>
                <div className="flex justify-between"><span>Default Prompt Text</span><span className="text-[#E2E8F0]">#E2E8F0</span></div>
                <div className="flex justify-between"><span>Section Headings</span><span className="text-[#C084FC]">#C084FC</span></div>
                <div className="flex justify-between"><span>Instructions</span><span className="text-[#67E8F9]">#67E8F9</span></div>
                <div className="flex justify-between"><span>Generated Content</span><span className="text-[#4ADE80]">#4ADE80</span></div>
                <div className="flex justify-between"><span>Active Legend / Cursor</span><span className="text-[#22D3EE]">#22D3EE</span></div>
                <div className="flex justify-between"><span>Database / Schema</span><span className="text-[#F472B6]">#F472B6</span></div>
                <div className="flex justify-between"><span>Required / MUST</span><span className="text-[#F87171]">#F87171</span></div>
                <div className="flex justify-between"><span>Placeholders / Warnings</span><span className="text-[#FACC15]">#FACC15</span></div>
              </div>

              <div className="space-y-3 text-slate-700 dark:text-slate-200">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white">How Bidirectional Legend Sync Works</h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    <li><strong>Legend → Editor:</strong> Click any category to scroll to its first occurrence and temporarily flash it; use Prev/Next arrows to step through all matches (e.g., <em>Occurrence 2 of 5</em>).</li>
                    <li><strong>Hover Preview:</strong> Hover over a legend entry or compact chip to temporarily emphasize matching tokens.</li>
                    <li><strong>Editor → Legend:</strong> Moving your cursor or clicking any line highlights its semantic category in the legend and expands the relevant group.</li>
                    <li><strong>Toggle Visibility:</strong> Click the eye icon on any category to turn off its visual highlight without altering a single character of prompt text.</li>
                  </ul>
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white">Editable Full Screen &amp; Hide Panels</h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    <li>Click <strong>Full Screen</strong> to open a full-viewport workspace that temporarily hides the sidebar, header, and status bar.</li>
                    <li>Use <strong>Split</strong> (live edit + live color preview), <strong>Edit</strong>, or <strong>Color View</strong> tabs.</li>
                    <li>Click <strong>Hide Panels</strong> for Zen mode (hides Full Screen header, compact legend, and navigator); press <kbd className="rounded border px-1 font-mono text-[10px]">Esc</kbd> to restore.</li>
                  </ul>
                </div>
              </div>
            </div>
          </WorkspacePanel>

          <WorkspacePanel
            title="3-Tab Prompt Navigator"
            subtitle="Open via the Color Legend button or Alt+L. Docked & resizable (260–420px) on desktop, overlay on tablet, bottom sheet on mobile."
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="font-bold text-cyan-800 dark:text-cyan-300">1. Outline</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Hierarchical section map with collapsible toggles, semantic icons, per-section estimated tokens, and missing/incomplete section badges.
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="font-bold text-cyan-800 dark:text-cyan-300">2. Color Legend</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  All 52 categories in 7 expandable groups with search, Used/Missing/Disabled filters, occurrence counters, and per-category highlight switches.
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="font-bold text-cyan-800 dark:text-cyan-300">3. Insights</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Live heuristic token/word/char counts, completeness score, duplicate section detection, unresolved placeholders, repeated lines, and optimization suggestions.
                </p>
              </div>
            </div>
          </WorkspacePanel>
        </div>
      )}

      {/* TAB 3: WORKFLOW WALKTHROUGH */}
      {activeTab === 'workflow' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <WorkspacePanel title="Two Synchronized Tabs, One Document">
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <li>
                  <strong className="text-cyan-800 dark:text-cyan-300">Interactive Workspace:</strong> Guided 7-stage wizard with Save Draft, Save &amp; Continue, unsaved indicator, and Resume Next Step.
                </li>
                <li>
                  <strong className="text-cyan-800 dark:text-cyan-300">Workflow View:</strong> Zoomable and pannable visual pipeline showing milestones, linked features/stories, decisions, blockers, and color-coded artifacts.
                </li>
              </ul>
              {hasActiveProject && (
                <button
                  type="button"
                  onClick={onOpenWorkflowView}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-800 hover:underline dark:text-cyan-300 cursor-pointer"
                >
                  <Map className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Workflow View for current project
                </button>
              )}
            </WorkspacePanel>

            <WorkspacePanel title="Two Separate Milestones & Step Statuses">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <strong>Milestone 1 (Prompt Generation)</strong> completes when a coding prompt is synthesized;{' '}
                <strong>Milestone 2 (Implementation Verification)</strong> completes only when a passing verification result is recorded.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <StatusBadge status="not_started" size="xs" />
                <StatusBadge status="in_progress" size="xs" />
                <StatusBadge status="blocked" size="xs" />
                <StatusBadge status="complete" size="xs" />
              </div>
            </WorkspacePanel>
          </div>

          <div className="space-y-3">
            {STEP_GUIDES.map((guide) => {
              const Icon = guide.Icon;
              return (
                <WorkspacePanel
                  key={guide.stepId}
                  title={`Stage ${guide.order}: ${guide.title}`}
                  subtitle={guide.subtitle}
                  headerRight={
                    <div className="flex items-center gap-2">
                      {guide.milestone && (
                        <StatusIndicator
                          size="xs"
                          tone={guide.stepId === 'prompt' ? 'info' : 'success'}
                          label={guide.milestone}
                        />
                      )}
                      {hasActiveProject && (
                        <button
                          type="button"
                          onClick={() => onJumpToStep(guide.stepId)}
                          className="inline-flex items-center gap-1 rounded-md bg-cyan-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                        >
                          Open
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  }
                >
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 text-xs">
                    <div className="lg:col-span-7 space-y-1.5">
                      {guide.actions.map((act, i) => (
                        <div key={i} className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
                          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                          <span>{act}</span>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2 lg:col-span-5">
                      <div className="rounded-md border border-emerald-500/35 bg-emerald-50/70 p-2.5 dark:bg-emerald-950/30">
                        <span className="font-bold text-emerald-900 dark:text-emerald-300">Complete when: </span>
                        <span className="text-emerald-950 dark:text-emerald-100">{guide.completeWhen}</span>
                      </div>
                      <div className="rounded-md border border-amber-500/35 bg-amber-50/70 p-2.5 dark:bg-amber-950/30">
                        <span className="inline-flex items-center gap-1 font-bold text-amber-900 dark:text-amber-300">
                          <Lightbulb className="h-3 w-3" aria-hidden="true" />
                          Tip:{' '}
                        </span>
                        <span className="text-amber-950 dark:text-amber-100">{guide.tip}</span>
                      </div>
                    </div>
                  </div>
                </WorkspacePanel>
              );
            })}
          </div>

          <WorkspacePanel title="Recommended Iteration Loop">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              {[
                { num: '01', title: 'Scope & Blueprint', body: 'Complete Project Setup, Stack, Architecture, and Acceptance Criteria.' },
                { num: '02', title: 'Highlight & Optimize', body: 'Inspect prompt in Split or Full Screen with Color Legend, Token Optimizer, and Data Safety Shield.' },
                { num: '03', title: 'Implement & Test', body: 'Run code generation in your local workspace and validate builds and tests.' },
                { num: '04', title: 'Verify or Iterate', body: 'Record Passed to close Milestone 2, or Failed/Blocked to refine and regenerate.' },
              ].map((step) => (
                <div key={step.num} className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-cyan-700 dark:text-cyan-400">
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    {step.num}
                  </div>
                  <div className="mt-1 font-bold text-slate-900 dark:text-white">{step.title}</div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{step.body}</p>
                </div>
              ))}
            </div>
          </WorkspacePanel>
        </div>
      )}

      {/* TAB 4: SHORTCUTS & EDITIONS */}
      {activeTab === 'shortcuts_editions' && (
        <div className="space-y-5">
          <WorkspacePanel title="Keyboard Shortcuts & Navigation Controls">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Shortcut</th>
                    <th className="py-2 pr-4">Context</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {KEYBOARD_SHORTCUTS.map((sc) => (
                    <tr key={sc.keys}>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-cyan-800 dark:text-cyan-300">{sc.keys}</td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">{sc.scope}</td>
                      <td className="py-2.5 text-slate-800 dark:text-slate-200">{sc.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </WorkspacePanel>

          <WorkspacePanel
            title="Editions & Feature Entitlements"
            subtitle="Feature access is dynamically driven by entitlements managed via Nexa Application Manager."
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
              {(['basic', 'advanced', 'transform'] as const).map((edKey) => {
                const ed = EDITIONS[edKey];
                return (
                  <div
                    key={ed.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{ed.label}</h3>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${ed.badgeClass}`}>
                        {ed.shortLabel}
                      </span>
                    </div>
                    <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">{ed.description}</p>
                    <div className="mt-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {ed.entitlements.length} entitled capabilities
                    </div>
                  </div>
                );
              })}
            </div>
          </WorkspacePanel>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            {[
              { icon: BookMarked, title: 'Prompt Library', desc: 'Search, copy, and semantically inspect all saved drafts & active prompts.' },
              { icon: Database, title: 'Project Knowledge', desc: 'Consolidated architecture decisions and workspace constraints.' },
              { icon: Sliders, title: '14-Category Settings', desc: 'Appearance, Prompt Editor themes, AI Engine, Stack Catalogs, Data Safety, Sync.' },
              { icon: BookOpen, title: 'Blueprints & Templates', desc: 'One-click curated stack blueprints and sanitized JSON/Markdown templates.' },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                  <Icon className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                  {title}
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-400">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: FAQ */}
      {activeTab === 'faq' && (
        <WorkspacePanel
          title="Frequently Asked Questions"
          subtitle={`${filteredFaqs.length} topic(s) available`}
        >
          <div className="space-y-2">
            {filteredFaqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900 cursor-pointer"
                  >
                    <span>{item.q}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </WorkspacePanel>
      )}

      <footer className="border-t border-slate-200 pt-4 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <strong className="font-semibold text-slate-800 dark:text-slate-200">Glider Prompt Studio</strong> — Enterprise
        Engineering &amp; Prompt Workspace &bull; A product of{' '}
        <strong className="font-semibold text-slate-800 dark:text-slate-200">Nexawaretech LLC</strong> &bull; &copy;{' '}
        {new Date().getFullYear()} Nexawaretech LLC. All rights reserved.
      </footer>
    </div>
  );
}
