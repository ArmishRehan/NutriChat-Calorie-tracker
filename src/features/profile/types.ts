export type Sex = 'male' | 'female';
export type Goal = 'lose' | 'maintain' | 'gain';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export interface Profile {
  name: string;
  sex: Sex;
  /** Local date key, YYYY-MM-DD */
  dateOfBirth: string;
  heightCm: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  /** Always positive; direction comes from `goal`. 0 for maintain. */
  targetRateKgPerWeek: number;
  targetWeightKg: number | null;
}

export interface NutritionTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
}

export const ACTIVITY_LEVELS: {
  value: ActivityLevel;
  label: string;
  description: string;
  multiplier: number;
}[] = [
  {
    value: 'sedentary',
    label: 'Sedentary',
    description: 'Desk job, little exercise',
    multiplier: 1.2,
  },
  {
    value: 'light',
    label: 'Lightly active',
    description: 'Light exercise 1–3 days/week',
    multiplier: 1.375,
  },
  {
    value: 'moderate',
    label: 'Moderately active',
    description: 'Exercise 3–5 days/week',
    multiplier: 1.55,
  },
  {
    value: 'active',
    label: 'Very active',
    description: 'Hard exercise 6–7 days/week',
    multiplier: 1.725,
  },
  {
    value: 'very_active',
    label: 'Extra active',
    description: 'Physical job + training',
    multiplier: 1.9,
  },
];

export const GOAL_RATES_KG_PER_WEEK = [0.25, 0.5, 0.75, 1] as const;
