import { getDb } from '@/db/client';
import { toDateKey } from '@/utils/date';

/** Increments today's local request counter (one per HTTP attempt, including retries). */
export async function incrementApiUsage(date = toDateKey()): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO api_usage (date, request_count) VALUES (?, 1)
     ON CONFLICT(date) DO UPDATE SET request_count = request_count + 1`,
    date,
  );
}

export async function getApiUsage(date = toDateKey()): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ request_count: number }>(
    'SELECT request_count FROM api_usage WHERE date = ?',
    date,
  );
  return row?.request_count ?? 0;
}
