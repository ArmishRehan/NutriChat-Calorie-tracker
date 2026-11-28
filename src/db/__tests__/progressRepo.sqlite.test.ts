/**
 * @jest-environment node
 */
import { createNodeDb } from '@/db/testing/nodeSqlite';

const mockDb = createNodeDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

/* eslint-disable import/first */
import { saveCard } from '@/db/logRepo';
import { runMigrations } from '@/db/migrate';
import { migrations } from '@/db/migrations';
import { addWeight, listDayTotals, listWeights } from '@/db/progressRepo';
import { blankFood } from '@/features/log/draft';
/* eslint-enable import/first */

beforeAll(async () => {
  await runMigrations(mockDb as never, migrations);
});

it('totals per day in one pass, and the last weigh-in of each day', async () => {
  const food = (kcal: number) => ({ ...blankFood(), name: 'x', kcal, proteinG: 10 });
  await saveCard(
    {
      mealType: 'lunch',
      foods: [food(500), food(300)],
      exercises: [],
      weightKg: null,
      waterMl: 500,
    },
    { date: '2026-11-26', source: 'manual' },
  );
  await saveCard(
    {
      mealType: 'dinner',
      foods: [food(700)],
      exercises: [
        {
          id: 'e',
          name: 'walk',
          durationMin: 30,
          intensity: null,
          kcalBurned: 150,
          confidence: null,
        },
      ],
      weightKg: null,
      waterMl: null,
    },
    { date: '2026-11-27', source: 'manual' },
  );
  await saveCard(
    { mealType: 'dinner', foods: [food(999)], exercises: [], weightKg: null, waterMl: null },
    { date: '2026-12-05', source: 'manual' },
  );

  const rows = await listDayTotals('2026-11-26', '2026-11-30');
  expect(rows).toEqual([
    expect.objectContaining({
      date: '2026-11-26',
      kcalIn: 800,
      proteinG: 20,
      waterMl: 500,
      foodCount: 2,
    }),
    expect.objectContaining({ date: '2026-11-27', kcalIn: 700, kcalOut: 150, foodCount: 1 }),
  ]);

  await addWeight('2026-11-26', 82.4);
  await addWeight('2026-11-26', 82.1); // corrected later the same day
  await addWeight('2026-11-28', 81.9);
  expect(await listWeights('2026-11-20', '2026-11-30')).toEqual([
    { date: '2026-11-26', weightKg: 82.1 },
    { date: '2026-11-28', weightKg: 81.9 },
  ]);
});
