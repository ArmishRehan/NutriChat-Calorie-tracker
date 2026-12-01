import type { DayTotalsRow, GoalRow, WeightPoint } from '@/db/progressRepo';
import { addDays, type DateKey } from '@/utils/date';

/** kcal in 1 kg of body fat (the usual rule of thumb). */
export const KCAL_PER_KG = 7700;
/** A day counts as "on target" within ±10% of goal + exercise. */
export const ON_TARGET_BAND = 0.1;

export interface DayPoint {
  date: DateKey;
  logged: boolean;
  kcalIn: number;
  kcalOut: number;
  /** goal + exercise burned: what could be eaten that day. */
  budget: number;
  goal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterMl: number;
  proteinTarget: number;
}

/** The goal in force on `date` (or the earliest one, for days before the first goal). */
export function goalOn(goals: GoalRow[], date: DateKey): GoalRow | null {
  let found: GoalRow | null = null;
  for (const g of goals) {
    if (g.effectiveDate <= date) found = g;
    else break;
  }
  return found ?? goals[0] ?? null;
}

/** One point for every day from `from` to `to`, including days with nothing logged. */
export function buildDays(
  from: DateKey,
  to: DateKey,
  rows: DayTotalsRow[],
  goals: GoalRow[],
): DayPoint[] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const out: DayPoint[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = byDate.get(d);
    const g = goalOn(goals, d);
    const goal = g?.kcal ?? 0;
    out.push({
      date: d,
      logged: (r?.foodCount ?? 0) > 0,
      kcalIn: r?.kcalIn ?? 0,
      kcalOut: r?.kcalOut ?? 0,
      goal,
      budget: goal + (r?.kcalOut ?? 0),
      proteinG: r?.proteinG ?? 0,
      carbsG: r?.carbsG ?? 0,
      fatG: r?.fatG ?? 0,
      fiberG: r?.fiberG ?? 0,
      waterMl: r?.waterMl ?? 0,
      proteinTarget: g?.proteinG ?? 0,
    });
  }
  return out;
}

export function isOnTarget(d: DayPoint): boolean {
  if (!d.logged || d.budget <= 0) return false;
  return Math.abs(d.kcalIn - d.budget) <= d.budget * ON_TARGET_BAND;
}

/** Exponentially smoothed weight, so one salty dinner doesn't look like fat gain. */
export function weightTrend(points: WeightPoint[], alpha = 0.3): WeightPoint[] {
  let t: number | null = null;
  return points.map((p) => {
    t = t === null ? p.weightKg : t + alpha * (p.weightKg - t);
    return { date: p.date, weightKg: Math.round(t * 10) / 10 };
  });
}

export interface WeeklyReport {
  from: DateKey;
  to: DateKey;
  daysLogged: number;
  daysOnTarget: number;
  /** Average eaten on logged days. */
  avgKcal: number;
  avgGoal: number;
  /** Previous 7 days' average, for comparison (null if nothing logged then). */
  prevAvgKcal: number | null;
  avgProteinG: number;
  proteinTarget: number;
  proteinDaysHit: number;
  exerciseKcal: number;
  avgWaterMl: number;
  /** Σ (eaten − budget) over logged days: negative = under budget. */
  balanceKcal: number;
  /** balanceKcal in kg (≈ effect on weight versus following the plan exactly). */
  balanceKg: number;
  /** Trend weight change over the week, if weighed at least twice. */
  weightChangeKg: number | null;
  insights: Insight[];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * The 7-day report ending on `days[days.length - 1]`.
 * `days` must hold the last 7 days; `prevDays` the 7 before (can be empty).
 */
export function buildWeeklyReport(
  days: DayPoint[],
  prevDays: DayPoint[],
  weights: WeightPoint[],
): WeeklyReport {
  const logged = days.filter((d) => d.logged);
  const prevLogged = prevDays.filter((d) => d.logged);
  const avgKcal = Math.round(avg(logged.map((d) => d.kcalIn)));
  const avgGoal = Math.round(avg(days.map((d) => d.goal).filter((g) => g > 0)));
  const proteinTarget = Math.round(avg(days.map((d) => d.proteinTarget).filter((g) => g > 0)));
  const balanceKcal = Math.round(logged.reduce((a, d) => a + (d.kcalIn - d.budget), 0));
  const from = days[0]?.date ?? '';
  const to = days[days.length - 1]?.date ?? '';
  const inWeek = weightTrend(weights).filter((w) => w.date >= from && w.date <= to);
  const weightChangeKg =
    inWeek.length >= 2
      ? Math.round((inWeek[inWeek.length - 1]!.weightKg - inWeek[0]!.weightKg) * 10) / 10
      : null;

  const r: WeeklyReport = {
    from,
    to,
    daysLogged: logged.length,
    daysOnTarget: logged.filter(isOnTarget).length,
    avgKcal,
    avgGoal,
    prevAvgKcal: prevLogged.length ? Math.round(avg(prevLogged.map((d) => d.kcalIn))) : null,
    avgProteinG: Math.round(avg(logged.map((d) => d.proteinG))),
    proteinTarget,
    proteinDaysHit: logged.filter((d) => d.proteinTarget > 0 && d.proteinG >= d.proteinTarget * 0.9)
      .length,
    exerciseKcal: Math.round(days.reduce((a, d) => a + d.kcalOut, 0)),
    avgWaterMl: Math.round(avg(logged.map((d) => d.waterMl))),
    balanceKcal,
    balanceKg: Math.round((balanceKcal / KCAL_PER_KG) * 100) / 100,
    weightChangeKg,
    insights: [],
  };
  r.insights = insightsFor(r);
  return r;
}

/** good: something to be pleased about; up / down: a change; tip: a gentle nudge. */
export type InsightKind = 'good' | 'up' | 'down' | 'tip';
export interface Insight {
  kind: InsightKind;
  text: string;
}

/**
 * Short, plain-English observations, most useful first. Encouraging, never medical.
 * The screen shows only the first couple, so keep each to one short sentence.
 */
export function insightsFor(r: WeeklyReport): Insight[] {
  if (r.daysLogged === 0)
    return [
      { kind: 'tip', text: 'Nothing logged this week yet. Log a meal to start your report.' },
    ];
  const out: Insight[] = [];
  if (r.avgGoal > 0) {
    const diff = r.avgKcal - r.avgGoal;
    if (Math.abs(diff) <= r.avgGoal * ON_TARGET_BAND) {
      out.push({ kind: 'good', text: 'You stayed close to your goal on average. Nice.' });
    } else {
      out.push({
        kind: diff > 0 ? 'up' : 'down',
        text: `About ${Math.abs(diff)} kcal a day ${diff > 0 ? 'above' : 'below'} your goal.`,
      });
    }
  }
  if (r.proteinTarget > 0) {
    if (r.proteinDaysHit === r.daysLogged)
      out.push({ kind: 'good', text: 'You hit your protein target every logged day.' });
    else if (r.avgProteinG < r.proteinTarget * 0.8)
      out.push({ kind: 'tip', text: 'Protein is low. Eggs, daal, chicken or dahi can help.' });
  }
  if (r.daysLogged < 5) {
    out.push({
      kind: 'tip',
      text: `Logged ${r.daysLogged} of 7 days. Daily logging makes this more accurate.`,
    });
  }
  if (r.prevAvgKcal !== null) {
    const change = r.avgKcal - r.prevAvgKcal;
    if (Math.abs(change) >= 100) {
      out.push({
        kind: change > 0 ? 'up' : 'down',
        text: `${Math.abs(change)} kcal a day ${change > 0 ? 'more' : 'less'} than the week before.`,
      });
    }
  }
  if (r.weightChangeKg !== null) {
    out.push(
      r.weightChangeKg === 0
        ? { kind: 'good', text: 'Your weight trend was flat this week.' }
        : {
            kind: r.weightChangeKg < 0 ? 'down' : 'up',
            text: `Your weight trend went ${r.weightChangeKg < 0 ? 'down' : 'up'} ${Math.abs(r.weightChangeKg)} kg.`,
          },
    );
  }
  return out;
}
