import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Palette,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_PROMPT_THEMES,
  SEMANTIC_CATEGORIES,
  SEMANTIC_GROUPS,
  parsePromptDocument,
  validateColorContrastOnTheme,
  type NavigatorTabId,
  type PromptThemeId,
} from '@glider/shared';
import { usePromptTheme } from '../hooks/usePromptTheme';
import { SemanticIcon } from './SemanticIcon';
import { PromptSemanticCanvas } from './PromptSemanticCanvas';

const SAMPLE_PREVIEW_PROMPT = `# Customer Billing API Modernization

## 1. Project Context
Build a resilient billing microservice for {{ProjectName}} under C:\\WorkSpace\\Nexaware\\billing-api.

## 2. Architecture & Technology Stack
- Pattern: Modular Monolith with SOLID and DRY principles
- Frameworks: React 19, Express, Mongoose, TypeScript v5.7.3
- Database: MongoDB (TABLE project_workspaces, PRIMARY KEY)
- Environment: MONGODB_URI, AUTH_SECRET

## 3. API Specifications & Security
- POST /api/projects/:id/workflow MUST validate auth session.
- NEVER expose credentials or skip Data Safety Shield.
- SHOULD follow camelCase and PascalCase naming conventions.

## 4. Acceptance Criteria
- [x] AC-01: Glider Midnight theme loads by default
- [ ] AC-02: TODO verify parsePromptDocument() performance

\`\`\`typescript
export interface BillingInvoice {
  id: string;
  amountCents: number;
}
\`\`\``;

const FONT_OPTIONS = [
  { label: 'JetBrains Mono (Default)', value: '"JetBrains Mono", "Cascadia Code", Consolas, monospace' },
  { label: 'Cascadia Code', value: '"Cascadia Code", Consolas, monospace' },
  { label: 'Fira Code / Monospace', value: '"Fira Code", Consolas, ui-monospace, monospace' },
  { label: 'System Monospace', value: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
];

export function PromptThemeSettings({ onNotify }: { onNotify?: (msg: string) => void }) {
  const {
    preferences,
    theme,
    disabledCategorySet,
    saving,
    updatePreferences,
    setCategoryColor,
    resetCategoryColor,
    restoreAllDefaults,
    exportThemeJson,
    importThemeJson,
  } = usePromptTheme();

  const [catSearch, setCatSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const previewDoc = useMemo(
    () => parsePromptDocument(SAMPLE_PREVIEW_PROMPT, { isSynthesizedFromMetadata: true }),
    [],
  );

  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return SEMANTIC_CATEGORIES.filter((c) => {
      if (selectedGroup !== 'all' && c.group !== selectedGroup) return false;
      if (!q) return true;
      return c.label.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
    });
  }, [catSearch, selectedGroup]);

  const handleExportTheme = () => {
    const json = exportThemeJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `glider-prompt-theme-${preferences.themeId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify?.('Exported Prompt Editor theme JSON');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const res = importThemeJson(await file.text());
    if (res.ok) {
      onNotify?.('Imported Prompt Editor theme JSON');
    } else {
      setImportError(res.error || 'Invalid theme JSON');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Prompt Editor Theme &amp; Semantic Highlighting (GPS-UI-001)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {saving ? 'Saving preferences to your account...' : 'Changes apply live across all prompt editors and persist to your account.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportTheme}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => {
              restoreAllDefaults();
              onNotify?.('Restored Glider Midnight default prompt editor settings');
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-red-500 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore Defaults
          </button>
        </div>
      </div>

      {importError && (
        <div role="alert" className="rounded-md border border-red-400 bg-red-50 px-3 py-2 text-xs text-red-900 dark:bg-red-950/40 dark:text-red-200">
          {importError}
        </div>
      )}

      {/* Theme Selection Grid */}
      <div>
        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          Prompt Editor Theme
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(DEFAULT_PROMPT_THEMES) as PromptThemeId[]).map((tid) => {
            const t = DEFAULT_PROMPT_THEMES[tid];
            const active = preferences.themeId === tid;
            return (
              <button
                key={tid}
                type="button"
                aria-pressed={active}
                onClick={() => updatePreferences({ themeId: tid })}
                className={`flex flex-col justify-between rounded-lg border p-3 text-left transition cursor-pointer ${
                  active
                    ? 'border-cyan-600 bg-cyan-50/50 ring-1 ring-cyan-600 dark:border-cyan-400 dark:bg-cyan-950/40'
                    : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{t.name}</span>
                  {active && <CheckCircle2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />}
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{t.description}</p>
                <div className="mt-2.5 flex items-center gap-1">
                  {[
                    t.colors.editorBackground,
                    t.colors.sectionHeading,
                    t.colors.instructions,
                    t.colors.generatedIndicator,
                    t.colors.activeLegendBorder,
                  ].map((hex, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-3.5 rounded-xs border border-slate-400/50"
                      style={{ backgroundColor: hex }}
                      aria-hidden="true"
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Preview */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Live Theme Preview — {theme.name}
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            BG {theme.colors.editorBackground} · Text {theme.colors.defaultText}
          </span>
        </div>
        <PromptSemanticCanvas
          doc={previewDoc}
          theme={theme}
          preferences={preferences}
          disabledCategories={disabledCategorySet}
          collapsedSectionIds={new Set()}
          activeLineNumber={4}
          hoveredCategoryId={null}
          emphasizedLineNumber={null}
          emphasizedCategoryId={null}
          isSynthesizedFromMetadata
          maxHeightClass="max-h-72"
          onSelectLine={() => {}}
          onToggleCollapseSection={() => {}}
        />
      </div>

      {/* Editor Typography & Behavior Preferences */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2">
        <div className="space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Typography &amp; Layout
          </div>
          <div>
            <label htmlFor="pe-font-family" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Editor Font Family
            </label>
            <select
              id="pe-font-family"
              value={preferences.fontFamily}
              onChange={(e) => updatePreferences({ fontFamily: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pe-font-size" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Font Size ({preferences.fontSize}px)
              </label>
              <input
                id="pe-font-size"
                type="range"
                min={12}
                max={20}
                value={preferences.fontSize}
                onChange={(e) => updatePreferences({ fontSize: Number(e.target.value) })}
                className="mt-1.5 w-full accent-cyan-600"
              />
            </div>
            <div>
              <label htmlFor="pe-line-height" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Line Height ({preferences.lineHeight})
              </label>
              <input
                id="pe-line-height"
                type="range"
                min={1.3}
                max={2.2}
                step={0.1}
                value={preferences.lineHeight}
                onChange={(e) => updatePreferences({ lineHeight: Number(e.target.value) })}
                className="mt-1.5 w-full accent-cyan-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pe-default-tab" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Default Navigator Tab
              </label>
              <select
                id="pe-default-tab"
                value={preferences.defaultNavigatorTab}
                onChange={(e) => updatePreferences({ defaultNavigatorTab: e.target.value as NavigatorTabId })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="outline">Outline</option>
                <option value="legend">Color Legend</option>
                <option value="insights">Insights</option>
              </select>
            </div>
            <div>
              <label htmlFor="pe-shortcut" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Toggle Legend Shortcut
              </label>
              <input
                id="pe-shortcut"
                type="text"
                value={preferences.shortcutToggleLegend}
                onChange={(e) => updatePreferences({ shortcutToggleLegend: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Behavior &amp; Accessibility Toggles
          </div>
          {(
            [
              ['semanticHighlighting', 'Enable semantic highlighting'],
              ['sectionBorders', 'Show 3px semantic section left borders'],
              ['showCompactLegend', 'Show compact horizontal legend below toolbar'],
              ['wordWrap', 'Enable word wrapping'],
              ['showLineNumbers', 'Show line numbers'],
              ['sectionFolding', 'Enable collapsible sections'],
              ['generatedIndicators', 'Show generated content metadata indicator'],
              ['autoHighlightActiveCategory', 'Auto-highlight active cursor category in legend'],
              ['showOccurrenceCounts', 'Show occurrence counts in legend'],
              ['rememberPanelVisibility', 'Remember navigator panel visibility & width'],
              ['aaaContrastMode', 'Force WCAG AAA high-contrast palette'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-2 py-0.5 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-200">{label}</span>
              <input
                type="checkbox"
                checked={Boolean(preferences[key])}
                onChange={(e) => updatePreferences({ [key]: e.target.checked })}
                className="h-4 w-4 accent-cyan-700"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Per-Category Color Customization with Live WCAG Contrast Validation */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Semantic Category Color Overrides ({SEMANTIC_CATEGORIES.length} categories)
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Colors are validated live against editor background, active line, selection, and legend hover surfaces.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter category group"
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Groups</option>
              {SEMANTIC_GROUPS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search semantic categories"
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="Filter categories..."
                className="rounded-md border border-slate-300 bg-white py-1 pl-7 pr-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
        </div>

        <div className="grid max-h-96 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {filteredCategories.map((cat) => {
            const hex = theme.categoryColors[cat.id] || cat.darkColor;
            const contrast = validateColorContrastOnTheme(hex, theme);
            const hasOverride = Boolean(preferences.customColors[cat.id]);

            return (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <input
                    type="color"
                    aria-label={`${cat.label} color picker`}
                    value={hex}
                    onChange={(e) => setCategoryColor(cat.id, e.target.value)}
                    className="h-6 w-7 shrink-0 cursor-pointer rounded border border-slate-300 bg-transparent p-0"
                  />
                  <SemanticIcon name={cat.icon} color={hex} className="h-3.5 w-3.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900 dark:text-slate-100">{cat.label}</div>
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span
                        className={`rounded px-1 font-mono font-bold ${
                          contrast.passesAAA
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : contrast.passesAA
                              ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-300'
                              : 'bg-red-500/20 text-red-700 dark:text-red-300'
                        }`}
                        title={`Default BG ${contrast.ratioOnDefault}:1 · Active Line ${contrast.ratioOnActiveLine}:1 · Selection ${contrast.ratioOnSelection}:1`}
                      >
                        {contrast.passesAAA ? 'AAA' : contrast.passesAA ? 'AA' : 'Low'} ({contrast.ratioOnDefault}:1)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <input
                    type="text"
                    aria-label={`${cat.label} hex code`}
                    value={hex}
                    onChange={(e) => {
                      if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) {
                        setCategoryColor(cat.id, e.target.value);
                      }
                    }}
                    className="w-20 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] uppercase dark:border-slate-700 dark:bg-slate-900"
                  />
                  {hasOverride && (
                    <button
                      type="button"
                      onClick={() => resetCategoryColor(cat.id)}
                      title="Reset category color to theme default"
                      aria-label={`Reset ${cat.label} color`}
                      className="rounded p-1 text-slate-500 hover:text-cyan-700 dark:text-slate-400 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
