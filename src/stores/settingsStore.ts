import { create } from 'zustand';

import { GEMINI } from '@/config';
import { getProfile } from '@/db/profileRepo';
import { getAllSettings, setSetting } from '@/db/settingsRepo';
import type { HeightUnit, VolumeUnit, WeightUnit } from '@/utils/units';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Units {
  weight: WeightUnit;
  height: HeightUnit;
  volume: VolumeUnit;
}

const DEFAULT_UNITS: Units = { weight: 'kg', height: 'cm', volume: 'ml' };

interface SettingsState {
  hydrated: boolean;
  theme: ThemePreference;
  onboardingComplete: boolean;
  /** Text-logging model. Empty string in storage = use default. */
  modelId: string;
  /** Optional "accurate mode" model for photos; null = same as modelId. */
  photoModelId: string | null;
  /** Tried in order when the preferred model is busy or failing. */
  fallbackModelIds: string[];
  units: Units;
  /** Save AI cards automatically when every item is high confidence (default off). */
  autoSaveHighConfidence: boolean;
  hydrate: () => Promise<void>;
  setTheme: (theme: ThemePreference) => Promise<void>;
  setOnboardingComplete: (done: boolean) => Promise<void>;
  setModelId: (id: string) => Promise<void>;
  setPhotoModelId: (id: string | null) => Promise<void>;
  setFallbackModelIds: (ids: string[]) => Promise<void>;
  setUnits: (patch: Partial<Units>) => Promise<void>;
  setAutoSaveHighConfidence: (on: boolean) => Promise<void>;
}

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** App-wide preferences, mirrored from the SQLite `settings` table. */
export const useSettingsStore = create<SettingsState>((set, get) => ({
  hydrated: false,
  theme: 'system',
  onboardingComplete: false,
  modelId: GEMINI.defaultModelId,
  photoModelId: null,
  fallbackModelIds: GEMINI.defaultFallbackModelIds,
  units: DEFAULT_UNITS,
  autoSaveHighConfidence: false,

  hydrate: async () => {
    const [all, profile] = await Promise.all([getAllSettings(), getProfile()]);
    const storedUnits = (all.units ?? {}) as Partial<Units>;
    set({
      hydrated: true,
      theme: pick<ThemePreference>(all.theme, ['system', 'light', 'dark'], 'system'),
      // Require a saved profile too (covers installs from the Milestone 1 placeholder).
      onboardingComplete: all.onboardingComplete === true && profile !== null,
      modelId:
        typeof all.modelId === 'string' && all.modelId.trim()
          ? all.modelId.trim()
          : GEMINI.defaultModelId,
      photoModelId:
        typeof all.photoModelId === 'string' && all.photoModelId.trim()
          ? all.photoModelId.trim()
          : null,
      fallbackModelIds: Array.isArray(all.fallbackModelIds)
        ? all.fallbackModelIds.filter((m): m is string => typeof m === 'string' && m.trim() !== '')
        : GEMINI.defaultFallbackModelIds,
      autoSaveHighConfidence: all.autoSaveHighConfidence === true,
      units: {
        weight: pick<WeightUnit>(storedUnits.weight, ['kg', 'lb'], 'kg'),
        height: pick<HeightUnit>(storedUnits.height, ['cm', 'ft'], 'cm'),
        volume: pick<VolumeUnit>(storedUnits.volume, ['ml', 'oz'], 'ml'),
      },
    });
  },

  setTheme: async (theme) => {
    set({ theme });
    await setSetting('theme', theme);
  },

  setOnboardingComplete: async (done) => {
    await setSetting('onboardingComplete', done);
    set({ onboardingComplete: done });
  },

  setModelId: async (id) => {
    const modelId = id.trim() || GEMINI.defaultModelId;
    set({ modelId });
    await setSetting('modelId', modelId);
  },

  setPhotoModelId: async (id) => {
    const photoModelId = id?.trim() ? id.trim() : null;
    set({ photoModelId });
    await setSetting('photoModelId', photoModelId ?? '');
  },

  setFallbackModelIds: async (ids) => {
    const fallbackModelIds = ids.map((m) => m.trim()).filter(Boolean);
    set({ fallbackModelIds });
    await setSetting('fallbackModelIds', fallbackModelIds);
  },

  setAutoSaveHighConfidence: async (on) => {
    set({ autoSaveHighConfidence: on });
    await setSetting('autoSaveHighConfidence', on);
  },

  setUnits: async (patch) => {
    const units = { ...get().units, ...patch };
    set({ units });
    await setSetting('units', units);
  },
}));
