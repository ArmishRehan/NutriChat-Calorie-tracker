/**
 * @jest-environment node
 */
import { createNodeDb } from '@/db/testing/nodeSqlite';

const mockDb = createNodeDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

/* eslint-disable import/first */
import { createFavourite, listFavourites } from '@/db/favouritesRepo';
import { getDailyTotals, saveCard } from '@/db/logRepo';
import { runMigrations } from '@/db/migrate';
import { migrations } from '@/db/migrations';
import { getAllSettings, setSetting } from '@/db/settingsRepo';
import {
  createBackup,
  parseBackup,
  remapPhotoUri,
  restoreTables,
  summarize,
  wipeAllTables,
} from '@/features/backup/backup';
import { blankFood } from '@/features/log/draft';
/* eslint-enable import/first */

const OLD_DIR = 'file:///data/user/0/old.phone/files/photos';
const NEW_DIR = 'file:///data/user/0/new.phone/files/photos';

beforeAll(async () => {
  await runMigrations(mockDb as never, migrations);
});

it('backup → wipe → restore brings everything back, with photos moved to the new folder', async () => {
  await setSetting('glassMl', 330);
  await saveCard(
    {
      mealType: 'lunch',
      foods: [{ ...blankFood(), name: 'Biryani', kcal: 650 }],
      exercises: [],
      weightKg: 81.5,
      waterMl: 500,
    },
    { date: '2026-11-30', source: 'ai_photo', photoUri: `${OLD_DIR}/meal-1.jpg` },
  );
  await saveCard(
    {
      mealType: 'snack',
      foods: [{ ...blankFood(), name: 'Chai', kcal: 110 }],
      exercises: [],
      weightKg: null,
      waterMl: null,
    },
    { date: '2026-11-30', source: 'ai_photo', photoUri: `${OLD_DIR}/meal-2.jpg` },
  );
  await createFavourite({
    name: 'Usual',
    mealType: 'breakfast',
    items: [{ ...blankFood(), name: 'Paratha', kcal: 290 }],
  });

  const backup = await createBackup();
  const text = JSON.stringify(backup);
  expect(summarize(backup)).toMatchObject({ foods: 2, days: 1, favourites: 1, weights: 1 });

  await wipeAllTables();
  expect((await getDailyTotals('2026-11-30')).kcalIn).toBe(0);

  const parsed = parseBackup(text, migrations.length);
  // Only meal-1 was included in the backup's photos.
  await restoreTables(parsed, { restoredPhotos: new Set(['meal-1.jpg']), photoDirUri: NEW_DIR });

  expect(await getDailyTotals('2026-11-30')).toMatchObject({ kcalIn: 760, waterMl: 500 });
  expect((await listFavourites())[0]!.items[0]!.name).toBe('Paratha');
  expect((await getAllSettings()).glassMl).toBe(330);
  const photos = await mockDb.getAllAsync<{ name: string; photo_uri: string | null }>(
    'SELECT name, photo_uri FROM food_entries ORDER BY id',
  );
  expect(photos).toEqual([
    { name: 'Biryani', photo_uri: `${NEW_DIR}/meal-1.jpg` },
    { name: 'Chai', photo_uri: null }, // photo not in the backup: entry kept, picture dropped
  ]);
});

describe('parseBackup', () => {
  it('rejects files that are not backups, and backups from a newer app', () => {
    expect(() => parseBackup('hello', 2)).toThrow(/not a NutriChat backup/);
    expect(() => parseBackup('{"format":"x"}', 2)).toThrow(/not a NutriChat backup/);
    expect(() =>
      parseBackup(JSON.stringify({ format: 'nutrichat-backup', schemaVersion: 9, tables: {} }), 2),
    ).toThrow(/newer version/);
  });
});

describe('remapPhotoUri', () => {
  it('points restored photos at this phone and drops the rest', () => {
    const restored = new Set(['a.jpg']);
    expect(remapPhotoUri(`${OLD_DIR}/a.jpg`, restored, `${NEW_DIR}/`)).toBe(`${NEW_DIR}/a.jpg`);
    expect(remapPhotoUri(`${OLD_DIR}/b.jpg`, restored, NEW_DIR)).toBeNull();
    expect(remapPhotoUri(null, restored, NEW_DIR)).toBeNull();
  });
});
