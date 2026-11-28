import type { MealType } from '@/ai/schema';
import { getDb } from '@/db/client';
import type { DraftFood } from '@/features/log/draft';
import { nowIso } from '@/utils/date';

export type FavouriteKind = 'item' | 'meal';

/** A nutrient line stored with a favourite (totals for its quantity, like a card item). */
export interface FavouriteItem {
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
}

export interface Favourite {
  id: number;
  name: string;
  kind: FavouriteKind;
  mealType: MealType | null;
  useCount: number;
  lastUsedAt: string | null;
  items: FavouriteItem[];
  kcal: number;
}

type Row = Record<string, string | number | null>;
const num = (v: string | number | null | undefined): number | null =>
  v === null || v === undefined ? null : Number(v);

function itemFromRow(r: Row): FavouriteItem {
  return {
    name: String(r.name),
    quantity: Number(r.quantity),
    unit: String(r.unit),
    grams: num(r.grams),
    kcal: Number(r.kcal),
    proteinG: Number(r.protein_g),
    carbsG: Number(r.carbs_g),
    fatG: Number(r.fat_g),
    fiberG: num(r.fiber_g),
    sugarG: num(r.sugar_g),
    sodiumMg: num(r.sodium_mg),
  };
}

export function toFavouriteItem(f: DraftFood): FavouriteItem {
  return {
    name: f.name.trim() || 'Food',
    quantity: f.quantity,
    unit: f.unit,
    grams: f.grams,
    kcal: f.kcal,
    proteinG: f.proteinG,
    carbsG: f.carbsG,
    fatG: f.fatG,
    fiberG: f.fiberG,
    sugarG: f.sugarG,
    sodiumMg: f.sodiumMg,
  };
}

/** Most used first, then most recently used, then newest. */
export async function listFavourites(): Promise<Favourite[]> {
  const db = await getDb();
  const favs = await db.getAllAsync<Row>(
    `SELECT * FROM favourites
     ORDER BY use_count DESC, COALESCE(last_used_at, created_at) DESC, id DESC`,
  );
  const items = await db.getAllAsync<Row>(
    'SELECT * FROM favourite_items ORDER BY favourite_id, position, id',
  );
  const byFav = new Map<number, FavouriteItem[]>();
  for (const r of items) {
    const id = Number(r.favourite_id);
    byFav.set(id, [...(byFav.get(id) ?? []), itemFromRow(r)]);
  }
  return favs.map((f) => {
    const its = byFav.get(Number(f.id)) ?? [];
    return {
      id: Number(f.id),
      name: String(f.name),
      kind: f.kind as FavouriteKind,
      mealType: (f.meal_type as MealType | null) ?? null,
      useCount: Number(f.use_count),
      lastUsedAt: f.last_used_at === null ? null : String(f.last_used_at),
      items: its,
      kcal: Math.round(its.reduce((a, i) => a + i.kcal, 0)),
    };
  });
}

export interface FavouriteInput {
  name: string;
  mealType: MealType | null;
  items: FavouriteItem[];
}

export async function createFavourite(fav: FavouriteInput): Promise<number> {
  if (fav.items.length === 0) throw new Error('A favourite needs at least one item.');
  const db = await getDb();
  let id = 0;
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      'INSERT INTO favourites (name, kind, meal_type, created_at) VALUES (?, ?, ?, ?)',
      fav.name.trim() || fav.items[0]!.name,
      fav.items.length === 1 ? 'item' : 'meal',
      fav.mealType,
      nowIso(),
    );
    id = res.lastInsertRowId;
    await insertItems(db, id, fav.items);
  });
  return id;
}

/** Replaces a favourite's name, meal and items (keeps its usage count). */
export async function updateFavourite(id: number, fav: FavouriteInput): Promise<void> {
  if (fav.items.length === 0) throw new Error('A favourite needs at least one item.');
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE favourites SET name = ?, kind = ?, meal_type = ? WHERE id = ?',
      fav.name.trim() || fav.items[0]!.name,
      fav.items.length === 1 ? 'item' : 'meal',
      fav.mealType,
      id,
    );
    await db.runAsync('DELETE FROM favourite_items WHERE favourite_id = ?', id);
    await insertItems(db, id, fav.items);
  });
}

async function insertItems(
  db: Awaited<ReturnType<typeof getDb>>,
  id: number,
  items: FavouriteItem[],
): Promise<void> {
  for (const [i, it] of items.entries()) {
    await db.runAsync(
      `INSERT INTO favourite_items (favourite_id, position, name, quantity, unit, grams, kcal,
           protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      i,
      it.name,
      it.quantity,
      it.unit,
      it.grams,
      it.kcal,
      it.proteinG,
      it.carbsG,
      it.fatG,
      it.fiberG,
      it.sugarG,
      it.sodiumMg,
    );
  }
}

export async function renameFavourite(id: number, name: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE favourites SET name = ? WHERE id = ?', name.trim(), id);
}

export async function deleteFavourite(id: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    // Explicit, so it also works where foreign keys are off.
    await db.runAsync('DELETE FROM favourite_items WHERE favourite_id = ?', id);
    await db.runAsync('DELETE FROM favourites WHERE id = ?', id);
  });
}

export async function markFavouriteUsed(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE favourites SET use_count = use_count + 1, last_used_at = ? WHERE id = ?',
    nowIso(),
    id,
  );
}

export interface RecentFood extends FavouriteItem {
  /** The meal it was last logged in. */
  mealType: MealType;
  /** How many times it was logged in the window. */
  timesLogged: number;
  lastLoggedOn: string;
}

/**
 * Foods logged most often recently (by name, case-insensitive), with the values from the latest
 * time each was logged. Used for the Recents list and quick chips.
 */
export async function listRecentFoods(sinceDate: string, limit = 12): Promise<RecentFood[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    `SELECT f.*, g.n AS times_logged
     FROM food_entries f
     JOIN (
       SELECT LOWER(TRIM(name)) AS k, COUNT(*) AS n, MAX(id) AS last_id
       FROM food_entries WHERE date >= ?
       GROUP BY LOWER(TRIM(name))
     ) g ON f.id = g.last_id
     ORDER BY g.n DESC, f.date DESC, f.id DESC
     LIMIT ?`,
    sinceDate,
    limit,
  );
  return rows.map((r) => ({
    ...itemFromRow(r),
    mealType: r.meal_type as MealType,
    timesLogged: Number(r.times_logged),
    lastLoggedOn: String(r.date),
  }));
}
