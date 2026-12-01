/**
 * NutriChat palette: calm and minimal, with one muted sage-green accent.
 * Light: near-whites and soft greys. Dark: soft charcoal with a faint green tint (never pure
 * black) and off-white text, with a lighter sage so the accent stays readable.
 * Text colours pass WCAG AA on surface and background in both; macro colours are for bars and
 * icons (3:1+), not small text. `elevated` is for raised bits on a surfaceAlt track (e.g. the
 * chosen option in a segmented control): white in light mode, a lighter grey in dark mode.
 */
export const palette = {
  light: {
    background: '#F7F7F4',
    surface: '#FFFFFF',
    surfaceAlt: '#F0F0EB',
    elevated: '#FFFFFF',
    /** Switch thumbs and similar knobs. */
    knob: '#FFFFFF',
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
    background: '#161816',
    surface: '#1F221F',
    surfaceAlt: '#292D29',
    elevated: '#373C37',
    knob: '#E6E8E3',
    border: '#333833',
    text: '#E6E8E3',
    textSecondary: '#9DA39B',
    accent: '#86BE93',
    accentSoft: '#26352A',
    onAccent: '#0F1D13',
    danger: '#E3907F',
    warning: '#D6B06C',
    protein: '#8EA9D6',
    carbs: '#D6B06C',
    fat: '#D597B1',
    fibre: '#A9C27E',
    water: '#80BFCC',
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = { [K in keyof (typeof palette)['light']]: string };

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 28, display: 44 } as const;
