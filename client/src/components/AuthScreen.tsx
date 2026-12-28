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
    'mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-cyan-400';

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] px-3 py-8 text-slate-900 dark:bg-[#111827] dark:text-slate-50 sm:px-4 sm:py-10">
      <div className="fixed right-5 top-5">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-cyan-400 cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Light
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-cyan-700" aria-hidden="true" />
              Dark
            </>
          )}
        </button>
      </div>

      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Brand Header */}
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-5 text-center dark:border-slate-800 dark:bg-slate-950">
          <div className="mx-auto flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700">
            <img src={gliderLogo} alt="Glider Prompt Studio logo" className="h-full w-full object-contain" />
          </div>
          <h1 className="mt-3 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Glider Prompt Studio
          </h1>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Enterprise Engineering &amp; Prompt Workspace
          </p>

          {/* Mode Toggle */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mt-4 grid grid-cols-2 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-cyan-700 text-white dark:bg-cyan-600'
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
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition cursor-pointer ${
                mode === 'register'
                  ? 'bg-cyan-700 text-white dark:bg-cyan-600'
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
            className="flex w-full items-center justify-center gap-2 rounded-md bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-800 disabled:opacity-50 dark:bg-cyan-600 dark:hover:bg-cyan-500 cursor-pointer"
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
