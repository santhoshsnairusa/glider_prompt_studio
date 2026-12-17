import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_STACK_CATALOG,
  STACK_CATALOG_CATEGORIES,
  type StackCatalog,
  type StackCatalogCategory,
} from '@glider/shared';

interface SettingsPageProps {
  catalog: StackCatalog;
  customItems: StackCatalog;
  initialCategory?: StackCatalogCategory;
  hasActiveProject: boolean;
  activeProjectName?: string;
  onAddItem: (category: StackCatalogCategory, value: string) => Promise<void>;
  onRemoveItem: (category: StackCatalogCategory, value: string) => Promise<void>;
  onResetCategory: (category: StackCatalogCategory) => Promise<void>;
  onBackToWorkspace: () => void;
  onOpenStackStep: () => void;
}

const GROUPS = ['Frontend', 'Backend & API', 'Architecture & Data', 'Quality & Ops'] as const;

export function SettingsPage({
  catalog,
  customItems,
  initialCategory = 'frontendFrameworks',
  hasActiveProject,
  activeProjectName,
  onAddItem,
  onRemoveItem,
  onResetCategory,
  onBackToWorkspace,
  onOpenStackStep,
}: SettingsPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<StackCatalogCategory>(initialCategory);
  const [newValue, setNewValue] = useState('');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeMeta = useMemo(
    () => STACK_CATALOG_CATEGORIES.find((c) => c.key === selectedCategory) || STACK_CATALOG_CATEGORIES[0],
    [selectedCategory],
  );

  const predefinedSet = useMemo(
    () => new Set(DEFAULT_STACK_CATALOG[selectedCategory].map((v) => v.toLowerCase())),
    [selectedCategory],
  );

  const customList = customItems[selectedCategory] || [];
  const mergedList = catalog[selectedCategory] || [];

  const filteredCustom = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return customList;
    return customList.filter((v) => v.toLowerCase().includes(q));
  }, [customList, filter]);

  const filteredPredefined = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const base = mergedList.filter((v) => predefinedSet.has(v.toLowerCase()));
    if (!q) return base;
    return base.filter((v) => v.toLowerCase().includes(q));
  }, [mergedList, predefinedSet, filter]);

  const totalCustomCount = useMemo(
    () => STACK_CATALOG_CATEGORIES.reduce((acc, c) => acc + (customItems[c.key]?.length || 0), 0),
    [customItems],
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newValue.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      await onAddItem(selectedCategory, trimmed);
      setNewValue('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add item');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (val: string) => {
    setBusy(true);
    setError(null);
    try {
      await onRemoveItem(selectedCategory, val);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove item');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (customList.length === 0) return;
    if (!window.confirm(`Remove all ${customList.length} custom item(s) from "${activeMeta.label}"?`)) return;
    setBusy(true);
    setError(null);
    try {
      await onResetCategory(selectedCategory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset category');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Header Banner */}
      <div className="rounded-2xl border border-indigo-300 bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-4 shadow-xs dark:border-indigo-500/35 dark:from-indigo-950/60 dark:via-slate-900 dark:to-slate-950 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400 bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              Workspace Settings
            </div>
            <h1 className="mt-3 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              Technical Stack &amp; Architecture Lists
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              Manage the predefined dropdown options used in <strong>Step 2 (Stack and architecture)</strong>. Add new
              frameworks, architecture patterns, databases, ORMs, auth providers, or deployment targets — saved to your account
              and available immediately across all projects.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveProject && (
              <button
                type="button"
                onClick={onOpenStackStep}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Open Step 2: Stack &amp; Architecture
              </button>
            )}
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-400 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:border-indigo-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-400 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to {activeProjectName ? `"${activeProjectName}"` : 'Workspace'}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">
          <span className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            {STACK_CATALOG_CATEGORIES.length} Option Lists
          </span>
          <span className="rounded-lg border border-indigo-400 bg-indigo-100 px-3 py-1 text-indigo-900 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200">
            {totalCustomCount} Custom Item{totalCustomCount === 1 ? '' : 's'} Added
          </span>
        </div>
      </div>

      {/* Main Two-Column Settings Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Category Selector Sidebar */}
        <nav
          aria-label="Stack and architecture list categories"
          className="space-y-4 rounded-2xl border border-slate-300 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none lg:col-span-4"
        >
          {GROUPS.map((group) => {
            const cats = STACK_CATALOG_CATEGORIES.filter((c) => c.group === group);
            return (
              <div key={group}>
                <div className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {group}
                </div>
                <div className="space-y-1">
                  {cats.map((cat) => {
                    const active = cat.key === selectedCategory;
                    const total = catalog[cat.key]?.length || 0;
                    const custom = customItems[cat.key]?.length || 0;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => {
                          setSelectedCategory(cat.key);
                          setFilter('');
                          setError(null);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-white'
                            : 'border-transparent text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <span className="truncate">{cat.label}</span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          {custom > 0 && (
                            <span className="rounded-full bg-indigo-700 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-indigo-500">
                              +{custom}
                            </span>
                          )}
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-800 dark:bg-slate-800 dark:text-slate-300">
                            {total}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Active Category Editor */}
        <div className="space-y-5 rounded-2xl border border-slate-300 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                {activeMeta.group}
              </span>
              <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">{activeMeta.label}</h2>
              <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                {mergedList.length} total options ({DEFAULT_STACK_CATALOG[selectedCategory].length} predefined +{' '}
                {customList.length} custom)
              </p>
            </div>

            {customList.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-rose-600 hover:text-rose-800 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-rose-400 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Custom Items
              </button>
            )}
          </div>

          {/* Add New Item Form */}
          <form onSubmit={handleAdd} className="space-y-2">
            <label
              htmlFor="new-catalog-item"
              className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
            >
              Add New Item to {activeMeta.label}
            </label>
            <div className="flex gap-2">
              <input
                id="new-catalog-item"
                type="text"
                value={newValue}
                onChange={(e) => {
                  setNewValue(e.target.value);
                  setError(null);
                }}
                placeholder={activeMeta.placeholder}
                className="flex-1 rounded-xl border border-slate-400 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
              />
              <button
                type="submit"
                disabled={busy || !newValue.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add to List
              </button>
            </div>
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-400 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {error}
              </div>
            )}
          </form>

          {/* Search existing items */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label={`Filter ${activeMeta.label}`}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Search within ${activeMeta.label}...`}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
            />
          </div>

          {/* Custom Items Section */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Custom Items Added ({filteredCustom.length})
            </div>

            {filteredCustom.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-slate-300 p-3.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
                {customList.length === 0
                  ? `No custom items added to ${activeMeta.label} yet. Use the input above to add your own.`
                  : 'No custom items match your filter.'}
              </p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {filteredCustom.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500 bg-indigo-100 px-3 py-1.5 text-xs font-semibold text-indigo-950 dark:border-indigo-400/60 dark:bg-indigo-500/20 dark:text-indigo-100"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemove(item)}
                      aria-label={`Remove custom item ${item}`}
                      title="Remove custom item"
                      className="rounded p-0.5 text-indigo-800 hover:bg-indigo-200 hover:text-rose-800 dark:text-indigo-200 dark:hover:bg-rose-500/25 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Predefined Built-In Items */}
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Predefined Defaults ({filteredPredefined.length})
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {filteredPredefined.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
