import { getDb } from '@/db/client';
import type { NutritionTargets, Profile } from '@/features/profile/types';
import { nowIso, toDateKey, type DateKey } from '@/utils/date';

interface ProfileRow {
  name: string;
  sex: Profile['sex'];
  date_of_birth: string;
  height_cm: number;
  activity_level: Profile['activityLevel'];
  goal: Profile['goal'];
  target_rate_kg_per_week: number;
  target_weight_kg: number | null;
}

export async function getProfile(): Promise<Profile | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<ProfileRow>('SELECT * FROM profile WHERE id = 1');
  if (!r) return null;
  return {
    name: r.name,
    sex: r.sex,
    dateOfBirth: r.date_of_birth,
    heightCm: r.height_cm,
    activityLevel: r.activity_level,
    goal: r.goal,
    targetRateKgPerWeek: r.target_rate_kg_per_week,
    targetWeightKg: r.target_weight_kg,
  };
}

interface GoalRow {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  water_ml: number;
}

/** The targets in effect on `date` (latest row with effective_date <= date). */
export async function getTargetsFor(date = toDateKey()): Promise<NutritionTargets | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<GoalRow>(
    'SELECT * FROM goals WHERE effective_date <= ? ORDER BY effective_date DESC, id DESC LIMIT 1',
    date,
  );
  if (!r) return null;
  return {
    kcal: r.kcal,
    proteinG: r.protein_g,
    carbsG: r.carbs_g,
    fatG: r.fat_g,
    waterMl: r.water_ml,
  };
}

export async function getLatestWeightKg(onOrBefore = toDateKey()): Promise<number | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ weight_kg: number }>(
    'SELECT weight_kg FROM weight_entries WHERE date <= ? ORDER BY date DESC, id DESC LIMIT 1',
    onOrBefore,
  );
  return r?.weight_kg ?? null;
}

/**
 * Saves profile + targets (+ a weight entry if the weight changed) atomically.
 * Goals are append-only history: past days keep the targets that applied then.
 */
export async function saveProfileAndTargets(
  profile: Profile,
  targets: NutritionTargets,
  currentWeightKg: number,
  /** The user's current log day (honours "New day starts at"), so the new goal applies now. */
  today: DateKey = toDateKey(),
): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  const previousWeight = await getLatestWeightKg(today);

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO profile (id, name, sex, date_of_birth, height_cm, activity_level, goal,
         target_rate_kg_per_week, target_weight_kg, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, sex = excluded.sex, date_of_birth = excluded.date_of_birth,
         height_cm = excluded.height_cm, activity_level = excluded.activity_level,
         goal = excluded.goal, target_rate_kg_per_week = excluded.target_rate_kg_per_week,
         target_weight_kg = excluded.target_weight_kg, updated_at = excluded.updated_at`,
      profile.name,
      profile.sex,
      profile.dateOfBirth,
      profile.heightCm,
      profile.activityLevel,
      profile.goal,
      profile.targetRateKgPerWeek,
      profile.targetWeightKg,
      now,
    );

    // Same-day edits replace today's goal row instead of piling up history.
    await db.runAsync('DELETE FROM goals WHERE effective_date = ?', today);
    await db.runAsync(
      `INSERT INTO goals (effective_date, kcal, protein_g, carbs_g, fat_g, water_ml, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      today,
      targets.kcal,
      targets.proteinG,
      targets.carbsG,
      targets.fatG,
      targets.waterMl,
      now,
    );

    if (previousWeight === null || Math.abs(previousWeight - currentWeightKg) >= 0.05) {
      await db.runAsync(
        'INSERT INTO weight_entries (date, weight_kg, created_at) VALUES (?, ?, ?)',
        today,
        currentWeightKg,
        now,
      );
    }
  });
}
