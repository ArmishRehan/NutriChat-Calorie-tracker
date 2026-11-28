import type { MealType } from '@/ai/schema';
import type { ExerciseEntry, FoodEntry } from '@/db/logRepo';
import type { DraftCard, DraftExercise, DraftFood } from '@/features/log/draft';

export const MEAL_ORDER: readonly MealType[] = ['breakfast', 'lunch', 'snack', 'dinner'];

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

/** A saved food entry in the shape the shared FoodEditor edits. */
export function foodEntryToDraft(e: FoodEntry): DraftFood {
  return {
    id: `entry-${e.id}`,
    name: e.name,
    quantity: e.quantity,
    unit: e.unit,
    grams: e.grams,
    kcal: e.kcal,
    proteinG: e.proteinG,
    carbsG: e.carbsG,
    fatG: e.fatG,
    fiberG: e.fiberG,
    sugarG: e.sugarG,
    sodiumMg: e.sodiumMg,
    confidence: e.confidence,
    assumptions: e.assumptions,
  };
}

export function exerciseEntryToDraft(e: ExerciseEntry): DraftExercise {
  return {
    id: `entry-${e.id}`,
    name: e.name,
    durationMin: e.durationMin,
    intensity: e.intensity,
    kcalBurned: e.kcalBurned,
    confidence: e.confidence,
  };
}

/** Rebuilds a chat card from what is still logged, so the chat matches the Today tab. */
export function cardFromEntries(
  parts: {
    foods: FoodEntry[];
    exercises: ExerciseEntry[];
    waterMl: number | null;
    weightKg: number | null;
  },
  fallbackMeal: MealType,
): DraftCard {
  return {
    mealType: parts.foods[0]?.mealType ?? fallbackMeal,
    foods: parts.foods.map(foodEntryToDraft),
    exercises: parts.exercises.map(exerciseEntryToDraft),
    weightKg: parts.weightKg,
    waterMl: parts.waterMl,
  };
}

export interface DaySummary {
  kcal: number;
  byMeal: Record<MealType, { kcal: number; items: FoodEntry[] }>;
}

/** Groups a day's food by meal, in display order, with per-meal calories. */
export function groupByMeal(foods: FoodEntry[]): DaySummary {
  const byMeal = {
    breakfast: { kcal: 0, items: [] as FoodEntry[] },
    lunch: { kcal: 0, items: [] as FoodEntry[] },
    snack: { kcal: 0, items: [] as FoodEntry[] },
    dinner: { kcal: 0, items: [] as FoodEntry[] },
  };
  let kcal = 0;
  for (const f of foods) {
    const g = byMeal[f.mealType] ?? byMeal.snack;
    g.items.push(f);
    g.kcal += f.kcal;
    kcal += f.kcal;
  }
  for (const k of MEAL_ORDER) byMeal[k].kcal = Math.round(byMeal[k].kcal);
  return { kcal: Math.round(kcal), byMeal };
}
