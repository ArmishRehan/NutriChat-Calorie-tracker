/** Local calendar day key, e.g. "2026-11-25". Used as the day bucket in every table. */
export type DateKey = string;

const pad = (n: number): string => String(n).padStart(2, '0');

export function toDateKey(d: Date = new Date()): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateKey(value: string): value is DateKey {
  const m = DATE_KEY_RE.exec(value);
  if (!m) return false;
  const d = fromDateKey(value);
  return toDateKey(d) === value;
}

/** Parses a DateKey to a Date at local midnight. */
export function fromDateKey(key: DateKey): Date {
  const m = DATE_KEY_RE.exec(key);
  if (!m) throw new Error(`Invalid date key: ${key}`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Adds (or subtracts) whole days; DST-safe because it works on calendar fields. */
export function addDays(key: DateKey, days: number): DateKey {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** Full ISO timestamp for created_at columns. */
export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * The log day for a moment in time when the user's day starts at `dayStartHour` (0–6) instead
 * of midnight. With 4, a snack at 01:30 on the 28th still belongs to the 27th.
 */
export function logDayFor(now: Date, dayStartHour: number): DateKey {
  const d = new Date(now);
  d.setHours(d.getHours() - dayStartHour);
  return toDateKey(d);
}

/** "Today", "Yesterday" (relative to `today`) or e.g. "Fri 27 Nov". */
export function relativeDayLabel(date: DateKey, today: DateKey): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return fromDateKey(date).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
