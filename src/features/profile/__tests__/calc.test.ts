import {
  ageOn,
  bmrMifflinStJeor,
  calculatePlan,
  defaultWaterMl,
  fibreTargetG,
  kcalFromMacros,
  macroSplit,
  planWarnings,
} from '@/features/profile/calc';

describe('fibreTargetG', () => {
  it('is 14 g per 1,000 kcal', () => {
    expect(fibreTargetG(2000)).toBe(28);
    expect(fibreTargetG(1800)).toBe(25);
    expect(fibreTargetG(0)).toBe(0);
  });
});

describe('ageOn', () => {
  it('counts birthdays correctly', () => {
    expect(ageOn('1995-06-15', new Date(2026, 5, 14))).toBe(30);
    expect(ageOn('1995-06-15', new Date(2026, 5, 15))).toBe(31);
  });
});

describe('bmrMifflinStJeor', () => {
  it('matches the published formula for men', () => {
    // 10*80 + 6.25*180 - 5*30 + 5 = 1780
    expect(bmrMifflinStJeor({ sex: 'male', weightKg: 80, heightCm: 180, age: 30 })).toBe(1780);
  });
  it('matches the published formula for women', () => {
    // 10*60 + 6.25*165 - 5*28 - 161 = 1330.25
    expect(bmrMifflinStJeor({ sex: 'female', weightKg: 60, heightCm: 165, age: 28 })).toBe(1330.25);
  });
});

describe('macroSplit', () => {
  it('uses 1.6 g/kg protein, 27.5% fat, rest carbs', () => {
    const m = macroSplit(2000, 70);
    expect(m.proteinG).toBe(112);
    expect(m.fatG).toBe(61); // 2000*0.275/9 = 61.1
    expect(m.carbsG).toBe(251); // (2000 - 448 - 549)/4 = 250.75
    expect(Math.abs(kcalFromMacros(m) - 2000)).toBeLessThan(10);
  });
  it('never returns negative carbs', () => {
    expect(macroSplit(1200, 200).carbsG).toBe(0);
  });
});

describe('calculatePlan', () => {
  const base = {
    sex: 'male' as const,
    weightKg: 80,
    heightCm: 180,
    age: 30,
    activityLevel: 'moderate' as const,
  };

  it('maintain = TDEE', () => {
    const p = calculatePlan({ ...base, goal: 'maintain', rateKgPerWeek: 0.5 });
    expect(p.tdee).toBe(2759); // 1780 * 1.55
    expect(p.dailyAdjustment).toBe(0);
    expect(p.targets.kcal).toBe(2760);
  });

  it('0.5 kg/week loss = 550 kcal/day deficit', () => {
    const p = calculatePlan({ ...base, goal: 'lose', rateKgPerWeek: 0.5 });
    expect(p.dailyAdjustment).toBe(-550);
    expect(p.targets.kcal).toBe(2210);
  });

  it('gain adds a surplus', () => {
    const p = calculatePlan({ ...base, goal: 'gain', rateKgPerWeek: 0.25 });
    expect(p.dailyAdjustment).toBe(275);
  });

  it('clamps loss rate to 1% of bodyweight', () => {
    const p = calculatePlan({ ...base, weightKg: 60, goal: 'lose', rateKgPerWeek: 1 });
    expect(p.effectiveRateKgPerWeek).toBe(0.6);
    expect(p.adjustments[0]).toMatch(/1% of bodyweight/);
  });

  it('never suggests below 1200 kcal for women', () => {
    const p = calculatePlan({
      sex: 'female',
      weightKg: 48,
      heightCm: 150,
      age: 60,
      activityLevel: 'sedentary',
      goal: 'lose',
      rateKgPerWeek: 0.48,
    });
    expect(p.rawTargetKcal).toBeLessThan(1200);
    expect(p.targets.kcal).toBe(1200);
    expect(p.adjustments.some((a) => a.includes('1200'))).toBe(true);
  });

  it('never suggests below 1500 kcal for men', () => {
    const p = calculatePlan({
      ...base,
      weightKg: 55,
      heightCm: 160,
      age: 70,
      activityLevel: 'sedentary',
      goal: 'lose',
      rateKgPerWeek: 0.55,
    });
    expect(p.targets.kcal).toBe(1500);
  });
});

describe('planWarnings', () => {
  const targets = { kcal: 2000, proteinG: 112, carbsG: 251, fatG: 61, waterMl: 2500 };

  it('is empty for a sane plan', () => {
    expect(
      planWarnings({ sex: 'male', weightKg: 70, goal: 'lose', rateKgPerWeek: 0.5, targets }),
    ).toEqual([]);
  });

  it('warns below the kcal floor', () => {
    const w = planWarnings({
      sex: 'female',
      weightKg: 60,
      goal: 'lose',
      rateKgPerWeek: 0.5,
      targets: { ...targets, kcal: 1100, carbsG: 26 },
    });
    expect(w.some((s) => s.includes('1200'))).toBe(true);
  });

  it('warns on a too-fast loss rate', () => {
    const w = planWarnings({ sex: 'male', weightKg: 60, goal: 'lose', rateKgPerWeek: 1, targets });
    expect(w.some((s) => s.includes('1%'))).toBe(true);
  });

  it('warns when macros do not add up', () => {
    const w = planWarnings({
      sex: 'male',
      weightKg: 70,
      goal: 'maintain',
      rateKgPerWeek: 0,
      targets: { ...targets, carbsG: 400 },
    });
    expect(w.some((s) => s.includes("doesn't match"))).toBe(true);
  });
});

describe('defaultWaterMl', () => {
  it('is ~35 ml/kg rounded to 250 ml and clamped', () => {
    expect(defaultWaterMl(70)).toBe(2500);
    expect(defaultWaterMl(30)).toBe(1500);
    expect(defaultWaterMl(150)).toBe(4000);
  });
});
