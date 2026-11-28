import { round } from '@/utils/units';

/** 1234.4 → "1,234" */
export function fmtKcal(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** 12.34 → "12.3", 12 → "12" */
export function fmtMacro(n: number): string {
  const r = round(n, 1);
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** 2 → "2", 1.5 → "1.5", 0.333 → "0.33" */
export function fmtQty(n: number): string {
  return String(round(n, 2));
}

/**
 * Removes em dashes from AI-written text before it is shown ("chai — 120 kcal" → "chai, 120
 * kcal"); they read as machine-written. The prompt asks for none, this catches the rest.
 */
export function plainDashes(text: string): string {
  return text.replace(/\s*—\s*/g, ', ');
}
