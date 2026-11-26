import { macroSplit } from '@/features/profile/calc';
import type { NutritionTargets } from '@/features/profile/types';
import { parseDecimal, round } from '@/utils/units';

/** Editable string version of NutritionTargets (what the user types). */
export type TargetsDraft = Record<keyof NutritionTargets, string>;

export function targetsToDraft(t: NutritionTargets): TargetsDraft {
  return {
    kcal: String(round(t.kcal)),
    proteinG: String(round(t.proteinG)),
    carbsG: String(round(t.carbsG)),
    fatG: String(round(t.fatG)),
    waterMl: String(round(t.waterMl)),
  };
}

const LIMITS: Record<keyof NutritionTargets, [number, number]> = {
  kcal: [800, 6000],
  proteinG: [0, 500],
  carbsG: [0, 1000],
  fatG: [0, 400],
  waterMl: [500, 8000],
};

export function parseTargetsDraft(
  d: TargetsDraft,
): { ok: true; value: NutritionTargets } | { ok: false; errors: Partial<TargetsDraft> } {
  const errors: Partial<TargetsDraft> = {};
  const out = {} as NutritionTargets;
  (Object.keys(LIMITS) as (keyof NutritionTargets)[]).forEach((k) => {
    const n = parseDecimal(d[k]);
    const [min, max] = LIMITS[k];
    if (n === null) errors[k] = 'Enter a number';
    else if (n < min || n > max) errors[k] = `Must be ${min}–${max}`;
    else out[k] = round(n);
  });
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: out };
}

/** After the user edits kcal, re-derive macros with the default split. */
export function redistributeMacros(d: TargetsDraft, weightKg: number): TargetsDraft {
  const kcal = parseDecimal(d.kcal);
  if (kcal === null) return d;
  const m = macroSplit(kcal, weightKg);
  return { ...d, proteinG: String(m.proteinG), carbsG: String(m.carbsG), fatG: String(m.fatG) };
}
