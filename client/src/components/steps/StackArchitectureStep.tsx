import { useState } from 'react';
import { Check, Database, Layers, Plus, Settings, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import {
  DEFAULT_STACK_CATALOG,
  STACK_PRESETS,
  applyPresetToStack,
  type DatabaseConfig,
  type StackArchitectureData,
  type StackCatalog,
  type StackCatalogCategory,
  type StepEvaluation,
} from '@glider/shared';
import { BlockerManager, MissingInfoCallout } from '../StatusBadge';

interface StackArchitectureStepProps {
  data: StackArchitectureData;
  evaluation: StepEvaluation;
  catalog: StackCatalog;
  onChange: (next: StackArchitectureData) => void;
  onOpenSettings: (category?: StackCatalogCategory) => void;
}

function optionsWithCurrent(list: string[], current: string): string[] {
  const val = current.trim();
  if (!val) return list;
  if (list.some((item) => item.toLowerCase() === val.toLowerCase())) return list;
  return [val, ...list];
}

export function StackArchitectureStep({
  data,
  evaluation,
  catalog,
  onChange,
  onOpenSettings,
}: StackArchitectureStepProps) {
  const effectiveCatalog = catalog || DEFAULT_STACK_CATALOG;

  const [newDbEngine, setNewDbEngine] = useState<string>(effectiveCatalog.databaseEngines[0] || 'MongoDB');
  const [newDbRole, setNewDbRole] = useState<DatabaseConfig['role']>('primary');
  const [newDbDriver, setNewDbDriver] = useState<string>('');
  const [newDbNotes, setNewDbNotes] = useState<string>('');

  const update = <K extends keyof StackArchitectureData>(key: K, value: StackArchitectureData[K]) => {
    onChange({ ...data, [key]: value });
  };

  const selectPreset = (presetId: string) => {
    const applied = applyPresetToStack(presetId);
    onChange({
      ...data,
      ...applied,
      mode: 'preset',
      presetId,
    });
  };

  const addDatabase = () => {
    if (!newDbEngine.trim()) return;
    const entry: DatabaseConfig = {
      id: `db-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      engine: newDbEngine.trim(),
      role: newDbRole,
      ormOrDriver: newDbDriver.trim(),
      notes: newDbNotes.trim(),
    };
    onChange({
      ...data,
      noDatabaseRequired: false,
      databases: [...data.databases, entry],
    });
    setNewDbDriver('');
    setNewDbNotes('');
  };

  const removeDatabase = (id: string) => {
    onChange({
      ...data,
      databases: data.databases.filter((d) => d.id !== id),
    });
  };

  const labelClass = 'block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300';
  const selectClass =
    'mt-1.5 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400';

  const renderLabelRow = (
    htmlFor: string,
    label: string,
    category: StackCatalogCategory,
    required = false,
  ) => (
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={htmlFor} className={labelClass}>
        {label} {required && <span className="text-rose-700 dark:text-rose-400">*</span>}
      </label>
      <button
        type="button"
        onClick={() => onOpenSettings(category)}
        className="text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-300 cursor-pointer"
        title={`Add new items to ${label} in Settings`}
      >
        + Add item
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      <MissingInfoCallout missingInfo={evaluation.missingInfo} blockers={evaluation.blockers} />

      {/* Mode toggle: Select Preset vs Manual Configuration */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Configuration Mode</h3>
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Start from a curated stack preset or select individual components from your predefined &amp; custom lists.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenSettings('frontendFrameworks')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-600 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            Manage Lists in Settings
          </button>

          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              aria-pressed={data.mode === 'preset'}
              onClick={() => update('mode', 'preset')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                data.mode === 'preset'
                  ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Select Preset
            </button>
            <button
              type="button"
              aria-pressed={data.mode === 'manual'}
              onClick={() => onChange({ ...data, mode: 'manual', presetId: '' })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                data.mode === 'manual'
                  ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Manual Configure
            </button>
          </div>
        </div>
      </div>

      {/* Preset Picker */}
      {data.mode === 'preset' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {STACK_PRESETS.map((preset) => {
            const active = data.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectPreset(preset.id)}
                className={`flex flex-col rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 shadow-xs dark:border-indigo-400 dark:bg-indigo-500/15'
                    : 'border-slate-300 bg-white hover:border-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-600 dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{preset.name}</span>
                  {active && (
                    <span className="rounded-full bg-indigo-700 p-0.5 text-white dark:bg-indigo-500">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">{preset.tagline}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {preset.architecturePattern}
                  </span>
                  {preset.databases.map((db, idx) => (
                    <span
                      key={idx}
                      className="rounded border border-cyan-400 bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-900 dark:border-cyan-500/40 dark:bg-cyan-500/20 dark:text-cyan-200"
                    >
                      {db.engine}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Detailed Selectable Stack & Architecture Dropdowns */}
      <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/50 dark:shadow-none">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Stack &amp; Architecture Selection
            </h3>
          </div>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Need a new framework, pattern, or tool? Click <strong>+ Add item</strong> to add it in Settings.
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            {renderLabelRow('stack-frontend', 'Frontend Framework', 'frontendFrameworks')}
            <select
              id="stack-frontend"
              value={data.frontend}
              onChange={(e) => update('frontend', e.target.value)}
              className={selectClass}
            >
              <option value="">-- Select frontend framework --</option>
              {optionsWithCurrent(effectiveCatalog.frontendFrameworks, data.frontend).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              {renderLabelRow('stack-fe-lang', 'Frontend Lang', 'frontendLanguages')}
              <select
                id="stack-fe-lang"
                value={data.frontendLanguage}
                onChange={(e) => update('frontendLanguage', e.target.value)}
                className={selectClass}
              >
                <option value="">-- Select --</option>
                {optionsWithCurrent(effectiveCatalog.frontendLanguages, data.frontendLanguage).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              {renderLabelRow('stack-styling', 'Styling / UI', 'stylingOptions')}
              <select
                id="stack-styling"
                value={data.styling}
                onChange={(e) => update('styling', e.target.value)}
                className={selectClass}
              >
                <option value="">-- Select --</option>
                {optionsWithCurrent(effectiveCatalog.stylingOptions, data.styling).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            {renderLabelRow('stack-backend', 'Backend Runtime / Framework', 'backendFrameworks')}
            <select
              id="stack-backend"
              value={data.backend}
              onChange={(e) => update('backend', e.target.value)}
              className={selectClass}
            >
              <option value="">-- Select backend framework --</option>
              {optionsWithCurrent(effectiveCatalog.backendFrameworks, data.backend).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              {renderLabelRow('stack-be-lang', 'Backend Lang', 'backendLanguages')}
              <select
                id="stack-be-lang"
                value={data.backendLanguage}
                onChange={(e) => update('backendLanguage', e.target.value)}
                className={selectClass}
              >
                <option value="">-- Select --</option>
                {optionsWithCurrent(effectiveCatalog.backendLanguages, data.backendLanguage).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              {renderLabelRow('stack-api', 'API Style', 'apiStyles')}
              <select
                id="stack-api"
                value={data.apiStyle}
                onChange={(e) => update('apiStyle', e.target.value)}
                className={selectClass}
              >
                <option value="">-- Select --</option>
                {optionsWithCurrent(effectiveCatalog.apiStyles, data.apiStyle).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            {renderLabelRow('stack-arch', 'Architecture Pattern', 'architecturePatterns', true)}
            <select
              id="stack-arch"
              value={data.architecturePattern}
              onChange={(e) => update('architecturePattern', e.target.value)}
              className={selectClass}
            >
              <option value="">-- Select architecture pattern --</option>
              {optionsWithCurrent(effectiveCatalog.architecturePatterns, data.architecturePattern).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            {renderLabelRow('stack-state', 'State Management', 'stateManagementOptions')}
            <select
              id="stack-state"
              value={data.stateManagement}
              onChange={(e) => update('stateManagement', e.target.value)}
              className={selectClass}
            >
              <option value="">-- Select state management --</option>
              {optionsWithCurrent(effectiveCatalog.stateManagementOptions, data.stateManagement).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            {renderLabelRow('stack-auth', 'Authentication', 'authenticationOptions')}
            <select
              id="stack-auth"
              value={data.authentication}
              onChange={(e) => update('authentication', e.target.value)}
              className={selectClass}
            >
              <option value="">-- Select authentication --</option>
              {optionsWithCurrent(effectiveCatalog.authenticationOptions, data.authentication).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              {renderLabelRow('stack-testing', 'Testing Strategy', 'testingStrategies')}
              <select
                id="stack-testing"
                value={data.testingStrategy}
                onChange={(e) => update('testingStrategy', e.target.value)}
                className={selectClass}
              >
                <option value="">-- Select --</option>
                {optionsWithCurrent(effectiveCatalog.testingStrategies, data.testingStrategy).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              {renderLabelRow('stack-deploy', 'Deployment Target', 'deploymentTargets')}
              <select
                id="stack-deploy"
                value={data.deploymentTarget}
                onChange={(e) => update('deploymentTarget', e.target.value)}
                className={selectClass}
              >
                <option value="">-- Select --</option>
                {optionsWithCurrent(effectiveCatalog.deploymentTargets, data.deploymentTarget).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="stack-notes" className={labelClass}>
              Architecture Decisions &amp; Guidelines
            </label>
            <textarea
              id="stack-notes"
              rows={2}
              value={data.architectureNotes}
              onChange={(e) => update('architectureNotes', e.target.value)}
              placeholder="Key boundaries, performance budgets, shared schemas, or coding standards..."
              className="mt-1.5 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
            />
          </div>
        </div>
      </div>

      {/* Databases Section */}
      <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/50 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-cyan-800 dark:text-cyan-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Databases &amp; Data Stores</h3>
            <button
              type="button"
              onClick={() => onOpenSettings('databaseEngines')}
              className="ml-1 text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-300 cursor-pointer"
            >
              + Add DB / ORM in Settings
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={data.noDatabaseRequired}
              onChange={(e) => update('noDatabaseRequired', e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-400 text-indigo-700 dark:border-slate-600 dark:bg-slate-950"
            />
            No database required (stateless project)
          </label>
        </div>

        {!data.noDatabaseRequired && (
          <>
            {data.databases.length > 0 && (
              <div className="mt-3.5 space-y-2">
                {data.databases.map((db) => (
                  <div
                    key={db.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-bold text-slate-900 dark:text-white">{db.engine}</span>
                      <span className="rounded border border-cyan-400 bg-cyan-50 px-2 py-0.5 text-[11px] font-bold uppercase text-cyan-900 dark:border-cyan-500/40 dark:bg-cyan-500/20 dark:text-cyan-200">
                        {db.role}
                      </span>
                      {db.ormOrDriver && (
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          via {db.ormOrDriver}
                        </span>
                      )}
                      {db.notes && (
                        <span className="text-xs text-slate-600 dark:text-slate-300">— {db.notes}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeDatabase(db.id)}
                      aria-label={`Remove ${db.engine}`}
                      className="rounded p-1 text-slate-600 hover:bg-rose-100 hover:text-rose-800 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-200 cursor-pointer"
                      title="Remove database"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-3">
                <select
                  aria-label="Database engine"
                  value={newDbEngine}
                  onChange={(e) => setNewDbEngine(e.target.value)}
                  className="w-full rounded-lg border border-slate-400 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-cyan-700 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-cyan-400"
                >
                  {effectiveCatalog.databaseEngines.map((eng) => (
                    <option key={eng} value={eng}>
                      {eng}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <select
                  aria-label="Database role"
                  value={newDbRole}
                  onChange={(e) => setNewDbRole(e.target.value as DatabaseConfig['role'])}
                  className="w-full rounded-lg border border-slate-400 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-cyan-700 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-cyan-400"
                >
                  <option value="primary">Primary</option>
                  <option value="cache">Cache</option>
                  <option value="search">Search</option>
                  <option value="vector">Vector</option>
                  <option value="queue">Queue</option>
                  <option value="analytics">Analytics</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <select
                  aria-label="ORM or database driver"
                  value={newDbDriver}
                  onChange={(e) => setNewDbDriver(e.target.value)}
                  className="w-full rounded-lg border border-slate-400 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-cyan-700 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-cyan-400"
                >
                  <option value="">-- Select ORM / Driver --</option>
                  {effectiveCatalog.ormOrDrivers.map((drv) => (
                    <option key={drv} value={drv}>
                      {drv}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  aria-label="Database notes"
                  value={newDbNotes}
                  onChange={(e) => setNewDbNotes(e.target.value)}
                  placeholder="Purpose notes..."
                  className="w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-cyan-700 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-cyan-400"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={addDatabase}
                  className="flex w-full items-center justify-center gap-1 rounded-lg bg-cyan-800 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-900 dark:bg-cyan-600 dark:hover:bg-cyan-500 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add DB
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <BlockerManager blockers={data.blockers} onChange={(blockers) => update('blockers', blockers)} />
    </div>
  );
}
