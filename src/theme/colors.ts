/**
 * NutriChat palette: calm near-whites and soft greys with one muted sage-green accent.
 * Every hue has a natural dark-mode counterpart (dark mode is still the old palette for now).
 * Text colours pass WCAG AA on surface and background; macro colours are for bars and icons
 * (3:1+), not small text.
 */
export const palette = {
  light: {
    background: '#F7F7F4',
    surface: '#FFFFFF',
    surfaceAlt: '#F0F0EB',
    border: '#E6E6E0',
    text: '#1A1C19',
    textSecondary: '#6B6E68',
    accent: '#3F7D4E',
    accentSoft: '#E7F0E8',
    onAccent: '#FFFFFF',
    danger: '#B4483A',
    warning: '#A97F35',
    protein: '#5B7DB1',
    carbs: '#A97F35',
    fat: '#B0607F',
    fibre: '#6E8B3D',
    water: '#3F8FA5',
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
    fibre: '#A3C46B',
    water: '#22D3EE',
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = { [K in keyof (typeof palette)['light']]: string };

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 28, display: 44 } as const;
