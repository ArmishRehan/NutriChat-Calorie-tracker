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
 * The log day for a moment in time when the user's day starts `dayStartMinutes` after midnight
 * instead of at midnight. With 240 (4 AM), a snack at 01:30 on the 28th still belongs to the 27th.
 */
export function logDayFor(now: Date, dayStartMinutes: number): DateKey {
  const d = new Date(now);
  d.setMinutes(d.getMinutes() - dayStartMinutes);
  return toDateKey(d);
}

/** Minutes after midnight as a 12-hour clock time, e.g. 270 → "4:30 AM", 0 → "12:00 AM". */
export function formatClock(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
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
