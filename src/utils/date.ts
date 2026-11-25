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
