import type { MealType } from '@/ai/schema';
import { getDb } from '@/db/client';
import type { DraftCard } from '@/features/log/draft';
import { nowIso, type DateKey } from '@/utils/date';

export type FoodSource = 'ai_text' | 'ai_photo' | 'favourite' | 'manual';

export interface DailyTotals {
  kcalIn: number;
  kcalOut: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterMl: number;
}

/**
 * Writes every part of a confirmed card (foods, exercise, weight, water) in one transaction.
 * `chatMessageId` links entries to the chat card they came from.
 */
export async function saveCard(
  card: DraftCard,
  opts: {
    date: DateKey;
    source: FoodSource;
    chatMessageId?: number | null;
    photoUri?: string | null;
  },
): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    for (const f of card.foods) {
      await db.runAsync(
        `INSERT INTO food_entries (date, meal_type, name, quantity, unit, grams, kcal, protein_g,
           carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, source, confidence, assumptions, photo_uri,
           chat_message_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        opts.date,
        card.mealType,
        f.name.trim() || 'Food',
        f.quantity,
        f.unit,
        f.grams,
        f.kcal,
        f.proteinG,
        f.carbsG,
        f.fatG,
        f.fiberG,
        f.sugarG,
        f.sodiumMg,
        opts.source,
        f.confidence,
        f.assumptions,
        opts.photoUri ?? null,
        opts.chatMessageId ?? null,
        now,
        now,
      );
    }
    for (const e of card.exercises) {
      await db.runAsync(
        `INSERT INTO exercise_entries (date, name, duration_min, intensity, kcal_burned, source,
           confidence, chat_message_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        opts.date,
        e.name.trim() || 'Exercise',
        e.durationMin,
        e.intensity,
        e.kcalBurned,
        opts.source === 'manual' ? 'manual' : 'ai_text',
        e.confidence,
        opts.chatMessageId ?? null,
        now,
        now,
      );
    }
    if (card.weightKg !== null) {
      await db.runAsync(
        'INSERT INTO weight_entries (date, weight_kg, chat_message_id, created_at) VALUES (?, ?, ?, ?)',
        opts.date,
        card.weightKg,
        opts.chatMessageId ?? null,
        now,
      );
    }
    if (card.waterMl !== null && card.waterMl > 0) {
      await db.runAsync(
        'INSERT INTO water_entries (date, ml, chat_message_id, created_at) VALUES (?, ?, ?, ?)',
        opts.date,
        card.waterMl,
        opts.chatMessageId ?? null,
        now,
      );
    }
  });
}

/** Removes everything a chat card saved (used by "Edit" and "Delete" on a saved card). */
export async function deleteEntriesForMessage(chatMessageId: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const table of ['food_entries', 'exercise_entries', 'weight_entries', 'water_entries']) {
      await db.runAsync(`DELETE FROM ${table} WHERE chat_message_id = ?`, chatMessageId);
    }
  });
}

export async function getDailyTotals(date: DateKey): Promise<DailyTotals> {
  const db = await getDb();
  const food = await db.getFirstAsync<{
    kcal: number | null;
    p: number | null;
    c: number | null;
    f: number | null;
    fib: number | null;
  }>(
    `SELECT SUM(kcal) AS kcal, SUM(protein_g) AS p, SUM(carbs_g) AS c, SUM(fat_g) AS f,
            SUM(COALESCE(fiber_g, 0)) AS fib
     FROM food_entries WHERE date = ?`,
    date,
  );
  const ex = await db.getFirstAsync<{ kcal: number | null }>(
    'SELECT SUM(kcal_burned) AS kcal FROM exercise_entries WHERE date = ?',
    date,
  );
  const water = await db.getFirstAsync<{ ml: number | null }>(
    'SELECT SUM(ml) AS ml FROM water_entries WHERE date = ?',
    date,
  );
  return totalsFromRows(food, ex, water);
}

/** Pure part of getDailyTotals (SUM over no rows is NULL → 0), exported for tests. */
export function totalsFromRows(
  food: {
    kcal: number | null;
    p: number | null;
    c: number | null;
    f: number | null;
    fib: number | null;
  } | null,
  ex: { kcal: number | null } | null,
  water: { ml: number | null } | null,
): DailyTotals {
  const r0 = (n: number | null | undefined) => Math.round(n ?? 0);
  const r1 = (n: number | null | undefined) => Math.round((n ?? 0) * 10) / 10;
  return {
    kcalIn: r0(food?.kcal),
    kcalOut: r0(ex?.kcal),
    proteinG: r1(food?.p),
    carbsG: r1(food?.c),
    fatG: r1(food?.f),
    fiberG: r1(food?.fib),
    waterMl: r0(water?.ml),
  };
}

export type { MealType };
