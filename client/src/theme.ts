import { useCallback, useEffect, useState } from 'react';
import type { DensityMode } from './design-system/tokens';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'glider-theme-pref';
const LEGACY_THEME_KEY = 'glider-theme';
const DENSITY_STORAGE_KEY = 'glider-density';

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function getInitialPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    const legacy = window.localStorage.getItem(LEGACY_THEME_KEY);
    if (legacy === 'light' || legacy === 'dark') return legacy;
  } catch {
    // ignore storage access issues
  }
  return 'system';
}

function getInitialDensity(): DensityMode {
  if (typeof window === 'undefined') return 'comfortable';
  try {
    const saved = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    if (saved === 'compact' || saved === 'comfortable') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'comfortable';
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(getInitialPreference);
  const [systemTheme, setSystemTheme] = useState<ThemeMode>(getSystemTheme);
  const [density, setDensityState] = useState<DensityMode>(getInitialDensity);

  const theme: ThemeMode = preference === 'system' ? systemTheme : preference;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handler = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'light' : 'dark');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
      window.localStorage.setItem(LEGACY_THEME_KEY, theme);
    } catch {
      // ignore storage quota / private mode errors
    }
  }, [theme, preference]);

  useEffect(() => {
    document.documentElement.setAttribute('data-density', density);
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
    } catch {
      // ignore storage errors
    }
  }, [density]);

  const setTheme = useCallback((next: ThemeMode) => {
    setPreferenceState(next);
  }, []);

  const setThemePreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferenceState((prev) => {
      const current = prev === 'system' ? getSystemTheme() : prev;
      return current === 'dark' ? 'light' : 'dark';
    });
  }, []);

  const setDensity = useCallback((next: DensityMode) => {
    setDensityState(next);
  }, []);

  return {
    theme,
    preference,
    density,
    setTheme,
    setThemePreference,
    toggleTheme,
    setDensity,
  };
}
