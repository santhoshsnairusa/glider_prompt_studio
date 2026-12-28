import { useId, useState } from 'react';
import { Check, Copy, WrapText } from 'lucide-react';

export interface CodeEditorProps {
  id?: string;
  label?: string;
  value: string;
  onChange?: (next: string) => void;
  language?: 'markdown' | 'json' | 'text' | 'bash' | 'code';
  placeholder?: string;
  readOnly?: boolean;
  disabled?: boolean;
  rows?: number;
  minHeightClass?: string;
  showLineNumbers?: boolean;
  error?: string;
  helpText?: string;
  ariaLabel?: string;
}

export function CodeEditor({
  id,
  label,
  value,
  onChange,
  language = 'text',
  placeholder,
  readOnly = false,
  disabled = false,
  rows = 12,
  minHeightClass = 'min-h-[220px]',
  showLineNumbers = true,
  error,
  helpText,
  ariaLabel,
}: CodeEditorProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  const [wrap, setWrap] = useState(true);
  const [copied, setCopied] = useState(false);

  const lineCount = Math.max(1, value.split(/\r?\n/).length);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {label ? (
          <label
            htmlFor={fieldId}
            className="text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            {label}
          </label>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono uppercase text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {language}
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
          <button
            type="button"
            onClick={() => setWrap((w) => !w)}
            aria-pressed={wrap}
            title={wrap ? 'Disable word wrap' : 'Enable word wrap'}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium cursor-pointer ${
              wrap
                ? 'border-cyan-600/40 bg-cyan-50 text-cyan-900 dark:border-cyan-400/40 dark:bg-cyan-950/50 dark:text-cyan-200'
                : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <WrapText className="h-3 w-3" aria-hidden="true" />
            Wrap
          </button>
          <button
            type="button"
            disabled={!value}
            onClick={() => void handleCopy()}
            title="Copy content"
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-medium text-slate-700 hover:border-cyan-600 hover:text-cyan-800 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-cyan-400 cursor-pointer"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div
        className={`flex overflow-hidden rounded-lg border bg-white dark:bg-slate-950 ${
          error
            ? 'border-red-500 dark:border-red-400'
            : 'border-slate-300 focus-within:border-cyan-600 dark:border-slate-700 dark:focus-within:border-cyan-400'
        }`}
      >
        {showLineNumbers && (
          <div
            aria-hidden="true"
            className="hidden select-none border-r border-slate-200 bg-slate-50 px-2.5 py-2.5 text-right font-mono text-[11px] leading-5 text-slate-400 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-500 sm:block"
          >
            {Array.from({ length: Math.min(lineCount, 400) }).map((_, idx) => (
              <div key={idx}>{idx + 1}</div>
            ))}
          </div>
        )}
        <textarea
          id={fieldId}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
          readOnly={readOnly}
          disabled={disabled}
          rows={rows}
          spellCheck={language === 'markdown' || language === 'text'}
          aria-label={ariaLabel || label || `${language} editor`}
          aria-invalid={Boolean(error)}
          className={`w-full flex-1 resize-y bg-transparent px-3 py-2.5 font-mono text-xs leading-5 text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100 dark:placeholder:text-slate-500 ${minHeightClass} ${
            wrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
          }`}
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {!error && helpText && (
        <p className="text-xs text-slate-600 dark:text-slate-400">{helpText}</p>
      )}
    </div>
  );
}
