export interface RetryOptions {
  /** Total attempts including the first (spec: max 3 tries). */
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  shouldRetry: (err: unknown, attempt: number) => boolean;
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Injected for tests; returns 0..1. */
  random?: () => number;
  onRetry?: (err: unknown, attempt: number, delayMs: number) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Exponential backoff with "full jitter": delay = random(0, min(max, base * 2^(attempt-1))). */
export function backoffDelay(attempt: number, base: number, max: number, rnd: number): number {
  const ceiling = Math.min(max, base * 2 ** (attempt - 1));
  return Math.round(ceiling * (0.5 + rnd / 2)); // keep at least half the ceiling
}

export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: RetryOptions,
): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelayMs = 2000,
    maxDelayMs = 20000,
    shouldRetry,
    sleep = defaultSleep,
    random = Math.random,
    onRetry,
  } = opts;

  let attempt = 1;
  for (;;) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= maxAttempts || !shouldRetry(err, attempt)) throw err;
      const delay = backoffDelay(attempt, baseDelayMs, maxDelayMs, random());
      onRetry?.(err, attempt, delay);
      await sleep(delay);
      attempt += 1;
    }
  }
}
