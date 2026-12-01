import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { deleteApiKey } from '@/ai/apiKeyStore';
import { getDb } from '@/db/client';
import { getSchemaVersion } from '@/db/migrate';
import {
  createBackup,
  parseBackup,
  photoFileName,
  restoreTables,
  summarize,
  wipeAllTables,
  type Backup,
  type BackupSummary,
} from '@/features/backup/backup';
import { useChatStore } from '@/features/chat/chatStore';
import { useFavouritesStore } from '@/features/favourites/favouritesStore';
import { photoDir } from '@/features/photo/photos';
import { cancelAllReminders } from '@/features/reminders/reminders';
import { useSettingsStore } from '@/stores/settingsStore';
import { toDateKey } from '@/utils/date';

/** Photo files that some message or food entry still points to. */
async function referencedPhotoNames(): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ uri: string }>(
    `SELECT photo_uri AS uri FROM chat_messages WHERE photo_uri IS NOT NULL
     UNION SELECT photo_uri FROM food_entries WHERE photo_uri IS NOT NULL`,
  );
  return new Set(rows.map((r) => photoFileName(r.uri)));
}

/** Builds a backup of everything, with the meal photos still in use if asked. */
export async function buildBackup(includePhotos: boolean): Promise<Backup> {
  let photos: Record<string, string> | undefined;
  if (includePhotos) {
    photos = {};
    const dir = photoDir();
    for (const name of await referencedPhotoNames()) {
      const f = new File(dir, name);
      if (f.exists) photos[name] = await f.base64();
    }
  }
  return createBackup(photos);
}

/** Checks a backup's text (from a file or Google Drive) against this app's database. */
export async function readBackupText(
  text: string,
): Promise<{ backup: Backup; summary: BackupSummary }> {
  const db = await getDb();
  const backup = parseBackup(text, await getSchemaVersion(db));
  return { backup, summary: summarize(backup) };
}

/**
 * Writes a backup file and opens the share sheet (save to Drive, WhatsApp to yourself, email…).
 * Returns what was backed up.
 */
export async function exportBackup(includePhotos: boolean): Promise<BackupSummary> {
  const backup = await buildBackup(includePhotos);
  const file = new File(Paths.cache, `nutrichat-backup-${toDateKey()}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(backup));

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this phone.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Save your NutriChat backup',
  });
  return summarize(backup);
}

/** Lets the user choose a backup file and checks it. Null if they cancelled. */
export async function pickBackup(): Promise<{ backup: Backup; summary: BackupSummary } | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', 'application/octet-stream', '*/*'],
    copyToCacheDirectory: true,
  });
  const asset = res.canceled ? null : res.assets?.[0];
  if (!asset) return null;
  return readBackupText(await new File(asset.uri).text());
}

/** Reloads every store after the data underneath changed completely. */
async function reloadApp(): Promise<void> {
  await useSettingsStore.getState().hydrate();
  useChatStore.setState({ loaded: false, messages: [] });
  await useChatStore.getState().load();
  await useFavouritesStore.getState().load();
}

/** Replaces everything on this phone with the backup. The API key is kept. */
export async function restoreBackup(backup: Backup): Promise<void> {
  const dir = photoDir();
  const restored = new Set<string>();
  for (const [name, b64] of Object.entries(backup.photos ?? {})) {
    if (!/^[\w.-]+$/.test(name)) continue; // never write outside the photo folder
    const f = new File(dir, name);
    if (f.exists) f.delete();
    f.create();
    f.write(b64, { encoding: 'base64' });
    restored.add(name);
  }
  await restoreTables(backup, { restoredPhotos: restored, photoDirUri: dir.uri });
  await reloadApp();
}

/**
 * Deletes every log, favourite, chat, photo and setting. The app returns to the welcome
 * screen. The AI key is removed too unless `keepKey`.
 */
export async function deleteAllData(keepKey: boolean): Promise<void> {
  await cancelAllReminders();
  await wipeAllTables();
  const dir = photoDir();
  if (dir.exists) dir.delete();
  if (!keepKey) await deleteApiKey();
  await reloadApp();
}

/** Space used by stored meal photos. */
export function photoStorage(): { count: number; bytes: number } {
  const dir = photoDir();
  const files = dir.list().filter((x): x is File => x instanceof File);
  return { count: files.length, bytes: files.reduce((a, f) => a + (f.size ?? 0), 0) };
}
