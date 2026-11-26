import { z } from 'zod';

import { ageOn } from '@/features/profile/calc';
import type { ActivityLevel, Goal, Profile, Sex } from '@/features/profile/types';
import { isDateKey } from '@/utils/date';
import {
  cmToFeetInches,
  feetInchesToCm,
  kgToLb,
  lbToKg,
  parseDecimal,
  round,
  type HeightUnit,
  type WeightUnit,
} from '@/utils/units';

/** Raw form state — strings as typed, in the user's chosen units. */
export interface ProfileFormValues {
  name: string;
  sex: Sex | null;
  dateOfBirth: string | null;
  heightCm: string;
  heightFt: string;
  heightIn: string;
  weight: string;
  targetWeight: string;
  activityLevel: ActivityLevel | null;
  goal: Goal | null;
  rateKgPerWeek: number;
}

export const EMPTY_PROFILE_FORM: ProfileFormValues = {
  name: '',
  sex: null,
  dateOfBirth: null,
  heightCm: '',
  heightFt: '',
  heightIn: '',
  weight: '',
  targetWeight: '',
  activityLevel: null,
  goal: null,
  rateKgPerWeek: 0.5,
};

export type ProfileFormErrors = Partial<Record<keyof ProfileFormValues | 'height', string>>;

export interface ParsedProfileForm {
  profile: Profile;
  weightKg: number;
}

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(40, 'Keep it under 40 characters'),
  sex: z.enum(['male', 'female'], { error: 'Choose one' }),
  dateOfBirth: z
    .string({ error: 'Pick your date of birth' })
    .refine(isDateKey, 'Pick your date of birth'),
  heightCm: z.number().min(100, 'Height must be 100–250 cm').max(250, 'Height must be 100–250 cm'),
  weightKg: z.number().min(30, 'Weight must be 30–300 kg').max(300, 'Weight must be 30–300 kg'),
  targetWeightKg: z
    .number()
    .min(30, 'Target must be 30–300 kg')
    .max(300, 'Target must be 30–300 kg')
    .nullable(),
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active'], {
    error: 'Choose your activity level',
  }),
  goal: z.enum(['lose', 'maintain', 'gain'], { error: 'Choose a goal' }),
  rateKgPerWeek: z.number().min(0).max(1),
});

/** Converts typed values to metric numbers (NaN when unparseable, so zod reports it). */
function toMetric(v: ProfileFormValues, units: { weight: WeightUnit; height: HeightUnit }) {
  const num = (s: string) => parseDecimal(s) ?? Number.NaN;
  let heightCm: number;
  if (units.height === 'cm') {
    heightCm = num(v.heightCm);
  } else {
    const ft = num(v.heightFt);
    const inches = v.heightIn.trim() === '' ? 0 : num(v.heightIn);
    heightCm = feetInchesToCm(ft, inches);
  }
  const toKg = (s: string) => (units.weight === 'kg' ? num(s) : lbToKg(num(s)));
  return {
    heightCm: round(heightCm, 1),
    weightKg: round(toKg(v.weight), 1),
    targetWeightKg: v.targetWeight.trim() === '' ? null : round(toKg(v.targetWeight), 1),
  };
}

export function validateProfileForm(
  v: ProfileFormValues,
  units: { weight: WeightUnit; height: HeightUnit },
  today: Date = new Date(),
): { ok: true; value: ParsedProfileForm } | { ok: false; errors: ProfileFormErrors } {
  const metric = toMetric(v, units);
  const result = profileSchema.safeParse({ ...v, ...metric });
  const errors: ProfileFormErrors = {};

  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = issue.path[0];
      const field = key === 'heightCm' ? 'height' : key === 'weightKg' ? 'weight' : key;
      const mapped = (
        field === 'targetWeightKg' ? 'targetWeight' : field
      ) as keyof ProfileFormErrors;
      // Number fields that are NaN produce a type error; show the range message instead.
      errors[mapped] ??=
        issue.code === 'invalid_type' && (mapped === 'height' || mapped === 'weight')
          ? `Enter your ${mapped}`
          : issue.message;
    }
  }

  if (v.dateOfBirth && isDateKey(v.dateOfBirth)) {
    const age = ageOn(v.dateOfBirth, today);
    if (age < 13 || age > 100) errors.dateOfBirth = 'Age must be between 13 and 100';
  }

  if (result.success) {
    const { goal, weightKg, targetWeightKg } = result.data;
    if (targetWeightKg !== null) {
      if (goal === 'lose' && targetWeightKg >= weightKg) {
        errors.targetWeight = 'For a loss goal, target should be below your current weight';
      } else if (goal === 'gain' && targetWeightKg <= weightKg) {
        errors.targetWeight = 'For a gain goal, target should be above your current weight';
      }
    }
  }

  if (!result.success || Object.keys(errors).length > 0) return { ok: false, errors };

  const d = result.data;
  return {
    ok: true,
    value: {
      weightKg: d.weightKg,
      profile: {
        name: d.name,
        sex: d.sex,
        dateOfBirth: d.dateOfBirth,
        heightCm: d.heightCm,
        activityLevel: d.activityLevel,
        goal: d.goal,
        targetRateKgPerWeek: d.goal === 'maintain' ? 0 : d.rateKgPerWeek,
        targetWeightKg: d.targetWeightKg,
      },
    },
  };
}

/** Pre-fills the form from a saved profile (for editing in Settings). */
export function profileToFormValues(
  p: Profile,
  weightKg: number | null,
  units: { weight: WeightUnit; height: HeightUnit },
): ProfileFormValues {
  const showW = (kg: number) => String(units.weight === 'kg' ? round(kg, 1) : round(kgToLb(kg), 1));
  const { feet, inches } = cmToFeetInches(p.heightCm);
  return {
    name: p.name,
    sex: p.sex,
    dateOfBirth: p.dateOfBirth,
    heightCm: String(round(p.heightCm, 1)),
    heightFt: String(feet),
    heightIn: String(inches),
    weight: weightKg === null ? '' : showW(weightKg),
    targetWeight: p.targetWeightKg === null ? '' : showW(p.targetWeightKg),
    activityLevel: p.activityLevel,
    goal: p.goal,
    rateKgPerWeek: p.goal === 'maintain' ? 0.5 : p.targetRateKgPerWeek,
  };
}
