import * as SQLite from 'expo-sqlite';

import { runMigrations } from '@/db/migrate';
import { migrations } from '@/db/migrations';

export const DB_NAME = 'nutrichat.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function open(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await runMigrations(db, migrations);
  return db;
}

/**
 * Returns the singleton database, opening and migrating it on first call.
 * A module-level singleton (rather than SQLiteProvider) lets non-React code —
 * the offline queue, notification handlers, export — use the same connection.
 */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = open().catch((err: unknown) => {
      dbPromise = null; // allow a retry
      throw err;
    });
  }
  return dbPromise;
}
