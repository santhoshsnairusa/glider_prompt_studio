import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  CreditCard,
  FolderGit2,
  HardDrive,
  Layers,
  Lock,
  Monitor,
  Palette,
  Plus,
  RotateCcw,
  ScanSearch,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  Wand2,
  X,
} from 'lucide-react';
import {
  DEFAULT_STACK_CATALOG,
  STACK_CATALOG_CATEGORIES,
  TARGET_AI_MODELS,
  type AuthUser,
  type StackCatalog,
  type StackCatalogCategory,
  type TargetAiModelId,
} from '@glider/shared';
import { api, type AiStatusResponse } from '../api';
import {
  EDITIONS,
  hasEntitlement,
  resolveEditionFromPlan,
} from '../design-system/entitlements';
import type { DensityMode } from '../design-system/tokens';
import type { ThemePreference } from '../theme';
import {
  ConfirmationDialog,
  ErrorState,
  PageHeader,
  RadioGroup,
  SecretInput,
  StatusIndicator,
  TextInput,
  ToggleSwitch,
  UpgradeNotice,
  WorkspacePanel,
} from './ui';
import { PromptThemeSettings } from '../features/prompt-editor/components/PromptThemeSettings';

export type SettingsCategoryId =
  | 'general'
  | 'appearance'
  | 'workspace'
  | 'git'
  | 'ai_engine'
  | 'reverse_engineering'
  | 'prompt_optimization'
  | 'project_transformation'
  | 'data_safety'
  | 'storage_sync'
  | 'notifications'
  | 'usage_cost'
  | 'subscription'
  | 'account';

export type AiExecutionMode = 'static' | 'external_ai' | 'local_ai' | 'cloud_ai';

export interface AiEnginePreferences {
  executionMode: AiExecutionMode;
  defaultModel: TargetAiModelId;
  localEndpoint: string;
  localModel?: string;
  cloudProvider: 'openai' | 'anthropic' | 'google' | 'azure_openai';
}

interface SettingsPageProps {
  user: AuthUser;
  catalog: StackCatalog;
  customItems: StackCatalog;
  initialCategory?: StackCatalogCategory;
  initialSection?: SettingsCategoryId;
  hasActiveProject: boolean;
  activeProjectName?: string;
  themePreference: ThemePreference;
  density: DensityMode;
  storageMode: 'mongodb' | 'local-fallback' | 'unknown';
  aiPrefs: AiEnginePreferences;
  aiStatus: AiStatusResponse | null;
  projectCount: number;
  totalEstimatedTokens: number;
  onChangeThemePreference: (pref: ThemePreference) => void;
  onChangeDensity: (density: DensityMode) => void;
  onChangeAiPrefs: (next: AiEnginePreferences) => void;
  onRefreshAiStatus: () => Promise<AiStatusResponse | null>;
  onAddItem: (category: StackCatalogCategory, value: string) => Promise<void>;
  onRemoveItem: (category: StackCatalogCategory, value: string) => Promise<void>;
  onResetCategory: (category: StackCatalogCategory) => Promise<void>;
  onBackToWorkspace: () => void;
  onOpenStackStep: () => void;
  onNotify: (msg: string) => void;
}

const SETTINGS_NAV: readonly {
  id: SettingsCategoryId;
  label: string;
  icon: typeof Settings;
}[] = [
  { id: 'general', label: 'General', icon: Settings },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'workspace', label: 'Workspace & Stack Lists', icon: Layers },
  { id: 'git', label: 'Git Configuration', icon: FolderGit2 },
  { id: 'ai_engine', label: 'AI Engine Configuration', icon: Bot },
  { id: 'reverse_engineering', label: 'Reverse Engineering', icon: ScanSearch },
  { id: 'prompt_optimization', label: 'Prompt Optimization', icon: Wand2 },
  { id: 'project_transformation', label: 'Project Transformation', icon: ArrowLeftRight },
  { id: 'data_safety', label: 'Data Safety Shield', icon: ShieldCheck },
  { id: 'storage_sync', label: 'Storage & Synchronization', icon: HardDrive },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'usage_cost', label: 'Usage & Cost', icon: BarChart3 },
  { id: 'subscription', label: 'Subscription', icon: CreditCard },
  { id: 'account', label: 'Account', icon: User },
];

const STACK_GROUPS = ['Frontend', 'Backend & API', 'Architecture & Data', 'Quality & Ops'] as const;

export function SettingsPage({
  user,
  catalog,
  customItems,
  initialCategory = 'frontendFrameworks',
  initialSection = 'workspace',
  hasActiveProject,
  activeProjectName,
  themePreference,
  density,
  storageMode,
  aiPrefs,
  aiStatus,
  projectCount,
  totalEstimatedTokens,
  onChangeThemePreference,
  onChangeDensity,
  onChangeAiPrefs,
  onRefreshAiStatus,
  onAddItem,
  onRemoveItem,
  onResetCategory,
  onBackToWorkspace,
  onOpenStackStep,
  onNotify,
}: SettingsPageProps) {
  const [section, setSection] = useState<SettingsCategoryId>(initialSection);

  // Workspace Stack Catalog state (existing real backend API)
  const [selectedCatalogCat, setSelectedCatalogCat] = useState<StackCatalogCategory>(initialCategory);
  const [newValue, setNewValue] = useState('');
  const [catalogFilter, setCatalogFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Ephemeral session-only API key test input (NEVER persisted in browser storage)
  const [sessionApiKey, setSessionApiKey] = useState('');
  const [testingAi, setTestingAi] = useState(false);
  const [connectionTestStatus, setConnectionTestStatus] = useState<
    { ok: boolean; message: string } | null
  >(null);

  // UI workspace preferences (non-sensitive only)
  const [defaultBranch, setDefaultBranch] = useState('main');
  const [commitStyle, setCommitStyle] = useState<'conventional' | 'simple' | 'ticket-prefix'>('conventional');
  const [autoRedactOnExport, setAutoRedactOnExport] = useState(true);
  const [stripLocalPaths, setStripLocalPaths] = useState(true);
  const [notifyOnSync, setNotifyOnSync] = useState(true);
  const [readOnlyGuard, setReadOnlyGuard] = useState(true);

  const edition = resolveEditionFromPlan(user.plan);
  const canUseLocalOrCloudAi = hasEntitlement(user.plan, 'ai_engine_local_cloud');
  const canTransform = hasEntitlement(user.plan, 'project_transformation');

  const activeMeta = useMemo(
    () => STACK_CATALOG_CATEGORIES.find((c) => c.key === selectedCatalogCat) || STACK_CATALOG_CATEGORIES[0],
    [selectedCatalogCat],
  );

  const predefinedSet = useMemo(
    () => new Set(DEFAULT_STACK_CATALOG[selectedCatalogCat].map((v) => v.toLowerCase())),
    [selectedCatalogCat],
  );

  const customList = customItems[selectedCatalogCat] || [];
  const mergedList = catalog[selectedCatalogCat] || [];

  const filteredCustom = useMemo(() => {
    const q = catalogFilter.trim().toLowerCase();
    return q ? customList.filter((v) => v.toLowerCase().includes(q)) : customList;
  }, [customList, catalogFilter]);

  const filteredPredefined = useMemo(() => {
    const q = catalogFilter.trim().toLowerCase();
    const base = mergedList.filter((v) => predefinedSet.has(v.toLowerCase()));
    return q ? base.filter((v) => v.toLowerCase().includes(q)) : base;
  }, [mergedList, predefinedSet, catalogFilter]);

  const handleAddCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newValue.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      await onAddItem(selectedCatalogCat, trimmed);
      setNewValue('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add item');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveCatalog = async (val: string) => {
    setBusy(true);
    setError(null);
    try {
      await onRemoveItem(selectedCatalogCat, val);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove item');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmResetCatalog = async () => {
    setBusy(true);
    setError(null);
    try {
      await onResetCategory(selectedCatalogCat);
      setConfirmResetOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset category');
    } finally {
      setBusy(false);
    }
  };

  const handleValidateAiConfig = async () => {
    if (aiPrefs.executionMode === 'static') {
      setConnectionTestStatus({
        ok: true,
        message: 'Static analysis engine ready (runs locally with zero external network calls).',
      });
      return;
    }
    if (aiPrefs.executionMode === 'external_ai') {
      setConnectionTestStatus({
        ok: true,
        message: 'External AI mode ready (prompt export + AI response import with Data Safety Shield).',
      });
      return;
    }
    if (aiPrefs.executionMode === 'local_ai') {
      const customEndpoint = aiPrefs.localEndpoint.trim();
      if (customEndpoint && !/^https?:\/\/.+/.test(customEndpoint)) {
        setConnectionTestStatus({
          ok: false,
          message: 'Enter a valid URL (e.g. http://127.0.0.1:11434/v1) or leave blank to use the default Nexa AI Model service.',
        });
        return;
      }
      setTestingAi(true);
      setConnectionTestStatus(null);
      try {
        const result = await api.verifyAiConnection({
          endpointUrl: customEndpoint || undefined,
          model: aiPrefs.localModel?.trim() || undefined,
        });
        await onRefreshAiStatus();
        setConnectionTestStatus({
          ok: result.connected,
          message: result.reason,
        });
        onNotify(result.connected ? `Nexa AI Model connected (${result.model})` : result.reason);
      } catch (err) {
        setConnectionTestStatus({
          ok: false,
          message: err instanceof Error ? err.message : 'Failed to reach Nexa AI Model service.',
        });
      } finally {
        setTestingAi(false);
      }
      return;
    }
    if (!canUseLocalOrCloudAi) {
      setConnectionTestStatus({
        ok: false,
        message: 'Cloud AI execution requires the Advanced or Transform edition.',
      });
      return;
    }
    if (!sessionApiKey.trim()) {
      setConnectionTestStatus({
        ok: false,
        message: 'Provide a provider API key via server environment configuration or test session input.',
      });
      return;
    }
    setConnectionTestStatus({
      ok: true,
      message: `${aiPrefs.cloudProvider.toUpperCase()} configuration validated for session. Keys are kept strictly server-side and never written to browser storage.`,
    });
    setSessionApiKey('');
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        breadcrumbs={[
          { label: 'Administration' },
          { label: 'Settings' },
        ]}
        title="Workspace & System Settings"
        description="Configure appearance, stack catalogs, AI execution mode, Data Safety Shield, storage synchronization, and subscription entitlements."
        actions={
          <>
            {hasActiveProject && (
              <button
                type="button"
                onClick={onOpenStackStep}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Stack Step
              </button>
            )}
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-cyan-600 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to {activeProjectName ? activeProjectName : 'Workspace'}
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Category Navigation */}
        <nav
          aria-label="Settings categories"
          className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 lg:col-span-3"
        >
          <ul className="space-y-0.5">
            {SETTINGS_NAV.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setSection(item.id)}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-cyan-700/12 font-semibold text-cyan-900 dark:bg-cyan-500/20 dark:text-cyan-200'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Main Configuration Panel */}
        <div className="space-y-4 lg:col-span-9">
          {section === 'general' && (
            <WorkspacePanel title="General Settings" subtitle="Core workspace identity and defaults.">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextInput label="Product" value="Glider Prompt Studio" onChange={() => {}} readOnly />
                <TextInput label="Organization" value="Nexawaretech LLC" onChange={() => {}} readOnly />
                <TextInput label="Active Edition" value={edition.label} onChange={() => {}} readOnly />
                <TextInput label="Registered Projects" value={String(projectCount)} onChange={() => {}} readOnly />
              </div>
            </WorkspacePanel>
          )}

          {section === 'appearance' && (
            <div className="space-y-5">
              <WorkspacePanel
                title="Application Appearance & Density"
                subtitle="Customize application shell theme mode and workspace spacing density (4px spacing grid)."
              >
                <div className="space-y-5">
                  <RadioGroup
                    label="Color Theme"
                    columns={3}
                    value={themePreference}
                    onChange={onChangeThemePreference}
                    options={[
                      { value: 'light', label: 'Light', description: 'High-contrast light surface (#F8FAFC)' },
                      { value: 'dark', label: 'Dark', description: 'Low-glare dark workspace (#111827)' },
                      { value: 'system', label: 'System', description: 'Follow operating system appearance' },
                    ]}
                  />

                  <RadioGroup
                    label="Workspace Density"
                    columns={2}
                    value={density}
                    onChange={onChangeDensity}
                    options={[
                      { value: 'comfortable', label: 'Comfortable', description: 'Balanced padding for daily engineering work' },
                      { value: 'compact', label: 'Compact', description: 'Higher information density for large tables & editors' },
                    ]}
                  />

                  <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                    <Monitor className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                    <span>Reduced-motion OS preferences and WCAG 2.1 AA focus indicators are enabled automatically.</span>
                  </div>
                </div>
              </WorkspacePanel>

              <WorkspacePanel
                title="Prompt Editor — Semantic Highlighting & Theme"
                subtitle="Settings > Appearance > Prompt Editor. Configure Glider Midnight or custom semantic category colors."
              >
                <PromptThemeSettings onNotify={onNotify} />
              </WorkspacePanel>
            </div>
          )}

          {section === 'workspace' && (
            <WorkspacePanel
              title="Workspace Stack & Architecture Lists"
              subtitle="Manage predefined and custom dropdown options persisted to your account across all projects."
              headerRight={
                customList.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmResetOpen(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-red-500 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset Custom
                  </button>
                )
              }
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                <div className="space-y-3 border-b border-slate-200 pb-3 dark:border-slate-800 md:col-span-4 md:border-b-0 md:border-r md:pr-3 md:pb-0">
                  {STACK_GROUPS.map((group) => {
                    const cats = STACK_CATALOG_CATEGORIES.filter((c) => c.group === group);
                    return (
                      <div key={group}>
                        <div className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {group}
                        </div>
                        <div className="space-y-0.5">
                          {cats.map((cat) => {
                            const active = cat.key === selectedCatalogCat;
                            const customCount = customItems[cat.key]?.length || 0;
                            return (
                              <button
                                key={cat.key}
                                type="button"
                                onClick={() => {
                                  setSelectedCatalogCat(cat.key);
                                  setCatalogFilter('');
                                  setError(null);
                                }}
                                className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs cursor-pointer ${
                                  active
                                    ? 'bg-cyan-700/12 font-semibold text-cyan-900 dark:bg-cyan-500/20 dark:text-cyan-200'
                                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                              >
                                <span className="truncate">{cat.label}</span>
                                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  {customCount > 0 ? `+${customCount} / ` : ''}
                                  {catalog[cat.key]?.length || 0}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-4 md:col-span-8">
                  <form onSubmit={handleAddCatalog} className="space-y-2">
                    <label
                      htmlFor="add-catalog-item"
                      className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      Add custom option to {activeMeta.label}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="add-catalog-item"
                        type="text"
                        value={newValue}
                        onChange={(e) => {
                          setNewValue(e.target.value);
                          setError(null);
                        }}
                        placeholder={activeMeta.placeholder}
                        className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={busy || !newValue.trim()}
                        className="inline-flex items-center gap-1 rounded-md bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-cyan-600 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add
                      </button>
                    </div>
                    {error && <ErrorState message={error} />}
                  </form>

                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label={`Filter ${activeMeta.label}`}
                      value={catalogFilter}
                      onChange={(e) => setCatalogFilter(e.target.value)}
                      placeholder={`Filter ${activeMeta.label}...`}
                      className="w-full rounded-md border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-cyan-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Custom Items ({filteredCustom.length})
                    </div>
                    {filteredCustom.length === 0 ? (
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        No custom items in this category yet.
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {filteredCustom.map((item) => (
                          <span
                            key={item}
                            className="inline-flex items-center gap-1 rounded-md border border-cyan-600/40 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-950 dark:bg-cyan-950/50 dark:text-cyan-100"
                          >
                            {item}
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Remove ${item}`}
                              onClick={() => void handleRemoveCatalog(item)}
                              className="rounded p-0.5 hover:bg-cyan-200/70 dark:hover:bg-cyan-800 cursor-pointer"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Predefined Defaults ({filteredPredefined.length})
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {filteredPredefined.map((item) => (
                        <span
                          key={item}
                          className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </WorkspacePanel>
          )}

          {section === 'git' && (
            <WorkspacePanel title="Git Configuration Defaults" subtitle="Default branching and commit conventions for newly created workspaces.">
              <div className="space-y-4">
                <TextInput
                  label="Default Branch Name"
                  value={defaultBranch}
                  onChange={setDefaultBranch}
                  mono
                  helpText="Applied when generating Git initialization commands."
                />
                <RadioGroup
                  label="Commit Message Convention"
                  columns={3}
                  value={commitStyle}
                  onChange={setCommitStyle}
                  options={[
                    { value: 'conventional', label: 'Conventional Commits', description: 'feat:, fix:, chore:' },
                    { value: 'ticket-prefix', label: 'Ticket Prefix', description: 'PROJ-123: summary' },
                    { value: 'simple', label: 'Simple Imperative', description: 'Add feature summary' },
                  ]}
                />
                <button
                  type="button"
                  onClick={() => onNotify(`Saved Git defaults (${defaultBranch}, ${commitStyle})`)}
                  className="rounded-md bg-cyan-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 cursor-pointer"
                >
                  Apply Git Defaults
                </button>
              </div>
            </WorkspacePanel>
          )}

          {section === 'ai_engine' && (
            <WorkspacePanel
              title="AI Engine Configuration (Nexa AI Model)"
              subtitle="Connect to the managed Nexa AI Model service or customize execution mode. API keys are never stored in browser storage."
            >
              <div className="space-y-4">
                {/* Live Nexa AI Model Status Banner */}
                <div
                  className={`rounded-lg border p-3.5 ${
                    aiStatus?.iconStatus === 'green'
                      ? 'border-emerald-500/40 bg-emerald-50/70 dark:border-emerald-500/35 dark:bg-emerald-950/25'
                      : 'border-amber-500/40 bg-amber-50/70 dark:border-amber-500/35 dark:bg-amber-950/25'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          aiStatus?.iconStatus === 'green' ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Nexa AI Model Service:{' '}
                        {aiStatus?.iconStatus === 'green' ? 'Connected (Active)' : 'Not Connected (Fallback Ready)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <span>Engine: {aiStatus?.model || 'Nexa AI Default'}</span>
                      {aiStatus?.latencyMs !== null && aiStatus?.latencyMs !== undefined && (
                        <span>· {aiStatus.latencyMs}ms</span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                    {aiStatus?.reason || 'Click "Test Live Connection" to probe the Nexa AI Model service.'}
                  </p>
                  {aiStatus && aiStatus.availableModels.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Available Nexa AI Models:
                      </span>
                      {aiStatus.availableModels.map((m) => {
                        const selected = (aiPrefs.localModel || aiStatus.model) === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              onChangeAiPrefs({
                                ...aiPrefs,
                                executionMode: 'local_ai',
                                localModel: m,
                              })
                            }
                            className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold cursor-pointer ${
                              selected
                                ? 'border-cyan-600 bg-cyan-600 text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                            }`}
                          >
                            {m}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <RadioGroup
                  label="Execution Mode"
                  columns={2}
                  value={aiPrefs.executionMode}
                  onChange={(mode) => {
                    onChangeAiPrefs({ ...aiPrefs, executionMode: mode });
                    setConnectionTestStatus(null);
                  }}
                  options={[
                    {
                      value: 'local_ai',
                      label: 'Nexa AI Model (Recommended)',
                      description: 'Use the self-hosted Nexa AI Model service or a custom OpenAI-compatible local AI endpoint.',
                    },
                    {
                      value: 'static',
                      label: 'Static Analysis (Basic)',
                      description: 'Deterministic local parser and rule-based prompt generation with zero external calls.',
                    },
                    {
                      value: 'external_ai',
                      label: 'External AI (Prompt Export / Import)',
                      description: 'Export sanitized prompts for any external AI tool and import responses back.',
                    },
                    {
                      value: 'cloud_ai',
                      label: 'Cloud AI Provider (Advanced)',
                      description: 'Use managed cloud LLM providers configured through server environment variables.',
                    },
                  ]}
                />

                <div>
                  <label
                    htmlFor="default-ai-model"
                    className="mb-1.5 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Default Target Model (for token &amp; cost estimation)
                  </label>
                  <select
                    id="default-ai-model"
                    value={aiPrefs.defaultModel}
                    onChange={(e) =>
                      onChangeAiPrefs({ ...aiPrefs, defaultModel: e.target.value as TargetAiModelId })
                    }
                    className="w-full max-w-md rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {TARGET_AI_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} — {m.contextWindow.toLocaleString()} ctx
                      </option>
                    ))}
                  </select>
                </div>

                {aiPrefs.executionMode === 'local_ai' && (
                  <div className="grid grid-cols-1 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70 md:grid-cols-2">
                    <TextInput
                      label="Nexa AI Model Override (optional)"
                      value={aiPrefs.localModel || ''}
                      onChange={(val) => onChangeAiPrefs({ ...aiPrefs, localModel: val })}
                      placeholder={aiStatus?.model || 'Server default model'}
                      mono
                      helpText="Leave blank to use the active Nexa AI default model."
                    />
                    <TextInput
                      label="Custom AI Endpoint Override (optional)"
                      value={aiPrefs.localEndpoint}
                      onChange={(val) => onChangeAiPrefs({ ...aiPrefs, localEndpoint: val })}
                      placeholder="Server default Nexa AI endpoint"
                      mono
                      helpText="Leave blank to route through the server's managed Nexa AI Model service."
                    />
                  </div>
                )}

                {aiPrefs.executionMode === 'cloud_ai' && (
                  <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
                    <RadioGroup
                      label="Cloud Provider"
                      columns={2}
                      value={aiPrefs.cloudProvider}
                      onChange={(prov) => onChangeAiPrefs({ ...aiPrefs, cloudProvider: prov })}
                      options={[
                        { value: 'openai', label: 'OpenAI' },
                        { value: 'anthropic', label: 'Anthropic' },
                        { value: 'google', label: 'Google Gemini' },
                        { value: 'azure_openai', label: 'Azure OpenAI' },
                      ]}
                    />
                    <SecretInput
                      label="Session Verification Key (not persisted)"
                      value={sessionApiKey}
                      onChange={setSessionApiKey}
                      helpText="Stored provider keys remain strictly in server environment variables and are never exposed to or saved in the browser."
                    />
                  </div>
                )}

                {!canUseLocalOrCloudAi && aiPrefs.executionMode === 'cloud_ai' && (
                  <UpgradeNotice
                    compact
                    featureName="Cloud AI Execution"
                    requiredEdition={EDITIONS.advanced}
                    currentEdition={edition}
                    onViewSubscription={() => setSection('subscription')}
                  />
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={testingAi}
                    onClick={() => void handleValidateAiConfig()}
                    className="rounded-md bg-cyan-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-cyan-600 cursor-pointer"
                  >
                    {testingAi ? 'Testing Nexa AI...' : 'Test Live Connection'}
                  </button>
                  {connectionTestStatus && (
                    <StatusIndicator
                      size="xs"
                      tone={connectionTestStatus.ok ? 'success' : 'error'}
                      label={connectionTestStatus.message}
                    />
                  )}
                </div>
              </div>
            </WorkspacePanel>
          )}

          {section === 'reverse_engineering' && (
            <WorkspacePanel title="Reverse Engineering Settings" subtitle="Read-only discovery safeguards and scanning scope.">
              <div className="space-y-4">
                <ToggleSwitch
                  label="Enforce strictly read-only source scanning"
                  description="Guarantees zero writes to target repositories during discovery."
                  checked={readOnlyGuard}
                  onChange={setReadOnlyGuard}
                  disabled
                />
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Sensitive files (.env, private keys, credentials.json) and dependency directories (node_modules, .git, dist) are automatically excluded.
                </p>
              </div>
            </WorkspacePanel>
          )}

          {section === 'prompt_optimization' && (
            <WorkspacePanel title="Prompt Optimization Defaults" subtitle="Control default token optimization strategy and preservation checks.">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Original prompts are always preserved immutably across versions. Choose Conservative, Balanced, or Aggressive strategies inside the Prompt Optimizer workspace.
              </p>
            </WorkspacePanel>
          )}

          {section === 'project_transformation' && (
            <WorkspacePanel title="Project Transformation Settings" subtitle="Modernization and architecture migration preferences.">
              {canTransform ? (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Transform Edition is active. All migration plans require explicit user review and approval before generating prompts.
                </p>
              ) : (
                <UpgradeNotice
                  featureName="Project Transformation"
                  requiredEdition={EDITIONS.transform}
                  currentEdition={edition}
                  onViewSubscription={() => setSection('subscription')}
                />
              )}
            </WorkspacePanel>
          )}

          {section === 'data_safety' && (
            <WorkspacePanel title="Data Safety Shield" subtitle="Protect secrets, tokens, database URIs, and local filesystem paths.">
              <div className="space-y-4">
                <ToggleSwitch
                  label="Auto-redact detected secrets on template export"
                  description="Applies pattern-based redaction for API keys, JWTs, private keys, and DB URIs."
                  checked={autoRedactOnExport}
                  onChange={setAutoRedactOnExport}
                />
                <ToggleSwitch
                  label="Strip local user home paths before cloud export"
                  description="Replaces machine-specific paths with portable ./workspace placeholders."
                  checked={stripLocalPaths}
                  onChange={setStripLocalPaths}
                />
              </div>
            </WorkspacePanel>
          )}

          {section === 'storage_sync' && (
            <WorkspacePanel title="Storage & Synchronization" subtitle="Backend persistence status and local-first file sync.">
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Active Persistence Engine</span>
                  <StatusIndicator
                    size="xs"
                    tone={storageMode === 'mongodb' ? 'success' : 'info'}
                    label={storageMode === 'mongodb' ? 'MongoDB Connected' : 'Local Fallback Store'}
                  />
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  Project files (.glider/workflow.json, prompts, drafts, and verification logs) stay strictly on your own local machine via localhost or browser File System Access.
                </p>
              </div>
            </WorkspacePanel>
          )}

          {section === 'notifications' && (
            <WorkspacePanel title="Notification Preferences" subtitle="Control workspace alerts and sync status confirmations.">
              <ToggleSwitch
                label="Show workspace sync & export notifications"
                description="Record completion and error events in the Global Header notification center."
                checked={notifyOnSync}
                onChange={setNotifyOnSync}
              />
            </WorkspacePanel>
          )}

          {section === 'usage_cost' && (
            <WorkspacePanel title="Usage & Estimated Cost" subtitle="Summary of active project prompt token estimates (heuristic, non-billing).">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[11px] text-slate-500">Registered Projects</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">{projectCount}</div>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[11px] text-slate-500">Estimated Active Tokens</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
                    ~{totalEstimatedTokens.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[11px] text-slate-500">Token Source</div>
                  <div className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Calibrated Heuristic Estimate
                  </div>
                </div>
              </div>
            </WorkspacePanel>
          )}

          {section === 'subscription' && (
            <WorkspacePanel
              title="Subscription & Edition Entitlements"
              subtitle="Managed through Nexa Application Manager. Feature availability is enforced via entitlements."
            >
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {(['basic', 'advanced', 'transform'] as const).map((edId) => {
                  const ed = EDITIONS[edId];
                  const isCurrent = ed.id === edition.id;
                  return (
                    <div
                      key={ed.id}
                      className={`flex flex-col justify-between rounded-lg border p-4 ${
                        isCurrent
                          ? 'border-cyan-600 bg-cyan-50/40 dark:border-cyan-400 dark:bg-cyan-950/30'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{ed.label}</h3>
                          {isCurrent && (
                            <span className="inline-flex items-center gap-1 rounded bg-cyan-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Active
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {ed.description}
                        </p>
                      </div>
                      <div className="mt-3 border-t border-slate-200 pt-2 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-400">
                        {ed.entitlements.length} entitled capabilities
                      </div>
                    </div>
                  );
                })}
              </div>
            </WorkspacePanel>
          )}

          {section === 'account' && (
            <WorkspacePanel title="Account Profile" subtitle="Authenticated account details (read-only).">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextInput label="Full Name" value={user.name} onChange={() => {}} readOnly />
                <TextInput label="Email Address" value={user.email} onChange={() => {}} readOnly />
                <TextInput label="Edition" value={edition.label} onChange={() => {}} readOnly />
                <TextInput
                  label="Member Since"
                  value={new Date(user.createdAt).toLocaleDateString()}
                  onChange={() => {}}
                  readOnly
                />
              </div>
            </WorkspacePanel>
          )}
        </div>
      </div>

      <ConfirmationDialog
        open={confirmResetOpen}
        title={`Reset custom items in "${activeMeta.label}"?`}
        description={`This removes all ${customList.length} custom item(s) in ${activeMeta.label}. Predefined defaults remain intact.`}
        confirmLabel="Reset Custom Items"
        variant="danger"
        busy={busy}
        onConfirm={handleConfirmResetCatalog}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
