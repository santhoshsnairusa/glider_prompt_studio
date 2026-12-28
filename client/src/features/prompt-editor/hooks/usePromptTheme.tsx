import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_PROMPT_EDITOR_PREFERENCES,
  normalizePromptEditorPreferences,
  resolveEffectivePromptTheme,
  type PromptEditorPreferences,
  type PromptTheme,
} from '@glider/shared';
import { api } from '../../../api';

const LOCAL_PREFS_CACHE_KEY = 'glider-prompt-editor-prefs-v1';

interface PromptThemeContextValue {
  preferences: PromptEditorPreferences;
  theme: PromptTheme;
  disabledCategorySet: ReadonlySet<string>;
  saving: boolean;
  updatePreferences: (patch: Partial<PromptEditorPreferences>) => void;
  toggleCategoryEnabled: (categoryId: string) => void;
  setCategoryColor: (categoryId: string, hex: string) => void;
  resetCategoryColor: (categoryId: string) => void;
  restoreAllDefaults: () => void;
  exportThemeJson: () => string;
  importThemeJson: (raw: string) => { ok: boolean; error?: string };
  openPromptThemeSettings?: () => void;
}

const PromptThemeContext = createContext<PromptThemeContextValue | null>(null);

function loadCachedPrefs(): PromptEditorPreferences {
  try {
    const raw = window.localStorage.getItem(LOCAL_PREFS_CACHE_KEY);
    if (!raw) return DEFAULT_PROMPT_EDITOR_PREFERENCES;
    return normalizePromptEditorPreferences(JSON.parse(raw));
  } catch {
    return DEFAULT_PROMPT_EDITOR_PREFERENCES;
  }
}

export function PromptThemeProvider({
  authenticated,
  onOpenPromptThemeSettings,
  children,
}: {
  authenticated: boolean;
  onOpenPromptThemeSettings?: () => void;
  children: ReactNode;
}) {
  const [preferences, setPreferences] = useState<PromptEditorPreferences>(loadCachedPrefs);
  const [saving, setSaving] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    void api
      .getPromptEditorPreferences()
      .then((res) => {
        if (!active) return;
        const normalized = normalizePromptEditorPreferences(res.preferences);
        setPreferences(normalized);
        try {
          window.localStorage.setItem(LOCAL_PREFS_CACHE_KEY, JSON.stringify(normalized));
        } catch {
          // ignore
        }
      })
      .catch(() => {
        // Keep local defaults if offline
      });
    return () => {
      active = false;
    };
  }, [authenticated]);

  const persist = useCallback(
    (next: PromptEditorPreferences) => {
      try {
        window.localStorage.setItem(LOCAL_PREFS_CACHE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (!authenticated) return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        setSaving(true);
        void api
          .savePromptEditorPreferences(next)
          .catch(() => {})
          .finally(() => setSaving(false));
      }, 350);
    },
    [authenticated],
  );

  const updatePreferences = useCallback(
    (patch: Partial<PromptEditorPreferences>) => {
      setPreferences((prev) => {
        const next = normalizePromptEditorPreferences({ ...prev, ...patch });
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const toggleCategoryEnabled = useCallback(
    (categoryId: string) => {
      setPreferences((prev) => {
        const exists = prev.disabledCategories.includes(categoryId);
        const disabledCategories = exists
          ? prev.disabledCategories.filter((id) => id !== categoryId)
          : [...prev.disabledCategories, categoryId];
        const next = normalizePromptEditorPreferences({ ...prev, disabledCategories });
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const setCategoryColor = useCallback(
    (categoryId: string, hex: string) => {
      const clean = hex.trim().toUpperCase();
      if (!/^#[0-9A-F]{6}$/.test(clean)) return;
      setPreferences((prev) => {
        const next = normalizePromptEditorPreferences({
          ...prev,
          themeId: 'custom',
          customColors: { ...prev.customColors, [categoryId]: clean },
        });
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const resetCategoryColor = useCallback(
    (categoryId: string) => {
      setPreferences((prev) => {
        const nextCustom = { ...prev.customColors };
        delete nextCustom[categoryId];
        const next = normalizePromptEditorPreferences({ ...prev, customColors: nextCustom });
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const restoreAllDefaults = useCallback(() => {
    const next = normalizePromptEditorPreferences(DEFAULT_PROMPT_EDITOR_PREFERENCES);
    setPreferences(next);
    persist(next);
  }, [persist]);

  const theme = useMemo(() => resolveEffectivePromptTheme(preferences), [preferences]);
  const disabledCategorySet = useMemo(
    () => new Set(preferences.disabledCategories),
    [preferences.disabledCategories],
  );

  const exportThemeJson = useCallback(() => {
    return JSON.stringify(
      {
        schemaVersion: '1.0',
        feature: 'GPS-UI-001',
        exportedAt: new Date().toISOString(),
        themeId: preferences.themeId,
        customColors: preferences.customColors,
        fontFamily: preferences.fontFamily,
        fontSize: preferences.fontSize,
        lineHeight: preferences.lineHeight,
        aaaContrastMode: preferences.aaaContrastMode,
      },
      null,
      2,
    );
  }, [preferences]);

  const importThemeJson = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(raw) as Partial<PromptEditorPreferences>;
        if (!parsed || typeof parsed !== 'object') {
          return { ok: false, error: 'Invalid JSON theme file.' };
        }
        updatePreferences({
          themeId: parsed.themeId || 'custom',
          customColors: parsed.customColors || {},
          fontFamily: parsed.fontFamily,
          fontSize: parsed.fontSize,
          lineHeight: parsed.lineHeight,
          aaaContrastMode: parsed.aaaContrastMode,
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not parse theme JSON.' };
      }
    },
    [updatePreferences],
  );

  const value = useMemo<PromptThemeContextValue>(
    () => ({
      preferences,
      theme,
      disabledCategorySet,
      saving,
      updatePreferences,
      toggleCategoryEnabled,
      setCategoryColor,
      resetCategoryColor,
      restoreAllDefaults,
      exportThemeJson,
      importThemeJson,
      openPromptThemeSettings: onOpenPromptThemeSettings,
    }),
    [
      preferences,
      theme,
      disabledCategorySet,
      saving,
      updatePreferences,
      toggleCategoryEnabled,
      setCategoryColor,
      resetCategoryColor,
      restoreAllDefaults,
      exportThemeJson,
      importThemeJson,
      onOpenPromptThemeSettings,
    ],
  );

  return <PromptThemeContext.Provider value={value}>{children}</PromptThemeContext.Provider>;
}

export function usePromptTheme(): PromptThemeContextValue {
  const ctx = useContext(PromptThemeContext);
  if (ctx) return ctx;
  // Safe fallback when rendered outside provider (e.g., isolated preview)
  const fallbackTheme = resolveEffectivePromptTheme(DEFAULT_PROMPT_EDITOR_PREFERENCES);
  return {
    preferences: DEFAULT_PROMPT_EDITOR_PREFERENCES,
    theme: fallbackTheme,
    disabledCategorySet: new Set<string>(),
    saving: false,
    updatePreferences: () => {},
    toggleCategoryEnabled: () => {},
    setCategoryColor: () => {},
    resetCategoryColor: () => {},
    restoreAllDefaults: () => {},
    exportThemeJson: () => '{}',
    importThemeJson: () => ({ ok: false, error: 'Provider unavailable' }),
  };
}
