import { buildContextBlock, buildSystemInstruction } from '@/ai/prompts';
import type { AnalysisResponse } from '@/ai/schema';
import type { ChatMessage } from '@/db/chatRepo';
import { totalsFromRows } from '@/db/logRepo';
import { buildHistory, buildPromptContext } from '@/features/chat/buildRequest';
import { cardFromAnalysis, editFood } from '@/features/log/draft';

const ai: AnalysisResponse = {
  intent: 'log_food',
  meal_type: 'lunch',
  replaces_draft: false,
  food_items: [
    {
      name: 'Roti',
      quantity: 2,
      unit: 'piece',
      estimated_grams: 120,
      calories: 240,
      protein_g: 8,
      carbs_g: 48,
      fat_g: 2,
      fiber_g: null,
      sugar_g: null,
      sodium_mg: null,
      confidence: 'high',
      assumptions: null,
    },
  ],
  exercise_items: [],
  weight_kg: null,
  water_ml: null,
  clarifying_question: null,
  reply_text: 'Logged 2 roti.',
};

const base = { date: '2026-11-27', photoUri: null, error: null, createdAt: '' };
const user = (id: number, text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  ...base,
  id,
  role: 'user',
  text,
  payload: null,
  status: 'sent',
  cardState: null,
  ...extra,
});
const assistant = (id: number, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  ...base,
  id,
  role: 'assistant',
  text: ai.reply_text,
  status: 'sent',
  cardState: 'draft',
  payload: { ai, card: cardFromAnalysis(ai), usedModel: 'gemini-3.8-flash' },
  ...extra,
});

describe('buildHistory', () => {
  it('includes the open draft as JSON so "actually 3 roti" can be applied', () => {
    const msgs = [
      user(1, '2 roti for lunch'),
      assistant(2),
      user(3, 'actually I had 3 roti', { status: 'pending' }),
    ];
    const { history, draftOpen } = buildHistory(msgs, msgs[2]!);
    expect(draftOpen).toBe(true);
    expect(history.map((h) => h.role)).toEqual(['user', 'assistant']);
    expect(JSON.parse(history[1]!.text).food_items[0].quantity).toBe(2);
  });

  it('sends the user-edited card, not the original AI numbers', () => {
    const a = assistant(2);
    a.payload!.card.foods[0] = editFood(a.payload!.card.foods[0]!, { quantity: 4 });
    const msgs = [user(1, '2 roti'), a, user(3, 'remove one', { status: 'pending' })];
    const { history } = buildHistory(msgs, msgs[2]!);
    expect(JSON.parse(history[1]!.text).food_items[0]).toMatchObject({
      quantity: 4,
      calories: 480,
    });
  });

  it('marks saved cards and reports no open draft', () => {
    const msgs = [
      user(1, '2 roti'),
      assistant(2, { cardState: 'saved' }),
      user(3, 'and chai', { status: 'pending' }),
    ];
    const { history, draftOpen } = buildHistory(msgs, msgs[2]!);
    expect(draftOpen).toBe(false);
    expect(JSON.parse(history[1]!.text).reply_text).toMatch(/SAVED/);
  });

  it('never sends the items of a saved card back (prevents the old breakfast reappearing)', () => {
    const msgs = [
      user(1, '2 roti for breakfast'),
      assistant(2, { cardState: 'saved' }),
      user(3, 'chicken karahi for lunch', { status: 'pending' }),
    ];
    const prev = JSON.parse(buildHistory(msgs, msgs[2]!).history[1]!.text);
    expect(prev.food_items).toEqual([]);
    expect(prev.reply_text).toContain(
      'ALREADY SAVED to the log (lunch): 2 piece Roti (240 kcal). Do not repeat these items.',
    );
  });

  it('only the latest draft carries items; an older unsaved draft is summarised', () => {
    const msgs = [
      user(1, '2 roti'),
      assistant(2),
      user(3, 'and a lassi'),
      assistant(4),
      user(5, 'x', { status: 'pending' }),
    ];
    const h = buildHistory(msgs, msgs[4]!).history;
    expect(JSON.parse(h[1]!.text).food_items).toEqual([]);
    expect(JSON.parse(h[3]!.text).food_items).toHaveLength(1);
  });

  it('skips failed messages, superseded drafts, other days, and keeps only the last 6 turns', () => {
    const msgs: ChatMessage[] = [
      user(1, 'yesterday', { date: '2026-11-26' }),
      user(2, 'oops', { status: 'failed' }),
      assistant(3, {
        cardState: 'discarded',
        payload: { ai, card: cardFromAnalysis(ai), usedModel: 'x', supersededBy: 5 },
      }),
      ...Array.from({ length: 8 }, (_, i) => user(10 + i, `msg ${i}`)),
      user(30, 'now', { status: 'pending' }),
    ];
    const { history } = buildHistory(msgs, msgs[msgs.length - 1]!);
    expect(history).toHaveLength(6);
    expect(history.map((h) => h.text)).toEqual([
      'msg 2',
      'msg 3',
      'msg 4',
      'msg 5',
      'msg 6',
      'msg 7',
    ]);
  });

  it('never starts with the current message itself', () => {
    const msgs = [user(1, 'hello', { status: 'pending' })];
    expect(buildHistory(msgs, msgs[0]!).history).toEqual([]);
  });
});

describe('prompt context', () => {
  const args: Parameters<typeof buildPromptContext>[0] = {
    now: new Date(2026, 10, 27, 13, 5),
    logDay: '2026-11-27',
    currentDay: '2026-11-27',
    profile: {
      name: 'Secret Name',
      sex: 'male',
      dateOfBirth: '1995-03-10',
      heightCm: 175,
      activityLevel: 'light',
      goal: 'lose',
      targetRateKgPerWeek: 0.5,
      targetWeightKg: 75,
    },
    weightKg: 82.5,
    targets: { kcal: 2100, proteinG: 132, carbsG: 230, fatG: 64, waterMl: 2750 },
    today: {
      kcalIn: 640,
      kcalOut: 190,
      proteinG: 30,
      carbsG: 80,
      fatG: 20,
      fiberG: 5,
      waterMl: 500,
    },
    draftOpen: true,
  };
  const ctx = buildPromptContext(args);

  it('contains the numbers the model needs, including weight for exercise', () => {
    const text = buildContextBlock(ctx);
    expect(text).toMatch(/male, 31 y, 175 cm, 82.5 kg/);
    expect(text).toMatch(/2100 kcal/);
    expect(text).toMatch(/640 kcal eaten, 190 kcal exercise/);
    // Full words: "fat" and "fibre" can't be confused the way "F" and "F" could.
    expect(text).toMatch(/fat 20 g, fibre 5 g/);
    expect(text).not.toMatch(/\bF \d/);
    expect(text).toMatch(/UNSAVED draft/);
  });

  it('tells the model which day is being logged', () => {
    expect(buildContextBlock(ctx)).toMatch(/Logging for: Fri,? 27 Nov 2026 \(the user's current/);
    const past = buildContextBlock(
      buildPromptContext({ ...args, logDay: '2026-11-25', currentDay: '2026-11-27' }),
    );
    expect(past).toMatch(/EARLIER day: Wed,? 25 Nov 2026/);
  });

  it("tells the model the user's glass size", () => {
    expect(buildContextBlock(buildPromptContext({ ...args, glassMl: 330 }))).toMatch(
      /glass of water = 330 ml/,
    );
  });

  it('never includes the user name', () => {
    expect(buildContextBlock(ctx)).not.toMatch(/Secret/);
    expect(JSON.stringify(ctx)).not.toMatch(/Secret/);
  });

  it('system instruction embeds the portion table and key rules', () => {
    const s = buildSystemInstruction();
    expect(s).toMatch(/katori/);
    expect(s).toMatch(/roti \/ chapati/);
    expect(s).toMatch(/replaces_draft = true/);
    expect(s).toMatch(/MET/);
    expect(s).toMatch(/doctor/);
  });
});

describe('daily totals', () => {
  it('treats SUM over no rows (NULL) as zero', () => {
    expect(
      totalsFromRows(
        { kcal: null, p: null, c: null, f: null, fib: null },
        { kcal: null },
        { ml: null },
      ),
    ).toEqual({
      kcalIn: 0,
      kcalOut: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      waterMl: 0,
    });
  });

  it('rounds kcal to whole numbers and macros to 1 decimal', () => {
    expect(
      totalsFromRows(
        { kcal: 1234.6, p: 80.04, c: 150.25, f: 40.96, fib: 12.35 },
        { kcal: 190.4 },
        { ml: 750 },
      ),
    ).toEqual({
      kcalIn: 1235,
      kcalOut: 190,
      proteinG: 80,
      carbsG: 150.3,
      fatG: 41,
      fiberG: 12.4,
      waterMl: 750,
    });
  });
});
