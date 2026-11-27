import { ANALYSIS_JSON_SCHEMA, analysisSchema, parseAnalysis } from '@/ai/schema';

/** A realistic good reply for "2 roti, 1 katori daal mash and salad for lunch". */
const GOOD = {
  intent: 'log_food',
  meal_type: 'lunch',
  replaces_draft: false,
  food_items: [
    {
      name: 'Roti',
      quantity: 2,
      unit: 'piece',
      estimated_grams: 120,
      calories: 240,
      protein_g: 8,
      carbs_g: 48,
      fat_g: 2,
      fiber_g: 6,
      sugar_g: 1,
      sodium_mg: 300,
      confidence: 'high',
      assumptions: 'Medium chapatis, no ghee',
    },
    {
      name: 'Daal mash',
      quantity: 1,
      unit: 'katori',
      estimated_grams: 180,
      calories: 230,
      protein_g: 11,
      carbs_g: 25,
      fat_g: 9,
      fiber_g: 6,
      sugar_g: 2,
      sodium_mg: 550,
      confidence: 'medium',
      assumptions: 'Home style with 2 tsp oil tarka',
    },
    {
      name: 'Salad',
      quantity: 1,
      unit: 'plate',
      estimated_grams: 120,
      calories: 30,
      protein_g: 1,
      carbs_g: 6,
      fat_g: 0,
      fiber_g: 2,
      sugar_g: 3,
      sodium_mg: 10,
      confidence: 'medium',
      assumptions: 'Cucumber, tomato, onion; no dressing',
    },
  ],
  exercise_items: [],
  weight_kg: null,
  water_ml: null,
  clarifying_question: null,
  reply_text: 'Logged a light desi lunch, about 500 kcal.',
};

describe('parseAnalysis — good samples', () => {
  it('accepts a full food reply', () => {
    const r = parseAnalysis(JSON.stringify(GOOD));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.food_items).toHaveLength(3);
  });

  it('accepts exercise, weight and water replies', () => {
    const r = parseAnalysis(
      JSON.stringify({
        ...GOOD,
        intent: 'log_exercise',
        meal_type: 'none',
        food_items: [],
        exercise_items: [
          {
            name: 'Running',
            duration_min: 30,
            intensity: 'high',
            calories_burned: 420,
            confidence: 'medium',
          },
        ],
        weight_kg: 71.8,
        water_ml: 500,
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.meal_type).toBeNull(); // "none" → null
      expect(r.value.exercise_items[0]!.calories_burned).toBe(420);
      expect(r.value.weight_kg).toBe(71.8);
    }
  });

  it('strips markdown fences', () => {
    expect(parseAnalysis('```json\n' + JSON.stringify(GOOD) + '\n```').ok).toBe(true);
  });

  it('tolerates numeric strings, missing optional fields and unknown enum values', () => {
    const r = parseAnalysis(
      JSON.stringify({
        ...GOOD,
        food_items: [
          {
            name: 'Chai',
            calories: '85',
            protein_g: '3',
            carbs_g: 10,
            fat_g: 3.5,
            confidence: 'very sure',
          },
        ],
        exercise_items: undefined,
        weight_kg: undefined,
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      const chai = r.value.food_items[0]!;
      expect(chai).toMatchObject({
        calories: 85,
        quantity: 1,
        unit: 'serving',
        confidence: 'medium',
        sugar_g: null,
      });
      expect(r.value.exercise_items).toEqual([]);
      expect(r.value.weight_kg).toBeNull();
    }
  });
});

describe('parseAnalysis — bad samples', () => {
  it('rejects non-JSON', () => {
    const r = parseAnalysis('Sure! Here is your food: roti 120 kcal');
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toMatch(/Not valid JSON/);
  });

  it('rejects truncated JSON', () => {
    expect(parseAnalysis(JSON.stringify(GOOD).slice(0, 80)).ok).toBe(false);
  });

  it('rejects negative or absurd values', () => {
    const neg = { ...GOOD, food_items: [{ ...GOOD.food_items[0], calories: -50 }] };
    expect(parseAnalysis(JSON.stringify(neg)).ok).toBe(false);
    const huge = { ...GOOD, food_items: [{ ...GOOD.food_items[0], calories: 99999 }] };
    expect(parseAnalysis(JSON.stringify(huge)).ok).toBe(false);
  });

  it('rejects items without a name and replies without text', () => {
    const noName = { ...GOOD, food_items: [{ ...GOOD.food_items[0], name: '' }] };
    const r = parseAnalysis(JSON.stringify(noName));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/food_items\.0\.name/);
    expect(parseAnalysis(JSON.stringify({ ...GOOD, reply_text: '' })).ok).toBe(false);
  });

  it('rejects an implausible body weight', () => {
    expect(parseAnalysis(JSON.stringify({ ...GOOD, weight_kg: 7180 })).ok).toBe(false);
  });
});

describe('JSON schema ↔ zod schema', () => {
  const zodKeys = (s: { shape: Record<string, unknown> }) => Object.keys(s.shape).sort();

  it('top-level properties and required list match the zod schema', () => {
    const props = Object.keys(ANALYSIS_JSON_SCHEMA.properties).sort();
    expect(props).toEqual(zodKeys(analysisSchema));
    expect([...ANALYSIS_JSON_SCHEMA.required].sort()).toEqual(props);
  });

  it('item properties match and are all required', () => {
    const food = ANALYSIS_JSON_SCHEMA.properties.food_items.items;
    const ex = ANALYSIS_JSON_SCHEMA.properties.exercise_items.items;
    const zFood = analysisSchema.shape.food_items.unwrap().element;
    const zEx = analysisSchema.shape.exercise_items.unwrap().element;
    expect(Object.keys(food.properties).sort()).toEqual(zodKeys(zFood));
    expect(Object.keys(ex.properties).sort()).toEqual(zodKeys(zEx));
    expect([...food.required].sort()).toEqual(Object.keys(food.properties).sort());
    expect([...ex.required].sort()).toEqual(Object.keys(ex.properties).sort());
  });

  it('uses only documented JSON Schema keywords', () => {
    const allowed = new Set([
      'type',
      'properties',
      'required',
      'items',
      'enum',
      'description',
      'minimum',
      'maximum',
      'title',
    ]);
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return;
      for (const [k, v] of Object.entries(node)) {
        if (k === 'properties') Object.values(v as object).forEach(walk);
        else {
          expect(allowed).toContain(k);
          walk(v);
        }
      }
    };
    walk(ANALYSIS_JSON_SCHEMA);
  });
});
