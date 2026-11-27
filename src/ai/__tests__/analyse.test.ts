import { GeminiClient } from '@/ai/gemini/GeminiClient';
import { resetModelHealth } from '@/ai/modelHealth';
import type { AnalyseRequest } from '@/ai/NutritionAI';

beforeEach(() => resetModelHealth());

const GOOD_JSON = JSON.stringify({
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
      fiber_g: 6,
      sugar_g: 1,
      sodium_mg: 300,
      confidence: 'high',
      assumptions: null,
    },
  ],
  exercise_items: [],
  weight_kg: null,
  water_ml: null,
  clarifying_question: null,
  reply_text: 'Logged 2 roti.',
});

const reply = (text: string) =>
  ({
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({
        status: 'completed',
        steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
      }),
  }) as Response;

const REQ: AnalyseRequest = {
  message: '2 roti for lunch',
  history: [
    { role: 'assistant', text: 'orphan assistant turn' },
    { role: 'user', text: 'hi' },
    { role: 'assistant', text: '{"reply_text":"hello"}' },
  ],
  context: {
    nowText: 'Fri 27 Nov 2026, 13:05',
    logDayText: 'Fri 27 Nov 2026',
    pastDay: false,
    profile: null,
    targets: null,
    today: { kcalIn: 0, kcalOut: 0, proteinG: 0, carbsG: 0, fatG: 0, waterMl: 0 },
    draftOpen: false,
  },
};

function client(texts: string[]) {
  const bodies: Record<string, unknown>[] = [];
  const fetchImpl = (async (_u: string, init: RequestInit) => {
    bodies.push(JSON.parse(init.body as string));
    return reply(texts.shift() ?? '');
  }) as unknown as typeof fetch;
  return {
    c: new GeminiClient({
      apiKey: 'k',
      modelId: 'gemini-3.8-flash',
      fetchImpl,
      sleep: async () => undefined,
    }),
    bodies,
  };
}

describe('GeminiClient.analyse', () => {
  it('sends system instruction, JSON schema and a user-first history', async () => {
    const { c, bodies } = client([GOOD_JSON]);
    const r = await c.analyse(REQ);
    expect(r.data.food_items[0]!.name).toBe('Roti');
    expect(r.repaired).toBe(false);
    const body = bodies[0] as {
      system_instruction: string;
      response_format: { mime_type: string; schema: { type: string } };
      input: { type: string; content: { text: string }[] }[];
      store: boolean;
    };
    expect(body.system_instruction).toMatch(/nutrition-estimation assistant/);
    expect(body.response_format.mime_type).toBe('application/json');
    expect(body.response_format.schema.type).toBe('object');
    expect(body.store).toBe(false);
    expect(body.input.map((s) => s.type)).toEqual(['user_input', 'model_output', 'user_input']);
    expect(body.input[2]!.content[0]!.text).toMatch(
      /\[Context\][\s\S]*\[User message\]\n2 roti for lunch/,
    );
  });

  it('retries once with a "fix your JSON" turn when the reply is malformed', async () => {
    const { c, bodies } = client(['Sure! 2 roti is 240 kcal.', GOOD_JSON]);
    const r = await c.analyse(REQ);
    expect(r.repaired).toBe(true);
    expect(bodies).toHaveLength(2);
    const second = bodies[1] as { input: { type: string; content: { text: string }[] }[] };
    const last = second.input[second.input.length - 1]!;
    expect(last.content[0]!.text).toMatch(/could not be used \(Not valid JSON/);
    expect(second.input[second.input.length - 2]!.type).toBe('model_output');
  });

  it('gives up with malformed_output after the second bad reply', async () => {
    const { c, bodies } = client(['nope', '{"intent":"log_food"}']);
    await expect(c.analyse(REQ)).rejects.toMatchObject({ kind: 'malformed_output' });
    expect(bodies).toHaveLength(2);
  });
});
