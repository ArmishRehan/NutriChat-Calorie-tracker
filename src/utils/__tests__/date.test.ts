import {
  addDays,
  fromDateKey,
  isDateKey,
  formatClock,
  logDayFor,
  relativeDayLabel,
  toDateKey,
} from '@/utils/date';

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

describe('log day (New day starts at)', () => {
  it('counts a 01:30 snack as the previous day when the day starts at 4 AM', () => {
    expect(logDayFor(new Date(2026, 10, 28, 1, 30), 240)).toBe('2026-11-27');
    expect(logDayFor(new Date(2026, 10, 28, 4, 0), 240)).toBe('2026-11-28');
  });
  it('honours minutes from the clock picker (4:30 AM)', () => {
    expect(logDayFor(new Date(2026, 10, 28, 4, 29), 270)).toBe('2026-11-27');
    expect(logDayFor(new Date(2026, 10, 28, 4, 30), 270)).toBe('2026-11-28');
  });
  it('midnight setting behaves like the calendar', () => {
    expect(logDayFor(new Date(2026, 10, 28, 0, 10), 0)).toBe('2026-11-28');
  });
  it('formats clock times', () => {
    expect(formatClock(0)).toBe('12:00 AM');
    expect(formatClock(270)).toBe('4:30 AM');
    expect(formatClock(11 * 60 + 55)).toBe('11:55 AM');
  });
  it('labels days relative to the log day', () => {
    expect(relativeDayLabel('2026-11-28', '2026-11-28')).toBe('Today');
    expect(relativeDayLabel('2026-11-27', '2026-11-28')).toBe('Yesterday');
  });
});
