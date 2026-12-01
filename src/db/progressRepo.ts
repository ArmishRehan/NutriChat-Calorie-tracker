import { getDb } from '@/db/client';
import { nowIso, type DateKey } from '@/utils/date';

/** Totals for one day that has anything logged. Days with nothing are simply absent. */
export interface DayTotalsRow {
  date: DateKey;
  kcalIn: number;
  kcalOut: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterMl: number;
  foodCount: number;
}

export interface GoalRow {
  effectiveDate: DateKey;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
}

export interface WeightPoint {
  date: DateKey;
  weightKg: number;
}

type Row = Record<string, string | number | null>;
const n = (v: string | number | null | undefined) => Number(v ?? 0);

/** Per-day totals between two dates (inclusive), in one query per table. */
export async function listDayTotals(from: DateKey, to: DateKey): Promise<DayTotalsRow[]> {
  const db = await getDb();
  const [food, ex, water] = await Promise.all([
    db.getAllAsync<Row>(
      `SELECT date, SUM(kcal) AS kcal, SUM(protein_g) AS p, SUM(carbs_g) AS c, SUM(fat_g) AS f, SUM(COALESCE(fiber_g, 0)) AS fib,
              COUNT(*) AS cnt
       FROM food_entries WHERE date BETWEEN ? AND ? GROUP BY date`,
      from,
      to,
    ),
    db.getAllAsync<Row>(
      `SELECT date, SUM(kcal_burned) AS kcal FROM exercise_entries
       WHERE date BETWEEN ? AND ? GROUP BY date`,
      from,
      to,
    ),
    db.getAllAsync<Row>(
      'SELECT date, SUM(ml) AS ml FROM water_entries WHERE date BETWEEN ? AND ? GROUP BY date',
      from,
      to,
    ),
  ]);
  const byDate = new Map<string, DayTotalsRow>();
  const get = (date: string): DayTotalsRow => {
    let d = byDate.get(date);
    if (!d) {
      d = {
        date,
        kcalIn: 0,
        kcalOut: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: 0,
        waterMl: 0,
        foodCount: 0,
      };
      byDate.set(date, d);
    }
    return d;
  };
  for (const r of food) {
    const d = get(String(r.date));
    d.kcalIn = Math.round(n(r.kcal));
    d.proteinG = n(r.p);
    d.carbsG = n(r.c);
    d.fatG = n(r.f);
    d.fiberG = n(r.fib);
    d.foodCount = n(r.cnt);
  }
  for (const r of ex) get(String(r.date)).kcalOut = Math.round(n(r.kcal));
  for (const r of water) get(String(r.date)).waterMl = Math.round(n(r.ml));
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Every goals row, oldest first (a goal applies from its effective date onwards). */
export async function listGoals(): Promise<GoalRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM goals ORDER BY effective_date ASC, id ASC');
  return rows.map((r) => ({
    effectiveDate: String(r.effective_date),
    kcal: n(r.kcal),
    proteinG: n(r.protein_g),
    carbsG: n(r.carbs_g),
    fatG: n(r.fat_g),
    waterMl: n(r.water_ml),
  }));
}

/** The last weigh-in of each day in the range, oldest first. */
export async function listWeights(from: DateKey, to: DateKey): Promise<WeightPoint[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    `SELECT w.date, w.weight_kg FROM weight_entries w
     JOIN (SELECT date, MAX(id) AS id FROM weight_entries WHERE date BETWEEN ? AND ? GROUP BY date) l
       ON w.id = l.id
     ORDER BY w.date`,
    from,
    to,
  );
  return rows.map((r) => ({ date: String(r.date), weightKg: n(r.weight_kg) }));
}

/** A weigh-in typed on the Progress tab (not from a chat card). */
export async function addWeight(date: DateKey, weightKg: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO weight_entries (date, weight_kg, created_at) VALUES (?, ?, ?)',
    date,
    weightKg,
    nowIso(),
  );
}
