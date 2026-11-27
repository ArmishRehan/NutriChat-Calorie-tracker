/**
 * Remembers which models recently failed (overloaded, timed out, rate-limited) so the next
 * request goes straight to one that works instead of waiting on the busy one again.
 * In-memory only: an app restart gives every model a fresh chance.
 */
export const UNHEALTHY_FOR_MS = 10 * 60 * 1000;

const unhealthyUntil = new Map<string, number>();

export function markUnhealthy(model: string, now = Date.now(), forMs = UNHEALTHY_FOR_MS): void {
  unhealthyUntil.set(model, now + forMs);
}

export function markHealthy(model: string): void {
  unhealthyUntil.delete(model);
}

export function isHealthy(model: string, now = Date.now()): boolean {
  const until = unhealthyUntil.get(model);
  return until === undefined || until <= now;
}

/** Healthy models first (in preference order), recently-failed ones last as a last resort. */
export function orderByHealth(chain: string[], now = Date.now()): string[] {
  return [...chain.filter((m) => isHealthy(m, now)), ...chain.filter((m) => !isHealthy(m, now))];
}

/** Test helper. */
export function resetModelHealth(): void {
  unhealthyUntil.clear();
}
