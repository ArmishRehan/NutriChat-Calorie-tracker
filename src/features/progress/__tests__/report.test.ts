import type { DayTotalsRow, GoalRow } from '@/db/progressRepo';
import { niceMax } from '@/features/progress/charts';
import {
  buildDays,
  buildWeeklyReport,
  goalOn,
  isOnTarget,
  weightTrend,
} from '@/features/progress/report';

jest.mock('react-native-svg', () => ({}));

const goals: GoalRow[] = [
  { effectiveDate: '2026-11-01', kcal: 2000, proteinG: 120, carbsG: 220, fatG: 60, waterMl: 2500 },
  { effectiveDate: '2026-11-25', kcal: 1800, proteinG: 130, carbsG: 190, fatG: 55, waterMl: 2500 },
];

const row = (date: string, kcalIn: number, extra: Partial<DayTotalsRow> = {}): DayTotalsRow => ({
  date,
  kcalIn,
  kcalOut: 0,
  proteinG: 100,
  carbsG: 200,
  fatG: 60,
  fiberG: 20,
  waterMl: 2000,
  foodCount: 3,
  ...extra,
});

describe('goals over time', () => {
  it('uses the goal in force on each day (and the first goal before any existed)', () => {
    expect(goalOn(goals, '2026-11-24')!.kcal).toBe(2000);
    expect(goalOn(goals, '2026-11-25')!.kcal).toBe(1800);
    expect(goalOn(goals, '2026-10-01')!.kcal).toBe(2000);
    expect(goalOn([], '2026-11-25')).toBeNull();
  });
});

describe('buildDays', () => {
  it('has a point for every day, including empty ones, and budget = goal + exercise', () => {
    const days = buildDays(
      '2026-11-22',
      '2026-11-28',
      [row('2026-11-24', 2100, { kcalOut: 300 })],
      goals,
    );
    expect(days).toHaveLength(7);
    expect(days.filter((d) => d.logged).map((d) => d.date)).toEqual(['2026-11-24']);
    expect(days[2]).toMatchObject({ goal: 2000, budget: 2300 });
    expect(isOnTarget(days[2]!)).toBe(true); // 2100 within ±10% of 2300
    expect(isOnTarget(days[0]!)).toBe(false); // nothing logged
  });
});

describe('weekly report', () => {
  const week = buildDays(
    '2026-11-22',
    '2026-11-28',
    [
      row('2026-11-22', 2000),
      row('2026-11-23', 2500),
      row('2026-11-25', 1800),
      row('2026-11-26', 1700, { proteinG: 135 }),
      row('2026-11-28', 1900),
    ],
    goals,
  );
  const prev = buildDays('2026-11-15', '2026-11-21', [row('2026-11-16', 2400)], goals);
  const weights = [
    { date: '2026-11-22', weightKg: 82.0 },
    { date: '2026-11-25', weightKg: 81.6 },
    { date: '2026-11-28', weightKg: 81.2 },
  ];
  const r = buildWeeklyReport(week, prev, weights);

  it('summarises the logged days', () => {
    expect(r.daysLogged).toBe(5);
    expect(r.avgKcal).toBe(1980);
    expect(r.prevAvgKcal).toBe(2400);
    expect(r.daysOnTarget).toBe(4); // 2500 vs 2000 is 25% over
    expect(r.proteinDaysHit).toBe(1);
  });

  it('balance versus plan: Σ(eaten − budget) and its kg equivalent', () => {
    // 0 + 500 − 0 (1800 vs 1800) − 100 + 100 = 500
    expect(r.balanceKcal).toBe(500);
    expect(r.balanceKg).toBe(0.06);
  });

  it('weight change uses the smoothed trend, not the raw first/last weigh-in', () => {
    expect(r.weightChangeKg).toBeLessThan(0);
    expect(r.weightChangeKg).toBeGreaterThan(-0.8);
  });

  it('writes plain insights', () => {
    expect(r.insights.map((i) => i.text).join(' ')).not.toMatch(/of 7 days/); // 5+ days needs no nudge
    expect(r.insights.map((i) => i.text).join(' ')).toMatch(/close to your goal/);
    expect(r.insights.map((i) => i.text).join(' ')).toMatch(
      /420 kcal a day less than the week before/,
    );
    expect(r.insights.map((i) => i.text).join(' ')).toMatch(/weight trend went down/);
  });

  it('handles an empty week', () => {
    const empty = buildWeeklyReport(buildDays('2026-11-22', '2026-11-28', [], goals), [], []);
    expect(empty.daysLogged).toBe(0);
    expect(empty.insights[0]?.text).toMatch(/Nothing logged/);
  });
});

describe('chart helpers', () => {
  it('weight trend smooths a one-day spike', () => {
    const t = weightTrend([
      { date: 'a', weightKg: 80 },
      { date: 'b', weightKg: 82 },
      { date: 'c', weightKg: 80 },
    ]);
    expect(t.map((p) => p.weightKg)).toEqual([80, 80.6, 80.4]);
  });

  it('nice axis maximum', () => {
    expect(niceMax(1840)).toBe(2000);
    expect(niceMax(2600)).toBe(5000);
    expect(niceMax(2100)).toBe(2500);
    expect(niceMax(0)).toBe(1);
  });
});
