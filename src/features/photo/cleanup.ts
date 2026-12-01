import { File } from 'expo-file-system';

import { getDb } from '@/db/client';
import { photoFileName } from '@/features/backup/backup';
import { photoDir } from '@/features/photo/photos';
import { addDays, type DateKey } from '@/utils/date';

/**
 * Deletes meal photos older than `keepDays` (0 = keep forever) and any photo file nothing
 * points to any more. The food entries stay; they just lose the picture.
 * Returns how many files were removed.
 */
export async function cleanUpPhotos(keepDays: number, today: DateKey): Promise<number> {
  const db = await getDb();
  if (keepDays > 0) {
    const cutoff = addDays(today, -keepDays);
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'UPDATE chat_messages SET photo_uri = NULL WHERE photo_uri IS NOT NULL AND date < ?',
        cutoff,
      );
      await db.runAsync(
        'UPDATE food_entries SET photo_uri = NULL WHERE photo_uri IS NOT NULL AND date < ?',
        cutoff,
      );
    });
  }
  const rows = await db.getAllAsync<{ uri: string }>(
    `SELECT photo_uri AS uri FROM chat_messages WHERE photo_uri IS NOT NULL
     UNION SELECT photo_uri FROM food_entries WHERE photo_uri IS NOT NULL`,
  );
  const keep = new Set(rows.map((r) => photoFileName(r.uri)));
  let removed = 0;
  const dir = photoDir();
  for (const item of dir.list()) {
    if (item instanceof File && !keep.has(item.name)) {
      // A photo picked in the last hour may not be sent yet: leave it alone.
      const age = Date.now() - (item.modificationTime ?? 0);
      if (age < 60 * 60 * 1000) continue;
      item.delete();
      removed++;
    }
  }
  return removed;
}
