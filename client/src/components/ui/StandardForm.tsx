import { useId, useMemo, useState, type ReactNode } from 'react';
import { Eye, EyeOff, FolderOpen, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react';
import { CodeEditor } from './CodeEditor';

const BASE_INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-cyan-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 read-only:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-cyan-400 dark:disabled:bg-slate-900 dark:disabled:text-slate-500';

const ERROR_INPUT_CLASS =
  'border-red-500 focus:border-red-600 dark:border-red-400 dark:focus:border-red-400';

export interface FormFieldProps {
  id?: string;
  label: string;
  required?: boolean;
  helpText?: string;
  error?: string;
  children: (controlId: string, describedBy?: string) => ReactNode;
}

export function FormField({
  id,
  label,
  required = false,
  helpText,
  error,
  children,
}: FormFieldProps) {
  const autoId = useId();
  const controlId = id || autoId;
  const helpId = helpText ? `${controlId}-help` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={controlId}
        className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
      >
        {label}
        {required && (
          <span className="ml-0.5 text-red-600 dark:text-red-400" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children(controlId, describedBy)}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {helpText && (
        <p id={helpId} className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          {helpText}
        </p>
      )}
    </div>
  );
}

export function TextInput({
  label,
  value,
  onChange,
  placeholder,
  required,
  disabled,
  readOnly,
  error,
  helpText,
  type = 'text',
  mono = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  error?: string;
  helpText?: string;
  type?: 'text' | 'email' | 'url';
  mono?: boolean;
}) {
  return (
    <FormField label={label} required={required} helpText={helpText} error={error}>
      {(id, describedBy) => (
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`${BASE_INPUT_CLASS} ${mono ? 'font-mono' : ''} ${error ? ERROR_INPUT_CLASS : ''}`}
        />
      )}
    </FormField>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  required,
  disabled,
  readOnly,
  error,
  helpText,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  error?: string;
  helpText?: string;
}) {
  return (
    <FormField label={label} required={required} helpText={helpText} error={error}>
      {(id, describedBy) => (
        <textarea
          id={id}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`${BASE_INPUT_CLASS} resize-y ${error ? ERROR_INPUT_CLASS : ''}`}
        />
      )}
    </FormField>
  );
}

export function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  required,
  disabled,
  error,
  helpText,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  helpText?: string;
}) {
  return (
    <FormField label={label} required={required} helpText={helpText} error={error}>
      {(id, describedBy) => (
        <input
          id={id}
          type="number"
          value={Number.isNaN(value) ? '' : value}
          min={min}
          max={max}
          step={step}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          onChange={(e) => onChange(Number(e.target.value))}
          className={`${BASE_INPUT_CLASS} font-mono ${error ? ERROR_INPUT_CLASS : ''}`}
        />
      )}
    </FormField>
  );
}

export function SecretInput({
  label,
  value,
  onChange,
  placeholder = 'Enter secret (never stored in browser storage)',
  required,
  disabled,
  error,
  helpText,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  helpText?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  return (
    <FormField label={label} required={required} helpText={helpText} error={error}>
      {(id, describedBy) => (
        <div className="relative">
          <input
            id={id}
            type={revealed ? 'text' : 'password'}
            autoComplete="off"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={`${BASE_INPUT_CLASS} pr-9 font-mono ${error ? ERROR_INPUT_CLASS : ''}`}
          />
          <button
            type="button"
            onClick={() => setRevealed((r) => !r)}
            aria-label={revealed ? 'Hide secret value' : 'Reveal secret value'}
            className="absolute right-2 top-1.5 rounded p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            {revealed ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        </div>
      )}
    </FormField>
  );
}

export function SearchableSelect({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select an option...',
  required,
  disabled,
  error,
  helpText,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  helpText?: string;
}) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q));
  }, [options, query]);

  return (
    <FormField label={label} required={required} helpText={helpText} error={error}>
      {(id, describedBy) => (
        <div className="space-y-1.5">
          {options.length > 8 && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2 h-3 w-3 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                disabled={disabled}
                aria-label={`Filter ${label} options`}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Filter ${label.toLowerCase()}...`}
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-1 pl-7 pr-2.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
          )}
          <select
            id={id}
            value={value}
            disabled={disabled}
            required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            onChange={(e) => onChange(e.target.value)}
            className={`${BASE_INPUT_CLASS} ${error ? ERROR_INPUT_CLASS : ''}`}
          >
            <option value="">{placeholder}</option>
            {filtered.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </FormField>
  );
}

export function MultiSelect({
  label,
  values,
  options,
  onChange,
  disabled,
  helpText,
}: {
  label: string;
  values: string[];
  options: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  helpText?: string;
}) {
  const toggle = (item: string) => {
    if (disabled) return;
    if (values.includes(item)) {
      onChange(values.filter((v) => v !== item));
    } else {
      onChange([...values, item]);
    }
  };

  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-semibold text-slate-800 dark:text-slate-200">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = values.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => toggle(opt)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                active
                  ? 'border-cyan-600 bg-cyan-50 text-cyan-950 dark:border-cyan-400 dark:bg-cyan-950/60 dark:text-cyan-200'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {helpText && <p className="text-[11px] text-slate-600 dark:text-slate-400">{helpText}</p>}
    </fieldset>
  );
}

export function RadioGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  columns = 2,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; description?: string }[];
  onChange: (val: T) => void;
  disabled?: boolean;
  columns?: 1 | 2 | 3;
}) {
  const groupName = useId();
  const gridCols =
    columns === 1 ? 'grid-cols-1' : columns === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2';
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-semibold text-slate-800 dark:text-slate-200">{label}</legend>
      <div className={`grid gap-2 ${gridCols}`}>
        {options.map((opt) => {
          const checked = opt.value === value;
          return (
            <label
              key={opt.value}
              className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs transition cursor-pointer ${
                checked
                  ? 'border-cyan-600 bg-cyan-50/70 dark:border-cyan-400 dark:bg-cyan-950/40'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <input
                type="radio"
                name={groupName}
                value={opt.value}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(opt.value)}
                className="mt-0.5 accent-cyan-700"
              />
              <span>
                <span className="block font-semibold text-slate-900 dark:text-slate-100">
                  {opt.label}
                </span>
                {opt.description && (
                  <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-400">
                    {opt.description}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Checkbox({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-start gap-2.5 text-xs cursor-pointer">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded accent-cyan-700"
      />
      <span>
        <span className="block font-semibold text-slate-900 dark:text-slate-100">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-400">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}

export function ToggleSwitch({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <label htmlFor={id} className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          {label}
        </label>
        {description && (
          <p className="text-[11px] text-slate-600 dark:text-slate-400">{description}</p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition cursor-pointer disabled:opacity-50 ${
          checked
            ? 'border-cyan-700 bg-cyan-600 dark:border-cyan-500 dark:bg-cyan-500'
            : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-800'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}

export function DatePicker({
  label,
  value,
  onChange,
  required,
  disabled,
  helpText,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  disabled?: boolean;
  helpText?: string;
}) {
  return (
    <FormField label={label} required={required} helpText={helpText}>
      {(id, describedBy) => (
        <input
          id={id}
          type="date"
          value={value}
          required={required}
          disabled={disabled}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className={BASE_INPUT_CLASS}
        />
      )}
    </FormField>
  );
}

export function FolderPathSelector({
  label,
  value,
  onChange,
  onBrowse,
  placeholder = 'C:\\WorkSpace\\project-name',
  browseLabel = 'Browse',
  helpText,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  onBrowse?: () => void;
  placeholder?: string;
  browseLabel?: string;
  helpText?: string;
  disabled?: boolean;
}) {
  return (
    <FormField label={label} helpText={helpText}>
      {(id, describedBy) => (
        <div className="flex gap-2">
          <input
            id={id}
            type="text"
            value={value}
            disabled={disabled}
            aria-describedby={describedBy}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={`${BASE_INPUT_CLASS} flex-1 font-mono`}
          />
          {onBrowse && (
            <button
              type="button"
              disabled={disabled}
              onClick={onBrowse}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-cyan-600 hover:text-cyan-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-cyan-400 cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              {browseLabel}
            </button>
          )}
        </div>
      )}
    </FormField>
  );
}

export function TechnologySelector({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose or type technology...',
  helpText,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  placeholder?: string;
  helpText?: string;
}) {
  const listId = useId();
  return (
    <FormField label={label} helpText={helpText}>
      {(id, describedBy) => (
        <>
          <input
            id={id}
            list={listId}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-describedby={describedBy}
            className={BASE_INPUT_CLASS}
          />
          <datalist id={listId}>
            {options.map((opt) => (
              <option key={opt} value={opt} />
            ))}
          </datalist>
        </>
      )}
    </FormField>
  );
}

export function JsonEditor({
  label,
  value,
  onChange,
  rows = 8,
  readOnly = false,
  helpText,
}: {
  label: string;
  value: string;
  onChange?: (val: string) => void;
  rows?: number;
  readOnly?: boolean;
  helpText?: string;
}) {
  const jsonError = useMemo(() => {
    if (!value.trim()) return undefined;
    try {
      JSON.parse(value);
      return undefined;
    } catch (err) {
      return err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax';
    }
  }, [value]);

  return (
    <CodeEditor
      label={label}
      value={value}
      onChange={onChange}
      language="json"
      rows={rows}
      readOnly={readOnly}
      error={jsonError}
      helpText={helpText}
    />
  );
}

export function MarkdownEditor({
  label,
  value,
  onChange,
  rows = 10,
  placeholder,
  readOnly = false,
  helpText,
}: {
  label: string;
  value: string;
  onChange?: (val: string) => void;
  rows?: number;
  placeholder?: string;
  readOnly?: boolean;
  helpText?: string;
}) {
  return (
    <CodeEditor
      label={label}
      value={value}
      onChange={onChange}
      language="markdown"
      rows={rows}
      placeholder={placeholder}
      readOnly={readOnly}
      helpText={helpText}
    />
  );
}

export interface KeyValuePair {
  key: string;
  value: string;
}

export function KeyValueEditor({
  label,
  items,
  onChange,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value',
  helpText,
}: {
  label: string;
  items: KeyValuePair[];
  onChange: (next: KeyValuePair[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  helpText?: string;
}) {
  const addRow = () => onChange([...items, { key: '', value: '' }]);
  const removeRow = (idx: number) => onChange(items.filter((_, i) => i !== idx));
  const updateRow = (idx: number, field: 'key' | 'value', val: string) => {
    onChange(items.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{label}</span>
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add Field
        </button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No fields configured yet.
        </p>
      ) : (
        <div className="space-y-1.5">
          {items.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                aria-label={`${label} key ${idx + 1}`}
                value={row.key}
                onChange={(e) => updateRow(idx, 'key', e.target.value)}
                placeholder={keyPlaceholder}
                className={`${BASE_INPUT_CLASS} flex-1 font-mono`}
              />
              <input
                type="text"
                aria-label={`${label} value ${idx + 1}`}
                value={row.value}
                onChange={(e) => updateRow(idx, 'value', e.target.value)}
                placeholder={valuePlaceholder}
                className={`${BASE_INPUT_CLASS} flex-1`}
              />
              <button
                type="button"
                onClick={() => removeRow(idx)}
                aria-label={`Remove field ${idx + 1}`}
                className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-300 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
      {helpText && <p className="text-[11px] text-slate-600 dark:text-slate-400">{helpText}</p>}
    </div>
  );
}

export function FormFooter({
  dirty = false,
  saving = false,
  saveLabel = 'Save Changes',
  onSave,
  onCancel,
  onReset,
}: {
  dirty?: boolean;
  saving?: boolean;
  saveLabel?: string;
  onSave?: () => void;
  onCancel?: () => void;
  onReset?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
      <div className="text-xs">
        {dirty ? (
          <span className="font-semibold text-amber-700 dark:text-amber-300">Unsaved changes</span>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">All changes saved</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {onReset && (
          <button
            type="button"
            disabled={saving || !dirty}
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        )}
        {onCancel && (
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </button>
        )}
        {onSave && (
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-cyan-600 dark:hover:bg-cyan-500 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving...' : saveLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/** Convenience wrapper grouping StandardForm exports */
export const StandardForm = {
  Field: FormField,
  TextInput,
  TextArea,
  NumberInput,
  SecretInput,
  SearchableSelect,
  MultiSelect,
  RadioGroup,
  Checkbox,
  ToggleSwitch,
  DatePicker,
  FolderPathSelector,
  TechnologySelector,
  JsonEditor,
  MarkdownEditor,
  KeyValueEditor,
  Footer: FormFooter,
};
