import { create } from 'zustand';

import { getAllSettings, setSetting } from '@/db/settingsRepo';

export type ThemePreference = 'system' | 'light' | 'dark';

const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark'];

interface SettingsState {
  hydrated: boolean;
  theme: ThemePreference;
  onboardingComplete: boolean;
  hydrate: () => Promise<void>;
  setTheme: (theme: ThemePreference) => Promise<void>;
  setOnboardingComplete: (done: boolean) => Promise<void>;
}

/** App-wide preferences, mirrored from the SQLite `settings` table. */
export const useSettingsStore = create<SettingsState>((set) => ({
  hydrated: false,
  theme: 'system',
  onboardingComplete: false,

  hydrate: async () => {
    const all = await getAllSettings();
    const theme = THEMES.includes(all.theme as ThemePreference)
      ? (all.theme as ThemePreference)
      : 'system';
    set({ hydrated: true, theme, onboardingComplete: all.onboardingComplete === true });
  },

  setTheme: async (theme) => {
    set({ theme });
    await setSetting('theme', theme);
  },

  setOnboardingComplete: async (done) => {
    await setSetting('onboardingComplete', done);
    set({ onboardingComplete: done });
  },
}));
