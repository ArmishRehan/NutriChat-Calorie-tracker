import { addDays, fromDateKey, isDateKey, toDateKey } from '@/utils/date';

describe('date utils', () => {
  it('formats a local date key with zero padding', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('round-trips through fromDateKey', () => {
    expect(toDateKey(fromDateKey('2026-11-25'))).toBe('2026-11-25');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('validates date keys', () => {
    expect(isDateKey('2026-11-25')).toBe(true);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('25-11-2026')).toBe(false);
  });

  it('throws on an invalid key', () => {
    expect(() => fromDateKey('nope')).toThrow('Invalid date key');
  });
});
