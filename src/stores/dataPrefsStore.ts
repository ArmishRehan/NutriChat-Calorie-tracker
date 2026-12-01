import { create } from 'zustand';

import { getAllSettings, setSetting } from '@/db/settingsRepo';
import {
  DEFAULT_REMINDERS,
  normalizeReminders,
  type ReminderSettings,
} from '@/features/reminders/reminderConfig';

/** How long meal photos are kept. 0 = forever. */
export const PHOTO_KEEP_OPTIONS = [30, 90, 0] as const;
export type PhotoKeepDays = (typeof PHOTO_KEEP_OPTIONS)[number];
export const DEFAULT_PHOTO_KEEP_DAYS: PhotoKeepDays = 90;

interface DataPrefsState {
  hydrated: boolean;
  photoKeepDays: PhotoKeepDays;
  reminders: ReminderSettings;
  hydrate: () => Promise<void>;
  setPhotoKeepDays: (d: PhotoKeepDays) => Promise<void>;
  setReminders: (r: ReminderSettings) => Promise<void>;
}

/** Milestone 8 preferences (photos, reminders), stored in the same settings table. */
export const useDataPrefsStore = create<DataPrefsState>((set) => ({
  hydrated: false,
  photoKeepDays: DEFAULT_PHOTO_KEEP_DAYS,
  reminders: DEFAULT_REMINDERS,

  hydrate: async () => {
    const all = await getAllSettings();
    set({
      hydrated: true,
      photoKeepDays: (PHOTO_KEEP_OPTIONS as readonly number[]).includes(all.photoKeepDays as number)
        ? (all.photoKeepDays as PhotoKeepDays)
        : DEFAULT_PHOTO_KEEP_DAYS,
      reminders: normalizeReminders(all.reminders),
    });
  },

  setPhotoKeepDays: async (photoKeepDays) => {
    set({ photoKeepDays });
    await setSetting('photoKeepDays', photoKeepDays);
  },

  setReminders: async (reminders) => {
    set({ reminders });
    await setSetting('reminders', reminders);
  },
}));
