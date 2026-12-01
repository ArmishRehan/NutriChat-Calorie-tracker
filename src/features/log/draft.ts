import type { AnalysisResponse, Confidence, MealType } from '@/ai/schema';
import { round } from '@/utils/units';

/** An editable food line in a confirmation card. All nutrients are totals for `quantity`. */
export interface DraftFood {
  id: string;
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
  confidence: Confidence | null;
  assumptions: string | null;
}

export interface DraftExercise {
  id: string;
  name: string;
  durationMin: number | null;
  intensity: 'low' | 'moderate' | 'high' | null;
  kcalBurned: number;
  confidence: Confidence | null;
}

export interface DraftCard {
  mealType: MealType;
  foods: DraftFood[];
  exercises: DraftExercise[];
  weightKg: number | null;
  waterMl: number | null;
}

let seq = 0;
export const newId = (): string => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Breakfast before 11:00, lunch until 16:00, snack until 19:00, dinner after. */
export function defaultMealType(at: Date = new Date()): MealType {
  const h = at.getHours();
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 19) return 'snack';
  return 'dinner';
}

/** Sensible display rounding: kcal whole, macros 1 decimal. */
export const roundKcal = (n: number): number => round(n);
export const roundMacro = (n: number): number => round(n, 1);

export function cardFromAnalysis(a: AnalysisResponse, now: Date = new Date()): DraftCard {
  return {
    mealType: a.meal_type ?? defaultMealType(now),
    foods: a.food_items.map((f) => ({
      id: newId(),
      name: f.name,
      quantity: f.quantity,
      unit: f.unit,
      grams: f.estimated_grams,
      kcal: roundKcal(f.calories),
      proteinG: roundMacro(f.protein_g),
      carbsG: roundMacro(f.carbs_g),
      fatG: roundMacro(f.fat_g),
      fiberG: f.fiber_g === null ? null : roundMacro(f.fiber_g),
      sugarG: f.sugar_g === null ? null : roundMacro(f.sugar_g),
      sodiumMg: f.sodium_mg === null ? null : roundKcal(f.sodium_mg),
      confidence: f.confidence,
      assumptions: f.assumptions,
    })),
    exercises: a.exercise_items.map((e) => ({
      id: newId(),
      name: e.name,
      durationMin: e.duration_min,
      intensity: e.intensity,
      kcalBurned: roundKcal(e.calories_burned),
      confidence: e.confidence,
    })),
    weightKg: a.weight_kg === null ? null : round(a.weight_kg, 1),
    waterMl: a.water_ml === null ? null : roundKcal(a.water_ml),
  };
}

export function isCardEmpty(c: DraftCard): boolean {
  return (
    c.foods.length === 0 && c.exercises.length === 0 && c.weightKg === null && c.waterMl === null
  );
}

/** Whether every item is high confidence (for the optional auto-save setting). */
export function isHighConfidence(c: DraftCard): boolean {
  const items = [...c.foods, ...c.exercises];
  return items.length > 0 && items.every((i) => i.confidence === 'high');
}

/**
 * Applies an edit to a food item. Changing `quantity` or `grams` scales all nutrients
 * proportionally (unless `scale` is false); other fields are taken as typed.
 */
export function editFood(
  item: DraftFood,
  patch: Partial<Omit<DraftFood, 'id'>>,
  scale = true,
): DraftFood {
  let factor = 1;
  if (scale && patch.grams != null && item.grams && patch.grams !== item.grams) {
    factor = patch.grams / item.grams;
  } else if (scale && patch.quantity != null && item.quantity && patch.quantity !== item.quantity) {
    factor = patch.quantity / item.quantity;
  }

  const scaled: DraftFood =
    factor === 1
      ? item
      : {
          ...item,
          quantity: patch.quantity ?? round(item.quantity * factor, 2),
          grams: patch.grams ?? (item.grams === null ? null : roundKcal(item.grams * factor)),
          kcal: roundKcal(item.kcal * factor),
          proteinG: roundMacro(item.proteinG * factor),
          carbsG: roundMacro(item.carbsG * factor),
          fatG: roundMacro(item.fatG * factor),
          fiberG: item.fiberG === null ? null : roundMacro(item.fiberG * factor),
          sugarG: item.sugarG === null ? null : roundMacro(item.sugarG * factor),
          sodiumMg: item.sodiumMg === null ? null : roundKcal(item.sodiumMg * factor),
        };

  // Explicit nutrient edits in the same patch win over scaling.
  const { quantity: _q, grams: _g, ...rest } = patch;
  return { ...scaled, ...(factor === 1 ? patch : rest) };
}

export interface Totals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Sum of the items that have a fibre value (unknown counts as 0). */
  fiberG: number;
  kcalBurned: number;
}

export function cardTotals(c: DraftCard): Totals {
  const sum = (f: (x: DraftFood) => number) => c.foods.reduce((a, x) => a + f(x), 0);
  return {
    kcal: roundKcal(sum((x) => x.kcal)),
    proteinG: roundMacro(sum((x) => x.proteinG)),
    carbsG: roundMacro(sum((x) => x.carbsG)),
    fatG: roundMacro(sum((x) => x.fatG)),
    fiberG: roundMacro(sum((x) => x.fiberG ?? 0)),
    kcalBurned: roundKcal(c.exercises.reduce((a, x) => a + x.kcalBurned, 0)),
  };
}

export function blankFood(): DraftFood {
  return {
    id: newId(),
    name: '',
    quantity: 1,
    unit: 'serving',
    grams: null,
    kcal: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fiberG: null,
    sugarG: null,
    sodiumMg: null,
    confidence: null,
    assumptions: null,
  };
}

/**
 * Serialises the (possibly user-edited) card back into the AI's JSON shape so follow-ups like
 * "actually 3 roti" are applied to what the user actually sees.
 */
export function cardToAIJson(
  c: DraftCard,
  replyText: string,
  intent: AnalysisResponse['intent'],
): string {
  const out: AnalysisResponse = {
    intent,
    meal_type: c.mealType,
    replaces_draft: false,
    food_items: c.foods.map((f) => ({
      name: f.name,
      quantity: f.quantity,
      unit: f.unit,
      estimated_grams: f.grams,
      calories: f.kcal,
      protein_g: f.proteinG,
      carbs_g: f.carbsG,
      fat_g: f.fatG,
      fiber_g: f.fiberG,
      sugar_g: f.sugarG,
      sodium_mg: f.sodiumMg,
      confidence: f.confidence ?? 'medium',
      assumptions: f.assumptions,
    })),
    exercise_items: c.exercises.map((e) => ({
      name: e.name,
      duration_min: e.durationMin,
      intensity: e.intensity,
      calories_burned: e.kcalBurned,
      confidence: e.confidence ?? 'medium',
    })),
    weight_kg: c.weightKg,
    water_ml: c.waterMl,
    clarifying_question: null,
    reply_text: replyText,
  };
  return JSON.stringify(out);
}
