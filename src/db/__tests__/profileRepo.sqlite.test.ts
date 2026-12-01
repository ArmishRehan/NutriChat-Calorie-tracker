/**
 * @jest-environment node
 */
import { createNodeDb } from '@/db/testing/nodeSqlite';

const mockDb = createNodeDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

/* eslint-disable import/first */
import { runMigrations } from '@/db/migrate';
import { migrations } from '@/db/migrations';
import { getTargetsFor, saveProfileAndTargets } from '@/db/profileRepo';
import type { Profile } from '@/features/profile/types';
/* eslint-enable import/first */

const profile: Profile = {
  name: 'Test',
  sex: 'female',
  dateOfBirth: '1998-05-01',
  heightCm: 160,
  activityLevel: 'light',
  goal: 'lose',
  targetRateKgPerWeek: 0.5,
  targetWeightKg: 58,
};
const targets = (kcal: number) => ({ kcal, proteinG: 110, carbsG: 170, fatG: 50, waterMl: 2200 });

beforeAll(async () => {
  await runMigrations(mockDb as never, migrations);
});

it('a new goal applies to the app day it was saved on, and past days keep the old one', async () => {
  await saveProfileAndTargets(profile, targets(1800), 65, '2026-11-20');
  // Saved at 01:30 on 1 Dec with "New day starts at 4 AM": the app day is still 30 Nov.
  await saveProfileAndTargets(profile, targets(1600), 65, '2026-11-30');

  expect((await getTargetsFor('2026-11-30'))!.kcal).toBe(1600);
  expect((await getTargetsFor('2026-12-01'))!.kcal).toBe(1600);
  expect((await getTargetsFor('2026-11-29'))!.kcal).toBe(1800);

  // A second edit on the same day replaces that day's goal instead of piling up rows.
  await saveProfileAndTargets(profile, targets(1650), 65, '2026-11-30');
  expect((await getTargetsFor('2026-11-30'))!.kcal).toBe(1650);
  const rows = await mockDb.getAllAsync(
    'SELECT * FROM goals WHERE effective_date = ?',
    '2026-11-30',
  );
  expect(rows).toHaveLength(1);
});
