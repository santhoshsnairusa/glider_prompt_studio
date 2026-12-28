# Glider Prompt Studio — Enterprise Design System

## 1. Design Tokens

Defined in [tokens.ts](../client/src/design-system/tokens.ts) and CSS variables in [index.css](../client/src/index.css).

| Token | Value | Usage |
| --- | --- | --- |
| Primary (`--color-primary`) | `#0891B2` (hover `#0E7490`) | Primary actions, active nav, focus rings |
| Secondary (`--color-secondary`) | `#7C3AED` | Edition upgrade highlights & Transform badges |
| Accent (`--color-accent`) | `#059669` | Success, verification complete, read-only safety |
| Dark Background | `#111827` | Dark mode application canvas |
| Light Background | `#F8FAFC` | Light mode application canvas |
| Error | `#DC2626` | Validation errors, blockers, destructive confirmations |
| Warning | `#D97706` | Missing info, unsaved changes, stale prompt alerts |
| Information | `#2563EB` | Informational notices, active metadata tags |

### Spacing, Typography & Density
- **Spacing grid:** 4px base (`4, 8, 12, 16, 20, 24, 32, 40, 48px`).
- **Fonts:** Inter / system UI sans-serif for interface chrome; monospace stack for code, paths, JSON, and prompts.
- **Themes:** `Light`, `Dark`, and `System` (persisted via `glider-theme-pref` and applied before first paint in `index.html`).
- **Density:** `Comfortable` and `Compact` (`data-density` on `<html>`, persisted via `glider-density`).
- **Accessibility:** WCAG 2.1 AA focus indicators (`:focus-visible`), `prefers-reduced-motion` support, semantic ARIA roles, and non-color-only `StatusIndicator` badges (icon + text).

## 2. Entitlement-Driven Navigation

Defined in [entitlements.ts](../client/src/design-system/entitlements.ts):
- Editions (`Basic`, `Advanced`, `Transform`) resolve from the authenticated user's plan (`free`, `team`, `enterprise`) into granular `FeatureKey` entitlements.
- Components gate features exclusively through `<FeatureGate>` and `hasEntitlement(plan, feature)` rather than hardcoded plan checks.
- Navigation is configuration-driven across four sections: **Workspace**, **Engineering**, **Resources**, and **Administration**.

## 3. Common UI Component Library (`client/src/components/ui/`)

- **Shell & Navigation:** `AppShell`, `GlobalHeader`, `NavigationSidebar`, `ContextPanel`, `StatusBar`, `CommandPalette`, `NotificationCenter`, `HelpPanel`.
- **Page & Surface Primitives:** `PageHeader`, `Breadcrumb`, `ActionToolbar`, `WorkspacePanel`.
- **Forms & Editors:** `StandardForm` (`FormField`, `TextInput`, `TextArea`, `NumberInput`, `SecretInput`, `SearchableSelect`, `MultiSelect`, `RadioGroup`, `Checkbox`, `ToggleSwitch`, `DatePicker`, `FolderPathSelector`, `TechnologySelector`, `JsonEditor`, `MarkdownEditor`, `KeyValueEditor`, `FormFooter`), `CodeEditor`, `PromptEditor`.
- **Data & Visualization:** `StandardDataGrid`, `SearchFilterBar`, `StepWizard`, `WorkflowViewer`, `ComparisonView`, `TokenCounter`.
- **Feedback & Gating:** `StatusIndicator`, `ConfirmationDialog`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `FeatureGate`, `UpgradeNotice`.

## 4. Semantic Prompt Highlighting & Glider Midnight Theme (`GPS-UI-001`)

Centralized in [promptThemeConfig.ts](../shared/src/promptThemeConfig.ts) and [promptHighlighting.ts](../shared/src/promptHighlighting.ts), with React components under `client/src/features/prompt-editor/`:

- **Default Theme (`Glider Midnight`):** Canvas `#0F172A`, default text `#E2E8F0`, headings `#C084FC`, instructions `#67E8F9`, generated indicator `#4ADE80`, border `#334155`, active line `#1E293B`, cursor `#22D3EE`, legend background `#111827`.
- **Theme Presets:** `Glider Midnight`, `Glider Light`, `Developer Dark`, `Deep Ocean`, `High Contrast Dark`, `High Contrast Light`, plus custom per-category color overrides with WCAG AA/AAA contrast validation and JSON import/export (`Settings > Appearance > Prompt Editor`).
- **52 Semantic Categories across 7 Groups:** Automatic deterministic parsing with section alias resolution, 14-language fenced code highlighting, zero external AI API calls, and pure unmodified text exports.
- **3-Tab Prompt Navigator (`Outline`, `Color Legend`, `Insights`):** Bidirectional cursor-to-legend sync, Previous/Next occurrence navigation, per-category toggles, and compact horizontal legend chips.
- **Editable Full Screen Prompt Viewer & Hide Panels (Zen Mode):** Full-viewport `Split`, `Edit`, and `Color View` modes with temporary `Hide Panels` chrome hiding (`Esc` restores panels or exits Full Screen).
