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

// ---------------------------------------------------------------------------------------------
// Day view (Today tab): list, edit, delete and restore individual entries.

export interface FoodEntry {
  id: number;
  date: DateKey;
  mealType: MealType;
  name: string;
  quantity: number;
  unit: string;
  grams: number | null;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
  confidence: 'high' | 'medium' | 'low' | null;
  assumptions: string | null;
  chatMessageId: number | null;
}

export interface ExerciseEntry {
  id: number;
  date: DateKey;
  name: string;
  durationMin: number | null;
  intensity: 'low' | 'moderate' | 'high' | null;
  kcalBurned: number;
  confidence: 'high' | 'medium' | 'low' | null;
  chatMessageId: number | null;
}

export interface WaterEntry {
  id: number;
  ml: number;
  createdAt: string;
  chatMessageId: number | null;
}

export interface WeightEntry {
  id: number;
  weightKg: number;
  chatMessageId: number | null;
}

export interface DayEntries {
  foods: FoodEntry[];
  exercises: ExerciseEntry[];
  water: WaterEntry[];
  weight: WeightEntry | null;
}

export type EntryTable = 'food_entries' | 'exercise_entries' | 'water_entries' | 'weight_entries';

/** A raw DB row, kept so a deleted entry can be put back exactly (Undo). */
export type RawRow = Record<string, string | number | null>;

const numOrNull = (v: string | number | null | undefined): number | null =>
  v === null || v === undefined ? null : Number(v);

const foodFromRow = (r: RawRow): FoodEntry => ({
  id: Number(r.id),
  date: String(r.date),
  mealType: r.meal_type as MealType,
  name: String(r.name),
  quantity: Number(r.quantity),
  unit: String(r.unit),
  grams: numOrNull(r.grams),
  kcal: Number(r.kcal),
  proteinG: Number(r.protein_g),
  carbsG: Number(r.carbs_g),
  fatG: Number(r.fat_g),
  fiberG: numOrNull(r.fiber_g),
  sugarG: numOrNull(r.sugar_g),
  sodiumMg: numOrNull(r.sodium_mg),
  confidence: (r.confidence as FoodEntry['confidence']) ?? null,
  assumptions: r.assumptions === null || r.assumptions === undefined ? null : String(r.assumptions),
  chatMessageId: numOrNull(r.chat_message_id),
});

const exerciseFromRow = (r: RawRow): ExerciseEntry => ({
  id: Number(r.id),
  date: String(r.date),
  name: String(r.name),
  durationMin: numOrNull(r.duration_min),
  intensity: (r.intensity as ExerciseEntry['intensity']) ?? null,
  kcalBurned: Number(r.kcal_burned),
  confidence: (r.confidence as ExerciseEntry['confidence']) ?? null,
  chatMessageId: numOrNull(r.chat_message_id),
});

export async function listDayEntries(date: DateKey): Promise<DayEntries> {
  const db = await getDb();
  const [foods, exercises, water, weights] = await Promise.all([
    db.getAllAsync<RawRow>('SELECT * FROM food_entries WHERE date = ? ORDER BY id', date),
    db.getAllAsync<RawRow>('SELECT * FROM exercise_entries WHERE date = ? ORDER BY id', date),
    db.getAllAsync<RawRow>('SELECT * FROM water_entries WHERE date = ? ORDER BY id', date),
    db.getAllAsync<RawRow>('SELECT * FROM weight_entries WHERE date = ? ORDER BY id', date),
  ]);
  const lastWeight = weights[weights.length - 1];
  return {
    foods: foods.map(foodFromRow),
    exercises: exercises.map(exerciseFromRow),
    water: water.map((r) => ({
      id: Number(r.id),
      ml: Number(r.ml),
      createdAt: String(r.created_at),
      chatMessageId: numOrNull(r.chat_message_id),
    })),
    weight: lastWeight
      ? {
          id: Number(lastWeight.id),
          weightKg: Number(lastWeight.weight_kg),
          chatMessageId: numOrNull(lastWeight.chat_message_id),
        }
      : null,
  };
}

export async function updateFoodEntry(
  id: number,
  f: Omit<FoodEntry, 'id' | 'date' | 'chatMessageId'>,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE food_entries SET meal_type = ?, name = ?, quantity = ?, unit = ?, grams = ?, kcal = ?,
       protein_g = ?, carbs_g = ?, fat_g = ?, fiber_g = ?, sugar_g = ?, sodium_mg = ?,
       confidence = ?, assumptions = ?, updated_at = ?
     WHERE id = ?`,
    f.mealType,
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
    f.confidence,
    f.assumptions,
    nowIso(),
    id,
  );
}

export async function updateExerciseEntry(
  id: number,
  e: Pick<ExerciseEntry, 'name' | 'durationMin' | 'kcalBurned'>,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE exercise_entries SET name = ?, duration_min = ?, kcal_burned = ?, updated_at = ? WHERE id = ?',
    e.name.trim() || 'Exercise',
    e.durationMin,
    e.kcalBurned,
    nowIso(),
    id,
  );
}

const TABLES: readonly EntryTable[] = [
  'food_entries',
  'exercise_entries',
  'water_entries',
  'weight_entries',
];

/** Deletes one entry and returns its row so it can be put back by `restoreEntry` (Undo). */
export async function deleteEntry(table: EntryTable, id: number): Promise<RawRow | null> {
  if (!TABLES.includes(table)) throw new Error(`Unknown table ${table}`);
  const db = await getDb();
  const row = await db.getFirstAsync<RawRow>(`SELECT * FROM ${table} WHERE id = ?`, id);
  await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, id);
  return row;
}

/** Puts a deleted row back exactly as it was (same id). */
export async function restoreEntry(table: EntryTable, row: RawRow): Promise<void> {
  if (!TABLES.includes(table)) throw new Error(`Unknown table ${table}`);
  const db = await getDb();
  const cols = Object.keys(row).filter((c) => /^[a-z_]+$/.test(c));
  await db.runAsync(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    ...cols.map((c) => row[c] ?? null),
  );
}

export async function addWaterEntry(date: DateKey, ml: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO water_entries (date, ml, created_at) VALUES (?, ?, ?)',
    date,
    ml,
    nowIso(),
  );
}

/** Everything still logged from one chat card, to keep the card in step with Today edits. */
export async function cardPartsForMessage(chatMessageId: number): Promise<{
  foods: FoodEntry[];
  exercises: ExerciseEntry[];
  waterMl: number | null;
  weightKg: number | null;
}> {
  const db = await getDb();
  const [foods, exercises, water, weight] = await Promise.all([
    db.getAllAsync<RawRow>(
      'SELECT * FROM food_entries WHERE chat_message_id = ? ORDER BY id',
      chatMessageId,
    ),
    db.getAllAsync<RawRow>(
      'SELECT * FROM exercise_entries WHERE chat_message_id = ? ORDER BY id',
      chatMessageId,
    ),
    db.getFirstAsync<{ ml: number | null }>(
      'SELECT SUM(ml) AS ml FROM water_entries WHERE chat_message_id = ?',
      chatMessageId,
    ),
    db.getFirstAsync<{ kg: number | null }>(
      'SELECT weight_kg AS kg FROM weight_entries WHERE chat_message_id = ? ORDER BY id DESC LIMIT 1',
      chatMessageId,
    ),
  ]);
  return {
    foods: foods.map(foodFromRow),
    exercises: exercises.map(exerciseFromRow),
    waterMl: water?.ml ?? null,
    weightKg: weight?.kg ?? null,
  };
}
