/**
 * Test-only adapter: runs the app's real SQL on Node's built-in SQLite, mimicking the parts of
 * expo-sqlite's async API that the repos use.
 */
type Param = string | number | null;
interface Statement {
  run(...p: Param[]): { lastInsertRowid: number | bigint; changes: number | bigint };
  get(...p: Param[]): unknown;
  all(...p: Param[]): unknown[];
}
interface DatabaseSyncLike {
  exec(sql: string): void;
  prepare(sql: string): Statement;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => DatabaseSyncLike;
};

export function createNodeDb() {
  const raw = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => {
      raw.exec(sql);
    },
    runAsync: async (sql: string, ...params: Param[]) => {
      const r = raw.prepare(sql).run(...params);
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    getFirstAsync: async <T>(sql: string, ...params: Param[]) =>
      (raw.prepare(sql).get(...params) ?? null) as T | null,
    getAllAsync: async <T>(sql: string, ...params: Param[]) =>
      raw.prepare(sql).all(...params) as T[],
    withTransactionAsync: async (fn: () => Promise<void>) => {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db;
}
