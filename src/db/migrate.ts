import type { Migration } from '@/db/migrations';

/** The subset of the expo-sqlite database API the migration runner needs (eases testing). */
export interface MigratableDb {
  getFirstAsync<T>(sql: string): Promise<T | null>;
  execAsync(sql: string): Promise<void>;
}

export async function getSchemaVersion(db: MigratableDb): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/**
 * Applies all pending migrations in order, each in its own transaction.
 * Returns the list of applied versions. Throws (after rolling back) on failure.
 */
export async function runMigrations(db: MigratableDb, list: Migration[]): Promise<number[]> {
  const sorted = [...list].sort((a, b) => a.version - b.version);
  sorted.forEach((m, i) => {
    if (m.version !== i + 1) {
      throw new Error(`Migrations must be numbered 1..n without gaps (found ${m.version} at ${i})`);
    }
  });

  const current = await getSchemaVersion(db);
  const pending = sorted.filter((m) => m.version > current);
  const applied: number[] = [];

  for (const m of pending) {
    try {
      await db.execAsync('BEGIN');
      await db.execAsync(m.sql);
      await db.execAsync(`PRAGMA user_version = ${m.version}`);
      await db.execAsync('COMMIT');
      applied.push(m.version);
    } catch (err) {
      await db.execAsync('ROLLBACK').catch(() => undefined);
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Migration ${m.version} (${m.name}) failed: ${msg}`);
    }
  }
  return applied;
}
