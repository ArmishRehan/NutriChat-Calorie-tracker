import { create } from 'zustand';

import { getAllSettings, setSetting } from '@/db/settingsRepo';
import type { Backup, BackupSummary } from '@/features/backup/backup';
import { buildBackup, readBackupText, restoreBackup } from '@/features/backup/backupFiles';
import {
  autoBackupDecision,
  autoBackupDue,
  downloadDriveBackup,
  findDriveBackup,
  uploadDriveBackup,
  type DriveBackupFile,
} from '@/features/google/drive';
import {
  googleSignInAvailable,
  restoreGoogleSession,
  signInWithGoogle,
  signOutOfGoogle,
  withDriveToken,
  type GoogleAccount,
} from '@/features/google/googleAccount';

/** A backup found in Drive, read and checked, ready to restore. */
export interface DriveBackupFound {
  file: DriveBackupFile;
  backup: Backup;
  summary: BackupSummary;
}

interface GoogleState {
  available: boolean;
  hydrated: boolean;
  account: GoogleAccount | null;
  autoBackup: boolean;
  includePhotos: boolean;
  /** When this phone last saved to (or restored from) Drive. */
  lastBackupAt: string | null;
  /** Drive has a backup this phone didn't make, so automatic backups are paused. */
  conflictAt: string | null;
  busy: 'signin' | 'backup' | 'restore' | null;
  hydrate: () => Promise<void>;
  signIn: () => Promise<GoogleAccount | null>;
  signOut: () => Promise<void>;
  setAutoBackup: (on: boolean) => Promise<void>;
  setIncludePhotos: (on: boolean) => Promise<void>;
  backupNow: () => Promise<DriveBackupFile>;
  /** Runs at most once a day, quietly. Never overwrites a backup from another phone. */
  autoBackupIfDue: () => Promise<void>;
  findBackup: () => Promise<DriveBackupFound | null>;
  restore: (found: DriveBackupFound) => Promise<void>;
}

const KEYS = {
  auto: 'googleAutoBackup',
  photos: 'googleBackupPhotos',
  last: 'googleLastBackupAt',
} as const;

export const useGoogleStore = create<GoogleState>((set, get) => {
  /** Restoring replaces the settings table, so put this phone's choices back afterwards. */
  const savePrefs = async () => {
    const s = get();
    await setSetting(KEYS.auto, s.autoBackup);
    await setSetting(KEYS.photos, s.includePhotos);
    await setSetting(KEYS.last, s.lastBackupAt);
  };

  const upload = async (existing: DriveBackupFile | null) => {
    const backup = await buildBackup(get().includePhotos);
    const file = await withDriveToken((t) =>
      uploadDriveBackup(t, JSON.stringify(backup), existing?.id ?? null),
    );
    set({ lastBackupAt: file.modifiedTime, conflictAt: null });
    await setSetting(KEYS.last, file.modifiedTime);
    return file;
  };

  return {
    available: googleSignInAvailable,
    hydrated: false,
    account: null,
    autoBackup: true,
    includePhotos: false,
    lastBackupAt: null,
    conflictAt: null,
    busy: null,

    hydrate: async () => {
      const all = await getAllSettings();
      set({
        autoBackup: all[KEYS.auto] !== false,
        includePhotos: all[KEYS.photos] === true,
        lastBackupAt: typeof all[KEYS.last] === 'string' ? (all[KEYS.last] as string) : null,
      });
      try {
        set({ account: await restoreGoogleSession() });
      } catch (err) {
        console.warn('Google session not restored', err);
      }
      set({ hydrated: true });
    },

    signIn: async () => {
      set({ busy: 'signin' });
      try {
        const account = await signInWithGoogle();
        if (account) set({ account });
        return account;
      } finally {
        set({ busy: null });
      }
    },

    signOut: async () => {
      await signOutOfGoogle();
      set({ account: null, conflictAt: null });
    },

    setAutoBackup: async (autoBackup) => {
      set({ autoBackup });
      await setSetting(KEYS.auto, autoBackup);
    },

    setIncludePhotos: async (includePhotos) => {
      set({ includePhotos });
      await setSetting(KEYS.photos, includePhotos);
    },

    backupNow: async () => {
      set({ busy: 'backup' });
      try {
        const existing = await withDriveToken(findDriveBackup);
        return await upload(existing);
      } finally {
        set({ busy: null });
      }
    },

    autoBackupIfDue: async () => {
      const s = get();
      if (!s.account || !s.autoBackup || s.busy) return;
      if (!autoBackupDue(new Date(), s.lastBackupAt)) return;
      set({ busy: 'backup' });
      try {
        const drive = await withDriveToken(findDriveBackup);
        const decision = autoBackupDecision({
          now: new Date(),
          lastBackupAt: get().lastBackupAt,
          drive,
        });
        if (decision === 'conflict') set({ conflictAt: drive?.modifiedTime ?? null });
        else if (decision === 'backup') await upload(drive);
      } catch (err) {
        console.warn('Automatic Google Drive backup failed', err); // tried again next time
      } finally {
        set({ busy: null });
      }
    },

    findBackup: async () => {
      const file = await withDriveToken(findDriveBackup);
      if (!file) return null;
      const text = await withDriveToken((t) => downloadDriveBackup(t, file.id));
      return { file, ...(await readBackupText(text)) };
    },

    restore: async (found) => {
      set({ busy: 'restore' });
      try {
        await restoreBackup(found.backup);
        set({ lastBackupAt: found.file.modifiedTime, conflictAt: null });
        await savePrefs();
      } finally {
        set({ busy: null });
      }
    },
  };
});
