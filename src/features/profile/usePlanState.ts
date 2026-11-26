import { useMemo, useState } from 'react';

import { ageOn, calculatePlan, planWarnings } from '@/features/profile/calc';
import type { ParsedProfileForm } from '@/features/profile/profileValidation';
import {
  parseTargetsDraft,
  redistributeMacros,
  targetsToDraft,
  type TargetsDraft,
} from '@/features/profile/targetsDraft';
import type { NutritionTargets } from '@/features/profile/types';

/**
 * Shared state for the plan step (onboarding) and the edit-profile screen.
 * `initialTargets` lets the edit screen start from the user's saved overrides.
 */
export function usePlanState(parsed: ParsedProfileForm, initialTargets?: NutritionTargets | null) {
  const { profile, weightKg } = parsed;

  const breakdown = useMemo(
    () =>
      calculatePlan({
        sex: profile.sex,
        weightKg,
        heightCm: profile.heightCm,
        age: ageOn(profile.dateOfBirth),
        activityLevel: profile.activityLevel,
        goal: profile.goal,
        rateKgPerWeek: profile.targetRateKgPerWeek,
      }),
    [profile, weightKg],
  );

  const [draft, setDraft] = useState<TargetsDraft>(() =>
    targetsToDraft(initialTargets ?? breakdown.targets),
  );
  const [showErrors, setShowErrors] = useState(false);

  const parsedTargets = parseTargetsDraft(draft);
  const warnings = parsedTargets.ok
    ? planWarnings({
        sex: profile.sex,
        weightKg,
        goal: profile.goal,
        rateKgPerWeek: profile.targetRateKgPerWeek,
        targets: parsedTargets.value,
      })
    : [];

  return {
    breakdown,
    draft,
    errors: showErrors && !parsedTargets.ok ? parsedTargets.errors : {},
    warnings,
    onChange: (patch: Partial<TargetsDraft>) => setDraft((d) => ({ ...d, ...patch })),
    onRedistribute: () => setDraft((d) => redistributeMacros(d, weightKg)),
    onReset: () => setDraft(targetsToDraft(breakdown.targets)),
    /** Returns the validated targets, or null (and shows field errors). */
    validate: (): NutritionTargets | null => {
      setShowErrors(true);
      return parsedTargets.ok ? parsedTargets.value : null;
    },
  };
}
