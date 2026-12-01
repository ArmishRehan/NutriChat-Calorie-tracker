import { getDb } from '@/db/client';
import { getSchemaVersion } from '@/db/migrate';
import { fromDateKey, toDateKey } from '@/utils/date';

/**
 * Backup = one JSON file with every table (and optionally the meal photos as base64).
 * The API key is never included: it lives in secure storage and stays on the phone.
 */
export const BACKUP_FORMAT = 'nutrichat-backup';
export const BACKUP_VERSION = 1;

/** Restore order matters for foreign keys (favourites before favourite_items). */
export const BACKUP_TABLES = [
  'settings',
  'profile',
  'goals',
  'food_entries',
  'exercise_entries',
  'weight_entries',
  'water_entries',
  'favourites',
  'favourite_items',
  'chat_messages',
  'api_usage',
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

type Cell = string | number | null;
export type Row = Record<string, Cell>;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  createdAt: string;
  app: 'NutriChat';
  tables: Record<BackupTable, Row[]>;
  /** File name → base64 JPEG, when photos were included. */
  photos?: Record<string, string>;
}

export interface BackupSummary {
  createdAt: string;
  foods: number;
  days: number;
  favourites: number;
  weights: number;
  photos: number;
}

export async function dumpTables(): Promise<Record<BackupTable, Row[]>> {
  const db = await getDb();
  const out = {} as Record<BackupTable, Row[]>;
  for (const t of BACKUP_TABLES) {
    out[t] = await db.getAllAsync<Row>(`SELECT * FROM ${t}`);
  }
  return out;
}

export async function createBackup(photos?: Record<string, string>): Promise<Backup> {
  const db = await getDb();
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: await getSchemaVersion(db),
    createdAt: new Date().toISOString(),
    app: 'NutriChat',
    tables: await dumpTables(),
    ...(photos && Object.keys(photos).length ? { photos } : {}),
  };
}

export function summarize(b: Backup): BackupSummary {
  const foods = b.tables.food_entries ?? [];
  return {
    createdAt: b.createdAt,
    foods: foods.length,
    days: new Set(foods.map((f) => String(f.date))).size,
    favourites: (b.tables.favourites ?? []).length,
    weights: (b.tables.weight_entries ?? []).length,
    photos: Object.keys(b.photos ?? {}).length,
  };
}

/** "30 Nov 2026" for when a backup was made. */
export const backupDateLabel = (iso: string) =>
  fromDateKey(toDateKey(new Date(iso))).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** One line describing what a backup holds. */
export const describeBackup = (s: BackupSummary) =>
  `${s.foods} food entries over ${s.days} day${s.days === 1 ? '' : 's'}, ${s.favourites} favourites, ${s.weights} weigh-ins${s.photos ? `, ${s.photos} photos` : ''}`;

/** Parses and checks a backup file. Throws an Error with a user-facing message. */
export function parseBackup(text: string, currentSchemaVersion: number): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This file is not a NutriChat backup.');
  }
  const b = raw as Partial<Backup>;
  if (!b || b.format !== BACKUP_FORMAT || typeof b.tables !== 'object' || !b.tables) {
    throw new Error('This file is not a NutriChat backup.');
  }
  if (typeof b.schemaVersion !== 'number' || b.schemaVersion > currentSchemaVersion) {
    throw new Error('This backup is from a newer version of NutriChat. Update the app first.');
  }
  for (const t of BACKUP_TABLES) {
    const rows = (b.tables as Record<string, unknown>)[t];
    if (rows !== undefined && !Array.isArray(rows)) throw new Error('The backup file is damaged.');
  }
  return b as Backup;
}

/** Just the file name of a stored photo URI (folders differ between phones). */
export const photoFileName = (uri: string): string => uri.split('/').pop() ?? uri;

/**
 * Photo paths in a backup point to the old phone's folder. Point them at this phone's photo
 * folder if the photo was restored, otherwise drop them (the entry stays, without a picture).
 */
export function remapPhotoUri(
  uri: Cell,
  restored: ReadonlySet<string>,
  photoDirUri: string,
): string | null {
  if (typeof uri !== 'string' || !uri) return null;
  const name = photoFileName(uri);
  if (!restored.has(name)) return null;
  return `${photoDirUri.replace(/\/$/, '')}/${name}`;
}

/**
 * Replaces ALL data with the backup, in one transaction (all or nothing).
 * Columns are matched against this database's schema, so an older backup still restores.
 */
export async function restoreTables(
  b: Backup,
  opts: { restoredPhotos: ReadonlySet<string>; photoDirUri: string },
): Promise<void> {
  const db = await getDb();
  const columns = new Map<string, Set<string>>();
  for (const t of BACKUP_TABLES) {
    const info = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`);
    columns.set(t, new Set(info.map((c) => c.name)));
  }

  await db.withTransactionAsync(async () => {
    for (const t of [...BACKUP_TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
    for (const t of BACKUP_TABLES) {
      const allowed = columns.get(t)!;
      for (const row of b.tables[t] ?? []) {
        const r: Row = { ...row };
        if ('photo_uri' in r)
          r.photo_uri = remapPhotoUri(r.photo_uri, opts.restoredPhotos, opts.photoDirUri);
        if (t === 'chat_messages' && typeof r.parsed_json === 'string') {
          r.parsed_json = remapPayloadPhoto(r.parsed_json, opts.restoredPhotos, opts.photoDirUri);
        }
        const cols = Object.keys(r).filter((c) => allowed.has(c));
        if (cols.length === 0) continue;
        await db.runAsync(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          ...cols.map((c) => r[c] ?? null),
        );
      }
    }
  });
}

/** The chat card payload also remembers its photo path. */
function remapPayloadPhoto(json: string, restored: ReadonlySet<string>, dir: string): string {
  try {
    const p = JSON.parse(json) as { photoUri?: string | null };
    if (!p || typeof p !== 'object' || !('photoUri' in p)) return json;
    p.photoUri = remapPhotoUri(p.photoUri ?? null, restored, dir);
    return JSON.stringify(p);
  } catch {
    return json;
  }
}

/** Wipes every table (Settings → Delete all my data). */
export async function wipeAllTables(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const t of [...BACKUP_TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
  });
}
