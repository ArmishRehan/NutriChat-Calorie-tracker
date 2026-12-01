/** Reminder settings and the plain list of notifications they produce (pure, testable). */

export interface TimeOfDay {
  hour: number;
  minute: number;
}

export interface SimpleReminder extends TimeOfDay {
  on: boolean;
}

export interface WaterReminder {
  on: boolean;
  everyHours: 2 | 3 | 4;
  fromHour: number;
  /** Can be earlier than fromHour: then the range runs past midnight (12 PM to 3 AM). */
  toHour: number;
}

export interface ReminderSettings {
  breakfast: SimpleReminder;
  lunch: SimpleReminder;
  dinner: SimpleReminder;
  /** Evening "did you log everything?" nudge. */
  evening: SimpleReminder;
  /** Morning weigh-in. */
  weighIn: SimpleReminder;
  water: WaterReminder;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  breakfast: { on: false, hour: 9, minute: 30 },
  lunch: { on: false, hour: 14, minute: 0 },
  dinner: { on: false, hour: 21, minute: 0 },
  evening: { on: false, hour: 22, minute: 30 },
  weighIn: { on: false, hour: 8, minute: 0 },
  water: { on: false, everyHours: 3, fromHour: 10, toHour: 21 },
};

export type ReminderKey = Exclude<keyof ReminderSettings, 'water'>;

/** Short, friendly copy. No em dashes. */
export const REMINDER_TEXT: Record<ReminderKey | 'water', { title: string; body: string }> = {
  breakfast: { title: 'Breakfast', body: 'What did you have for breakfast? Tap to log it.' },
  lunch: { title: 'Lunch', body: 'Time to log your lunch.' },
  dinner: { title: 'Dinner', body: 'Log your dinner while you remember it.' },
  evening: { title: 'Your day', body: 'Anything left to log today? Snacks and chai count too.' },
  weighIn: { title: 'Weigh-in', body: 'Weigh yourself before breakfast and log it.' },
  water: { title: 'Water', body: 'Have a glass of water.' },
};

export const REMINDER_LABEL: Record<ReminderKey, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  evening: 'Evening check-in',
  weighIn: 'Weigh-in',
};

export interface PlannedNotification extends TimeOfDay {
  id: string;
  title: string;
  body: string;
}

const clampHour = (h: unknown, d: number) =>
  typeof h === 'number' && Number.isInteger(h) && h >= 0 && h <= 23 ? h : d;
const clampMinute = (m: unknown, d: number) =>
  typeof m === 'number' && Number.isInteger(m) && m >= 0 && m <= 59 ? m : d;

/** Accepts whatever was stored (older/partial) and fills gaps with defaults. */
export function normalizeReminders(raw: unknown): ReminderSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<string, unknown>>;
  const simple = (key: ReminderKey): SimpleReminder => {
    const d = DEFAULT_REMINDERS[key];
    const v = (r[key] ?? {}) as Partial<SimpleReminder>;
    return {
      on: v.on === true,
      hour: clampHour(v.hour, d.hour),
      minute: clampMinute(v.minute, d.minute),
    };
  };
  const w = (r.water ?? {}) as Partial<WaterReminder>;
  const dw = DEFAULT_REMINDERS.water;
  const fromHour = clampHour(w.fromHour, dw.fromHour);
  return {
    breakfast: simple('breakfast'),
    lunch: simple('lunch'),
    dinner: simple('dinner'),
    evening: simple('evening'),
    weighIn: simple('weighIn'),
    water: {
      on: w.on === true,
      everyHours: w.everyHours === 2 || w.everyHours === 4 ? w.everyHours : 3,
      fromHour,
      toHour: clampHour(w.toHour, dw.toHour),
    },
  };
}

/** Every daily notification to schedule for these settings. */
export function plannedNotifications(s: ReminderSettings): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  for (const key of Object.keys(REMINDER_LABEL) as ReminderKey[]) {
    const r = s[key];
    if (r.on) out.push({ id: key, hour: r.hour, minute: r.minute, ...REMINDER_TEXT[key] });
  }
  if (s.water.on) {
    const { fromHour, toHour, everyHours } = s.water;
    const span = (toHour - fromHour + 24) % 24; // hours from "from" to "until", across midnight
    for (let k = 0; k <= span; k += everyHours) {
      const h = (fromHour + k) % 24;
      out.push({ id: `water-${h}`, hour: h, minute: 0, ...REMINDER_TEXT.water });
    }
  }
  return out;
}

export function formatTime({ hour, minute }: TimeOfDay): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

export const anyReminderOn = (s: ReminderSettings): boolean => plannedNotifications(s).length > 0;
