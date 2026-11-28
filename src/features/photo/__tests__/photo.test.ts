import { buildInputSteps, GeminiClient } from '@/ai/gemini/GeminiClient';
import { buildSystemInstruction } from '@/ai/prompts';
import { resizeFor } from '@/features/photo/resize';

jest.mock('@/ai/apiKeyStore', () => ({ getApiKey: async () => 'k' }));
jest.mock('@/db/apiUsageRepo', () => ({ incrementApiUsage: async () => undefined }));
jest.mock('@/stores/settingsStore', () => ({ useSettingsStore: { getState: () => ({}) } }));

// eslint-disable-next-line import/first
import { modelChainFor } from '@/ai';

const context = {
  nowText: 'Sat 28 Nov 2026, 13:05',
  logDayText: 'Sat 28 Nov 2026',
  pastDay: false,
  profile: null,
  targets: null,
  today: { kcalIn: 0, kcalOut: 0, proteinG: 0, carbsG: 0, fatG: 0, waterMl: 0 },
  draftOpen: false,
};

describe('photo resizing', () => {
  it('caps the longest side at 1024 px and keeps the aspect ratio', () => {
    expect(resizeFor(4000, 3000)).toEqual({ width: 1024, height: null });
    expect(resizeFor(3000, 4000)).toEqual({ width: null, height: 1024 });
  });
  it('leaves small photos alone', () => {
    expect(resizeFor(800, 600)).toBeNull();
  });
});

describe('photo model order', () => {
  const s = {
    modelId: 'gemini-3.6-flash',
    fallbackModelIds: ['gemini-3.5-flash-lite'],
    photoModelId: 'gemini-pro-x',
  };
  it('tries the accurate photo model first, then the normal chain', () => {
    expect(modelChainFor(s, true)).toEqual([
      'gemini-pro-x',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
    ]);
  });
  it('text never uses the photo model', () => {
    expect(modelChainFor(s, false)).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });
  it('no duplicates when the photo model equals the main model', () => {
    expect(modelChainFor({ ...s, photoModelId: 'gemini-3.6-flash' }, true)).toEqual([
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
    ]);
  });
});

describe('photo request', () => {
  it('attaches the JPEG to the latest user turn', () => {
    const steps = buildInputSteps({ message: '', context, history: [], imageBase64: 'QUJD' });
    const last = steps[steps.length - 1]!;
    expect(last.content).toContainEqual({ type: 'image', data: 'QUJD', mime_type: 'image/jpeg' });
    expect(JSON.stringify(last.content)).toContain('photo only');
  });

  it('sends the image in the HTTP body', async () => {
    let body: { input: { content: { type: string }[] }[] } | null = null;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(init.body as string);
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            steps: [{ type: 'model_output', content: [{ type: 'text', text: '{}' }] }],
          }),
      } as Response;
    }) as unknown as typeof fetch;
    const client = new GeminiClient({ apiKey: 'k', modelId: 'm', fetchImpl });
    // The fake reply is not valid analysis JSON; only the request body matters here.
    await client
      .analyse({ message: 'half plate', context, history: [], imageBase64: 'QUJD' })
      .catch(() => undefined);
    const types = body!.input.flatMap((s) => s.content.map((c) => c.type));
    expect(types).toContain('image');
  });

  it('the system prompt explains how to read a plate', () => {
    expect(buildSystemInstruction()).toMatch(/## Photos/);
    expect(buildSystemInstruction()).toMatch(/nutrition label/);
  });
});
