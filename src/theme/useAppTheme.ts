import { useColorScheme } from 'react-native';

import { useSettingsStore } from '@/stores/settingsStore';
import { palette, type ColorScheme, type ThemeColors } from '@/theme/colors';

export interface AppTheme {
  scheme: ColorScheme;
  colors: ThemeColors;
}

/** Resolves the user's theme preference (light / dark / system) to concrete colours. */
export function useAppTheme(): AppTheme {
  const preference = useSettingsStore((s) => s.theme);
  const system = useColorScheme();
  const scheme: ColorScheme =
    preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  return { scheme, colors: palette[scheme] };
}
