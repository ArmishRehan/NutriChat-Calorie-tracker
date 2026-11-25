/**
 * NutriChat palette. One accent (green) + macro colours.
 * Light-mode accent is a darker green so text/icons on white pass WCAG AA.
 */
export const palette = {
  light: {
    background: '#F6F7F6',
    surface: '#FFFFFF',
    surfaceAlt: '#EEF1EE',
    border: '#E2E6E2',
    text: '#111827',
    textSecondary: '#5B6470',
    accent: '#16A34A',
    accentSoft: '#DCFCE7',
    onAccent: '#FFFFFF',
    danger: '#DC2626',
    warning: '#D97706',
    protein: '#2563EB',
    carbs: '#D97706',
    fat: '#DB2777',
    water: '#0891B2',
  },
  dark: {
    background: '#0B0F0C',
    surface: '#151A16',
    surfaceAlt: '#1D241F',
    border: '#2A322C',
    text: '#F3F4F6',
    textSecondary: '#A1A9B3',
    accent: '#22C55E',
    accentSoft: '#14361F',
    onAccent: '#04130A',
    danger: '#F87171',
    warning: '#FBBF24',
    protein: '#60A5FA',
    carbs: '#FBBF24',
    fat: '#F472B6',
    water: '#22D3EE',
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = { [K in keyof (typeof palette)['light']]: string };

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 28, display: 44 } as const;
