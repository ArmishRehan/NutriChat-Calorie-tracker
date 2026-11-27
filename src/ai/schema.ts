import { z } from 'zod';

/**
 * The shape the AI must return. Two definitions are kept side by side:
 *  - `ANALYSIS_JSON_SCHEMA` is sent to Gemini (structured output, a JSON Schema subset);
 *  - `analysisSchema` (zod) validates and normalises what comes back.
 * `schema.test.ts` checks they stay in sync.
 */

export const INTENTS = [
  'log_food',
  'log_exercise',
  'log_weight',
  'log_water',
  'question',
  'clarify',
  'other',
] as const;
export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export const CONFIDENCE = ['high', 'medium', 'low'] as const;
export const INTENSITY = ['low', 'moderate', 'high'] as const;

export type MealType = (typeof MEAL_TYPES)[number];
export type Confidence = (typeof CONFIDENCE)[number];

// ── zod (validation) ─────────────────────────────────────────────────────────

/** Non-negative number; tolerates numeric strings like "120". */
const amount = z.coerce.number().finite().min(0);
const optionalAmount = z.preprocess((v) => (v === undefined ? null : v), amount.nullable());

export const foodItemSchema = z.object({
  name: z.string().trim().min(1),
  quantity: amount.default(1),
  unit: z.string().trim().min(1).default('serving'),
  estimated_grams: optionalAmount,
  calories: amount.max(5000),
  protein_g: amount.max(500),
  carbs_g: amount.max(1000),
  fat_g: amount.max(500),
  fiber_g: optionalAmount,
  sugar_g: optionalAmount,
  sodium_mg: optionalAmount,
  confidence: z.enum(CONFIDENCE).catch('medium'),
  assumptions: z.string().nullable().default(null),
});

export const exerciseItemSchema = z.object({
  name: z.string().trim().min(1),
  duration_min: optionalAmount,
  intensity: z
    .preprocess((v) => (v === 'none' ? null : v), z.enum(INTENSITY).nullable())
    .catch(null),
  calories_burned: amount.max(5000),
  confidence: z.enum(CONFIDENCE).catch('medium'),
});

export const analysisSchema = z.object({
  intent: z.enum(INTENTS).catch('other'),
  // "none" is the schema's stand-in for null (nullable enums are not documented for Gemini).
  meal_type: z
    .preprocess((v) => (v === 'none' ? null : v), z.enum(MEAL_TYPES).nullable())
    .catch(null),
  replaces_draft: z.boolean().catch(false),
  food_items: z.array(foodItemSchema).default([]),
  exercise_items: z.array(exerciseItemSchema).default([]),
  weight_kg: z.preprocess(
    (v) => (v === undefined ? null : v),
    z.coerce.number().min(20).max(400).nullable(),
  ),
  water_ml: z.preprocess(
    (v) => (v === undefined ? null : v),
    z.coerce.number().min(0).max(10000).nullable(),
  ),
  clarifying_question: z.string().nullable().default(null),
  reply_text: z.string().trim().min(1),
});

export type FoodItemAI = z.infer<typeof foodItemSchema>;
export type ExerciseItemAI = z.infer<typeof exerciseItemSchema>;
export type AnalysisResponse = z.infer<typeof analysisSchema>;

export type ParseResult = { ok: true; value: AnalysisResponse } | { ok: false; error: string };

/** Parses raw model text → validated response. Never throws. */
export function parseAnalysis(raw: string): ParseResult {
  let json: unknown;
  try {
    // Some models wrap JSON in ```json fences despite structured output — strip them.
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
    json = JSON.parse(cleaned);
  } catch (e) {
    return { ok: false, error: `Not valid JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
  const r = analysisSchema.safeParse(json);
  if (!r.success) {
    const issues = r.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('; ');
    return { ok: false, error: `Schema mismatch: ${issues}` };
  }
  return { ok: true, value: r.data };
}

// ── JSON Schema (sent to Gemini) ─────────────────────────────────────────────

const num = (description: string, extra: Record<string, unknown> = {}) => ({
  type: 'number',
  minimum: 0,
  description,
  ...extra,
});
const nullableNum = (description: string) => ({
  type: ['number', 'null'],
  minimum: 0,
  description,
});

export const ANALYSIS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: [...INTENTS], description: 'Main purpose of the message.' },
    meal_type: {
      type: 'string',
      enum: [...MEAL_TYPES, 'none'],
      description:
        'Meal for food items; "none" if not food or unclear (the app then picks by time of day).',
    },
    replaces_draft: {
      type: 'boolean',
      description:
        'true if this message corrects/changes the unsaved draft from your previous reply (e.g. "actually 3 roti", "remove the chai"); then return the COMPLETE updated item lists.',
    },
    food_items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Short dish name, e.g. "Aloo paratha".' },
          quantity: num('Number of units eaten.'),
          unit: { type: 'string', description: 'piece, katori, plate, cup, glass, g, ml, slice…' },
          estimated_grams: nullableNum('Total grams (or ml for drinks) for the whole quantity.'),
          calories: num('Total kcal for the whole quantity.'),
          protein_g: num('Total protein grams.'),
          carbs_g: num('Total carbohydrate grams.'),
          fat_g: num('Total fat grams.'),
          fiber_g: nullableNum('Total fibre grams.'),
          sugar_g: nullableNum('Total sugar grams.'),
          sodium_mg: nullableNum('Total sodium milligrams.'),
          confidence: { type: 'string', enum: [...CONFIDENCE] },
          assumptions: {
            type: ['string', 'null'],
            description: 'Portion size, oil/ghee and sugar assumptions, in one short sentence.',
          },
        },
        required: [
          'name',
          'quantity',
          'unit',
          'estimated_grams',
          'calories',
          'protein_g',
          'carbs_g',
          'fat_g',
          'fiber_g',
          'sugar_g',
          'sodium_mg',
          'confidence',
          'assumptions',
        ],
      },
    },
    exercise_items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          duration_min: nullableNum('Minutes.'),
          intensity: { type: 'string', enum: [...INTENSITY, 'none'] },
          calories_burned: num('kcal burned, from MET × user weight (kg) × hours.'),
          confidence: { type: 'string', enum: [...CONFIDENCE] },
        },
        required: ['name', 'duration_min', 'intensity', 'calories_burned', 'confidence'],
      },
    },
    weight_kg: { type: ['number', 'null'], description: 'Body weight to log, in kg.' },
    water_ml: { type: ['number', 'null'], description: 'Plain water to log, in ml.' },
    clarifying_question: {
      type: ['string', 'null'],
      description: 'Only when the answer would change the estimate a lot.',
    },
    reply_text: {
      type: 'string',
      description: 'Short friendly message (1–3 sentences) for the user.',
    },
  },
  required: [
    'intent',
    'meal_type',
    'replaces_draft',
    'food_items',
    'exercise_items',
    'weight_kg',
    'water_ml',
    'clarifying_question',
    'reply_text',
  ],
} as const;
