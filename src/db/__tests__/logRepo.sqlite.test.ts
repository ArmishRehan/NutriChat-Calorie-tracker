/**
 * @jest-environment node
 */
import { createNodeDb } from '@/db/testing/nodeSqlite';

const mockDb = createNodeDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

/* eslint-disable import/first */
import { runMigrations } from '@/db/migrate';
import { migrations } from '@/db/migrations';
import { deleteEntriesForMessage, getDailyTotals, saveCard } from '@/db/logRepo';
import { cardFromAnalysis } from '@/features/log/draft';
import type { AnalysisResponse } from '@/ai/schema';
/* eslint-enable import/first */

const ai: AnalysisResponse = {
  intent: 'log_food',
  meal_type: 'breakfast',
  replaces_draft: false,
  food_items: [
    {
      name: 'Coffee with milk',
      quantity: 1,
      unit: 'cup',
      estimated_grams: 240,
      calories: 120,
      protein_g: 4,
      carbs_g: 12,
      fat_g: 6,
      fiber_g: null,
      sugar_g: 10,
      sodium_mg: null,
      confidence: 'high',
      assumptions: 'full-cream milk, 2 tsp sugar',
    },
  ],
  exercise_items: [],
  weight_kg: 80,
  water_ml: 500,
  clarifying_question: null,
  reply_text: 'ok',
};

beforeAll(async () => {
  await runMigrations(mockDb as never, migrations);
});

describe('saving a card on real SQLite', () => {
  it('adds to the day totals, and Delete takes it away again', async () => {
    const date = '2026-11-28';
    expect((await getDailyTotals(date)).kcalIn).toBe(0);
    await saveCard(cardFromAnalysis(ai), { date, source: 'ai_text', chatMessageId: 7 });
    const t = await getDailyTotals(date);
    expect(t.kcalIn).toBe(120);
    expect(t.waterMl).toBe(500);
    await deleteEntriesForMessage(7);
    expect((await getDailyTotals(date)).kcalIn).toBe(0);
    expect((await getDailyTotals(date)).waterMl).toBe(0);
  });
});
