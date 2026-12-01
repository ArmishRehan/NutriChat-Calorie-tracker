import {
  DEFAULT_REMINDERS,
  formatTime,
  normalizeReminders,
  plannedNotifications,
  REMINDER_TEXT,
} from '@/features/reminders/reminderConfig';

describe('reminder settings', () => {
  it('fills missing or broken values with defaults (all off)', () => {
    expect(normalizeReminders(undefined)).toEqual(DEFAULT_REMINDERS);
    const r = normalizeReminders({
      lunch: { on: true, hour: 99, minute: 5 },
      water: { everyHours: 7 },
    });
    expect(r.lunch).toEqual({ on: true, hour: 14, minute: 5 });
    expect(r.water.everyHours).toBe(3);
  });

  it('plans one daily notification per enabled reminder, and water every N hours', () => {
    const s = normalizeReminders({
      breakfast: { on: true, hour: 9, minute: 15 },
      water: { on: true, everyHours: 4, fromHour: 10, toHour: 20 },
    });
    expect(plannedNotifications(s).map((p) => [p.id, p.hour, p.minute])).toEqual([
      ['breakfast', 9, 15],
      ['water-10', 10, 0],
      ['water-14', 14, 0],
      ['water-18', 18, 0],
    ]);
  });

  it('water can run past midnight (12 PM to 3 AM)', () => {
    const s = normalizeReminders({ water: { on: true, everyHours: 3, fromHour: 12, toHour: 3 } });
    expect(s.water.toHour).toBe(3);
    expect(plannedNotifications(s).map((p) => p.hour)).toEqual([12, 15, 18, 21, 0, 3]);
  });

  it('nothing is scheduled when everything is off', () => {
    expect(plannedNotifications(DEFAULT_REMINDERS)).toEqual([]);
  });

  it('formats times for people, and the copy has no em dashes', () => {
    expect(formatTime({ hour: 0, minute: 5 })).toBe('12:05 AM');
    expect(formatTime({ hour: 21, minute: 0 })).toBe('9:00 PM');
    for (const t of Object.values(REMINDER_TEXT)) expect(`${t.title} ${t.body}`).not.toMatch(/—/);
  });
});
