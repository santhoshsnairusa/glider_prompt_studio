import { useState } from 'react';
import { Lock, LogIn, Moon, ShieldCheck, Sun, UserPlus } from 'lucide-react';
import type { AuthUser } from '@glider/shared';
import { api } from '../api';
import type { ThemeMode } from '../theme';
import gliderLogo from '../assets/glider_logo_ai.png';

interface AuthScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthScreen({ theme, onToggleTheme, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'register') {
        const res = await api.register({ name: name.trim(), email: email.trim(), password });
        onAuthenticated(res.user);
      } else {
        const res = await api.login({ email: email.trim(), password });
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400';

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-3 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-50 sm:px-4 sm:py-10">
      <div className="fixed right-5 top-5">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to White mode' : 'Switch to Dark mode'}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-xs hover:border-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400 cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              White
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
              Dark
            </>
          )}
        </button>
      </div>

      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Brand Header */}
        <div className="border-b border-slate-200 bg-gradient-to-br from-indigo-50 via-white to-slate-50 px-6 py-6 text-center dark:border-slate-800 dark:from-indigo-950/50 dark:via-slate-900 dark:to-slate-950">
          <div className="mx-auto flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-700">
            <img src={gliderLogo} alt="Glider App Studio logo" className="h-full w-full object-contain" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Glider App Studio
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            From idea to application
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
            <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
              Prompt Builder
            </span>
            <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
              Blueprints
            </span>
            <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-900 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200">
              Workflows
            </span>
          </div>

          {/* Mode Toggle */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mt-4 grid grid-cols-2 rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                mode === 'register'
                  ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Account
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-6">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
              >
                Full Name <span className="text-rose-700 dark:text-rose-400">*</span>
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Developer"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
            >
              Work or Personal Email <span className="text-rose-700 dark:text-rose-400">*</span>
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoFocus={mode === 'login'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
            >
              Password <span className="text-rose-700 dark:text-rose-400">*</span>
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
              className={inputClass}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {busy
              ? mode === 'register'
                ? 'Creating Private Workspace...'
                : 'Signing In...'
              : mode === 'register'
                ? 'Create Private Account'
                : 'Sign In to My Projects'}
          </button>

          <div className="flex items-start gap-2 rounded-xl border border-emerald-400 bg-emerald-50 p-3 text-[11px] leading-relaxed text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>
              <strong>Strict Project Isolation:</strong> Your projects, prompts, drafts, and custom settings are
              securely isolated to your workspace and visible only to your account. Upgrade to <strong>Team</strong> or{' '}
              <strong>Enterprise</strong> anytime to share projects with teammates.
            </span>
          </div>
        </form>
      </div>

      <footer className="mt-6 text-center text-xs text-slate-600 dark:text-slate-300">
        <strong className="font-semibold text-slate-800 dark:text-slate-200">Glider App Studio</strong> — From idea to application &bull; A product of{' '}
        <strong className="font-semibold text-slate-800 dark:text-slate-200">Nexawaretech LLC</strong> &bull; &copy;{' '}
        {new Date().getFullYear()} Nexawaretech LLC. All rights reserved.
      </footer>
    </div>
  );
}
