import { runMigrations, type MigratableDb } from '@/db/migrate';
import { migrations, type Migration } from '@/db/migrations';

/** Minimal in-memory fake that records executed SQL and tracks user_version. */
function fakeDb(initialVersion = 0, failOn?: string) {
  let version = initialVersion;
  let pendingVersion = version;
  const log: string[] = [];
  const db: MigratableDb = {
    async getFirstAsync<T>(): Promise<T | null> {
      return { user_version: version } as T;
    },
    async execAsync(sql: string) {
      log.push(sql.trim());
      if (failOn && sql.includes(failOn)) throw new Error('boom');
      const m = /PRAGMA user_version = (\d+)/.exec(sql);
      if (m) pendingVersion = Number(m[1]);
      if (sql === 'COMMIT') version = pendingVersion;
      if (sql === 'ROLLBACK') pendingVersion = version;
    },
  };
  return { db, log, getVersion: () => version };
}

const sample: Migration[] = [
  { version: 1, name: 'one', sql: 'CREATE TABLE a (x);' },
  { version: 2, name: 'two', sql: 'CREATE TABLE b (y);' },
];

describe('runMigrations', () => {
  it('applies all migrations on a fresh database', async () => {
    const { db, getVersion } = fakeDb();
    await expect(runMigrations(db, sample)).resolves.toEqual([1, 2]);
    expect(getVersion()).toBe(2);
  });

  it('only applies pending migrations', async () => {
    const { db, log } = fakeDb(1);
    await expect(runMigrations(db, sample)).resolves.toEqual([2]);
    expect(log.some((s) => s.includes('CREATE TABLE a'))).toBe(false);
  });

  it('is a no-op when up to date', async () => {
    const { db } = fakeDb(2);
    await expect(runMigrations(db, sample)).resolves.toEqual([]);
  });

  it('rolls back and reports which migration failed', async () => {
    const { db, log, getVersion } = fakeDb(0, 'CREATE TABLE b');
    await expect(runMigrations(db, sample)).rejects.toThrow('Migration 2 (two) failed: boom');
    expect(log).toContain('ROLLBACK');
    expect(getVersion()).toBe(1);
  });

  it('rejects gaps in migration numbering', async () => {
    const { db } = fakeDb();
    await expect(runMigrations(db, [sample[1]!])).rejects.toThrow('without gaps');
  });

  it('the real migration list is well-formed', () => {
    migrations.forEach((m, i) => expect(m.version).toBe(i + 1));
  });
});
