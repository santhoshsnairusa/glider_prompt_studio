/**
 * Centralized Design System Tokens for Glider Prompt Studio
 * Palette, 4px spacing scale, typography, elevation, and density configuration.
 */

export const BRAND_COLORS = {
  primary: '#0891B2',
  primaryHover: '#0E7490',
  primaryLight: '#ECFEFF',
  secondary: '#7C3AED',
  secondaryHover: '#6D28D9',
  accent: '#059669',
  accentHover: '#047857',
  darkBg: '#111827',
  darkSurface: '#1F2937',
  darkBorder: '#374151',
  lightBg: '#F8FAFC',
  lightSurface: '#FFFFFF',
  lightBorder: '#E2E8F0',
  error: '#DC2626',
  warning: '#D97706',
  info: '#2563EB',
  success: '#059669',
} as const;

export const SPACING_SCALE_PX = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const RADIUS_TOKENS = {
  sm: '0.375rem', // 6px
  md: '0.5rem',   // 8px
  lg: '0.75rem',  // 12px
  full: '9999px',
} as const;

export type DensityMode = 'comfortable' | 'compact';

export const APP_VERSION = '1.0.0';
export const PRODUCT_NAME = 'Glider Prompt Studio';
export const VENDOR_NAME = 'Nexawaretech LLC';
