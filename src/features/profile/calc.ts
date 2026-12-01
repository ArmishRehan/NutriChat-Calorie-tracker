import {
  ACTIVITY_LEVELS,
  type ActivityLevel,
  type Goal,
  type NutritionTargets,
  type Sex,
} from '@/features/profile/types';
import { fromDateKey } from '@/utils/date';
import { round } from '@/utils/units';

/** Energy content of 1 kg of body fat — the standard approximation. */
export const KCAL_PER_KG_BODY_WEIGHT = 7700;
export const MIN_KCAL: Record<Sex, number> = { female: 1200, male: 1500 };
/** Max safe weekly loss as a fraction of bodyweight. */
export const MAX_LOSS_FRACTION_PER_WEEK = 0.01;

export const DEFAULT_PROTEIN_G_PER_KG = 1.6;
export const DEFAULT_FAT_PCT = 0.275; // middle of the 25–30% band
export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

export function ageOn(dateOfBirth: string, on: Date = new Date()): number {
  const dob = fromDateKey(dateOfBirth);
  let age = on.getFullYear() - dob.getFullYear();
  const hadBirthday =
    on.getMonth() > dob.getMonth() ||
    (on.getMonth() === dob.getMonth() && on.getDate() >= dob.getDate());
  if (!hadBirthday) age -= 1;
  return age;
}

/** Mifflin-St Jeor BMR in kcal/day. */
export function bmrMifflinStJeor(p: {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
}): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age;
  return p.sex === 'male' ? base + 5 : base - 161;
}

export function activityMultiplier(level: ActivityLevel): number {
  const found = ACTIVITY_LEVELS.find((a) => a.value === level);
  if (!found) throw new Error(`Unknown activity level: ${level}`);
  return found.multiplier;
}

export function maxSafeLossRate(weightKg: number): number {
  return weightKg * MAX_LOSS_FRACTION_PER_WEEK;
}

export interface PlanInput {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  /** Positive number; direction from `goal`. */
  rateKgPerWeek: number;
}

export interface PlanBreakdown {
  bmr: number;
  multiplier: number;
  tdee: number;
  /** Signed daily adjustment: negative = deficit. */
  dailyAdjustment: number;
  /** Rate actually used after the safety clamp. */
  effectiveRateKgPerWeek: number;
  /** kcal before the minimum-intake floor. */
  rawTargetKcal: number;
  targets: NutritionTargets;
  /** Human-readable notes about clamps that were applied. */
  adjustments: string[];
}

/** Rounds kcal to the nearest 10 — false precision is unhelpful for a daily target. */
const roundKcal = (k: number): number => Math.round(k / 10) * 10;

export function macroSplit(
  kcal: number,
  weightKg: number,
  proteinGPerKg = DEFAULT_PROTEIN_G_PER_KG,
  fatPct = DEFAULT_FAT_PCT,
): { proteinG: number; carbsG: number; fatG: number } {
  const proteinG = round(weightKg * proteinGPerKg);
  const fatG = round((kcal * fatPct) / KCAL_PER_G.fat);
  const remaining = kcal - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;
  const carbsG = Math.max(0, round(remaining / KCAL_PER_G.carbs));
  return { proteinG, carbsG, fatG };
}

/** ~35 ml per kg, rounded to the nearest 250 ml, clamped to 1.5–4 L. */
export function defaultWaterMl(weightKg: number): number {
  const ml = Math.round((weightKg * 35) / 250) * 250;
  return Math.min(4000, Math.max(1500, ml));
}

/**
 * Computes the suggested plan. Safety rules are enforced on the *suggestion*:
 * loss rate is clamped to 1% bodyweight/week and kcal never goes below the sex-specific floor.
 * The user can still override manually; see `planWarnings`.
 */
export function calculatePlan(input: PlanInput): PlanBreakdown {
  const adjustments: string[] = [];
  const bmr = bmrMifflinStJeor(input);
  const multiplier = activityMultiplier(input.activityLevel);
  const tdee = bmr * multiplier;

  let rate = input.goal === 'maintain' ? 0 : Math.abs(input.rateKgPerWeek);
  if (input.goal === 'lose') {
    const max = maxSafeLossRate(input.weightKg);
    if (rate > max) {
      adjustments.push(
        `Loss rate reduced from ${rate} to ${round(max, 2)} kg/week (max 1% of bodyweight).`,
      );
      rate = round(max, 2);
    }
  }

  const sign = input.goal === 'lose' ? -1 : input.goal === 'gain' ? 1 : 0;
  const dailyAdjustment = (sign * rate * KCAL_PER_KG_BODY_WEIGHT) / 7;
  const rawTargetKcal = tdee + dailyAdjustment;

  let kcal = roundKcal(rawTargetKcal);
  const floor = MIN_KCAL[input.sex];
  if (kcal < floor) {
    adjustments.push(`Target raised to the ${floor} kcal minimum for ${input.sex}s.`);
    kcal = floor;
  }

  return {
    bmr: round(bmr),
    multiplier,
    tdee: round(tdee),
    dailyAdjustment: round(dailyAdjustment),
    effectiveRateKgPerWeek: rate,
    rawTargetKcal: round(rawTargetKcal),
    targets: { kcal, ...macroSplit(kcal, input.weightKg), waterMl: defaultWaterMl(input.weightKg) },
    adjustments,
  };
}

/** kcal implied by the macro grams (for checking manual overrides add up). */
export function kcalFromMacros(m: { proteinG: number; carbsG: number; fatG: number }): number {
  return round(
    m.proteinG * KCAL_PER_G.protein + m.carbsG * KCAL_PER_G.carbs + m.fatG * KCAL_PER_G.fat,
  );
}

export interface PlanWarningInput {
  sex: Sex;
  weightKg: number;
  goal: Goal;
  rateKgPerWeek: number;
  targets: NutritionTargets;
}

/** Warnings for manual overrides that break the safety rules. Empty = fine. */
export function planWarnings(p: PlanWarningInput): string[] {
  const out: string[] = [];
  const floor = MIN_KCAL[p.sex];
  if (p.targets.kcal < floor) {
    out.push(
      `${p.targets.kcal} kcal is below the recommended minimum of ${floor} kcal/day for ${p.sex}s. Please check with a doctor before eating this little.`,
    );
  }
  if (p.goal === 'lose' && p.rateKgPerWeek > maxSafeLossRate(p.weightKg)) {
    out.push(
      `Losing ${p.rateKgPerWeek} kg/week is faster than 1% of your bodyweight (${round(maxSafeLossRate(p.weightKg), 2)} kg/week).`,
    );
  }
  const macroKcal = kcalFromMacros(p.targets);
  if (Math.abs(macroKcal - p.targets.kcal) > Math.max(50, p.targets.kcal * 0.05)) {
    out.push(
      `Your macros add up to ${macroKcal} kcal, which doesn't match the ${p.targets.kcal} kcal target.`,
    );
  }
  return out;
}

/** kcal-based fibre goal (14 g per 1,000 kcal, the common guideline), e.g. 2,000 kcal -> 28 g. */
export const FIBRE_G_PER_1000_KCAL = 14;
export function fibreTargetG(kcal: number): number {
  return kcal > 0 ? Math.round((kcal / 1000) * FIBRE_G_PER_1000_KCAL) : 0;
}
