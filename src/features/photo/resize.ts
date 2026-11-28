import { GEMINI } from '@/config';

/**
 * Resize target so the longest side is at most `max` px, keeping the aspect ratio
 * (the null side is computed by the resizer). Null = already small enough.
 */
export function resizeFor(
  width: number,
  height: number,
  max: number = GEMINI.photoMaxSidePx,
): { width: number | null; height: number | null } | null {
  if (!width || !height || Math.max(width, height) <= max) return null;
  return width >= height ? { width: max, height: null } : { width: null, height: max };
}
