import { backoffDelay, withRetry } from '@/ai/retry';

const noSleep = jest.fn(async (_ms: number) => undefined);

beforeEach(() => noSleep.mockClear());

describe('withRetry', () => {
  it('returns the first success without sleeping', async () => {
    await expect(
      withRetry(async () => 'ok', { shouldRetry: () => true, sleep: noSleep }),
    ).resolves.toBe('ok');
    expect(noSleep).not.toHaveBeenCalled();
  });

  it('retries retryable errors up to maxAttempts (3)', async () => {
    const fn = jest.fn(async () => {
      throw new Error('429');
    });
    await expect(withRetry(fn, { shouldRetry: () => true, sleep: noSleep })).rejects.toThrow('429');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(noSleep).toHaveBeenCalledTimes(2);
  });

  it('succeeds after a transient failure', async () => {
    let n = 0;
    const result = await withRetry(
      async () => {
        n += 1;
        if (n < 2) throw new Error('flaky');
        return n;
      },
      { shouldRetry: () => true, sleep: noSleep },
    );
    expect(result).toBe(2);
  });

  it('does not retry non-retryable errors', async () => {
    const fn = jest.fn(async () => {
      throw new Error('bad key');
    });
    await expect(withRetry(fn, { shouldRetry: () => false, sleep: noSleep })).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('backs off exponentially', async () => {
    const fn = async () => {
      throw new Error('x');
    };
    await withRetry(fn, {
      shouldRetry: () => true,
      sleep: noSleep,
      random: () => 1,
      baseDelayMs: 1000,
    }).catch(() => undefined);
    expect(noSleep.mock.calls.map((c) => c[0])).toEqual([1000, 2000]);
  });
});

describe('backoffDelay', () => {
  it('caps at maxDelay and keeps at least half the ceiling', () => {
    expect(backoffDelay(10, 1000, 5000, 1)).toBe(5000);
    expect(backoffDelay(1, 1000, 5000, 0)).toBe(500);
  });
});
