import { parseAnalysis, type AnalysisResponse } from '@/ai/schema';
import {
  cardFromAnalysis,
  cardToAIJson,
  cardTotals,
  defaultMealType,
  editFood,
  isHighConfidence,
  type DraftFood,
} from '@/features/log/draft';

const roti: DraftFood = {
  id: 'r',
  name: 'Roti',
  quantity: 2,
  unit: 'piece',
  grams: 120,
  kcal: 240,
  proteinG: 8,
  carbsG: 48,
  fatG: 2,
  fiberG: 6,
  sugarG: null,
  sodiumMg: 300,
  confidence: 'high',
  assumptions: 'Medium chapatis without ghee',
};

describe('editFood', () => {
  it('scales all nutrients when quantity changes (2 → 3 roti)', () => {
    const r = editFood(roti, { quantity: 3 });
    expect(r).toMatchObject({
      quantity: 3,
      grams: 180,
      kcal: 360,
      proteinG: 12,
      carbsG: 72,
      fatG: 3,
      fiberG: 9,
      sodiumMg: 450,
    });
    expect(r.sugarG).toBeNull();
  });

  it('scales when grams change', () => {
    const r = editFood(roti, { grams: 60 });
    expect(r).toMatchObject({ grams: 60, quantity: 1, kcal: 120, carbsG: 24 });
  });

  it('rounds kcal to whole numbers and macros to 1 decimal', () => {
    const r = editFood(roti, { quantity: 1.5 });
    expect(r.kcal).toBe(180);
    const odd = editFood({ ...roti, proteinG: 7.3 }, { quantity: 3 });
    expect(odd.proteinG).toBe(11); // 7.3 * 1.5 = 10.95 → 11.0
  });

  it('does not scale when scaling is turned off', () => {
    const r = editFood(roti, { quantity: 3 }, false);
    expect(r).toMatchObject({ quantity: 3, kcal: 240 });
  });

  it('applies explicit nutrient edits as typed', () => {
    expect(editFood(roti, { kcal: 300, name: 'Roti with ghee' })).toMatchObject({
      kcal: 300,
      name: 'Roti with ghee',
      proteinG: 8,
    });
  });

  it('prefers explicit nutrients over scaled ones in the same edit', () => {
    expect(editFood(roti, { quantity: 3, kcal: 400 })).toMatchObject({
      quantity: 3,
      kcal: 400,
      proteinG: 12,
    });
  });

  it('can scale an item with unknown grams by quantity', () => {
    expect(editFood({ ...roti, grams: null }, { quantity: 4 })).toMatchObject({
      grams: null,
      kcal: 480,
    });
  });
});

describe('cardTotals', () => {
  it('sums foods and exercise', () => {
    const t = cardTotals({
      mealType: 'lunch',
      foods: [
        roti,
        // Fibre unknown (null) counts as 0 in the total.
        {
          ...roti,
          id: 'd',
          name: 'Daal',
          kcal: 220.4,
          proteinG: 11.25,
          carbsG: 25,
          fatG: 8,
          fiberG: null,
        },
      ],
      exercises: [
        {
          id: 'w',
          name: 'Walk',
          durationMin: 40,
          intensity: 'moderate',
          kcalBurned: 190,
          confidence: 'medium',
        },
      ],
      weightKg: null,
      waterMl: null,
    });
    expect(t).toEqual({
      kcal: 460,
      proteinG: 19.3,
      carbsG: 73,
      fatG: 10,
      fiberG: 6,
      kcalBurned: 190,
    });
  });

  it('is zero for an empty card', () => {
    expect(
      cardTotals({ mealType: 'snack', foods: [], exercises: [], weightKg: null, waterMl: null }),
    ).toEqual({
      kcal: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      kcalBurned: 0,
    });
  });
});

describe('defaultMealType', () => {
  it.each([
    [7, 'breakfast'],
    [10, 'breakfast'],
    [13, 'lunch'],
    [17, 'snack'],
    [21, 'dinner'],
    [1, 'dinner'],
  ])('%i:00 → %s', (h, meal) => {
    expect(defaultMealType(new Date(2026, 10, 25, h, 30))).toBe(meal);
  });
});

const sample: AnalysisResponse = {
  intent: 'log_food',
  meal_type: null,
  replaces_draft: false,
  food_items: [
    {
      name: 'Roti',
      quantity: 2,
      unit: 'piece',
      estimated_grams: 120,
      calories: 240.4,
      protein_g: 8.04,
      carbs_g: 48,
      fat_g: 2,
      fiber_g: null,
      sugar_g: null,
      sodium_mg: null,
      confidence: 'high',
      assumptions: null,
    },
  ],
  exercise_items: [],
  weight_kg: null,
  water_ml: null,
  clarifying_question: null,
  reply_text: 'Logged 2 roti.',
};

describe('cardFromAnalysis / cardToAIJson', () => {
  it('builds a rounded card, picking the meal by time when the AI gave none', () => {
    const c = cardFromAnalysis(sample, new Date(2026, 10, 25, 13, 0));
    expect(c.mealType).toBe('lunch');
    expect(c.foods[0]).toMatchObject({ kcal: 240, proteinG: 8 });
    expect(isHighConfidence(c)).toBe(true);
  });

  it('round-trips through the AI JSON shape (so follow-ups see user edits)', () => {
    const c = cardFromAnalysis(sample, new Date(2026, 10, 25, 13, 0));
    c.foods[0] = editFood(c.foods[0]!, { quantity: 3 });
    const parsed = parseAnalysis(cardToAIJson(c, 'Logged 3 roti.', 'log_food'));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.meal_type).toBe('lunch');
      expect(parsed.value.food_items[0]).toMatchObject({ quantity: 3, calories: 360 });
    }
  });
});
