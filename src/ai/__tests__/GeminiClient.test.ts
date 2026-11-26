import { AIError } from '@/ai/errors';
import { GeminiClient } from '@/ai/gemini/GeminiClient';
import { extractOutputText } from '@/ai/gemini/interactions';

const OK_BODY = {
  id: 'v1_x',
  model: 'gemini-3.8-flash',
  status: 'completed',
  steps: [{ type: 'model_output', content: [{ type: 'text', text: 'OK' }] }],
};

function response(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  } as Response;
}

function makeClient(responses: (Response | Error)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error('no more responses');
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof fetch;
  const onRequest = jest.fn();
  const client = new GeminiClient({
    apiKey: 'AIzaTEST',
    modelId: 'gemini-3.8-flash',
    fetchImpl,
    onRequest,
    sleep: async () => undefined,
  });
  return { client, calls, onRequest };
}

describe('GeminiClient', () => {
  it('sends a well-formed Interactions API request', async () => {
    const { client, calls } = makeClient([response(200, OK_BODY)]);
    const r = await client.testConnection();
    expect(r.ok).toBe(true);
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0]!;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('AIzaTEST');
    expect(headers['Api-Revision']).toBe('2026-05-20');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('gemini-3.8-flash');
    expect(body.store).toBe(false);
    expect(body.generation_config.thinking_level).toBe('low');
  });

  it('maps a bad key to invalid_key without retrying', async () => {
    const { client, calls } = makeClient([
      response(400, [
        {
          error: {
            code: 400,
            message: 'API key not valid.',
            status: 'INVALID_ARGUMENT',
            details: [{ reason: 'API_KEY_INVALID' }],
          },
        },
      ]),
    ]);
    await expect(client.testConnection()).rejects.toMatchObject({ kind: 'invalid_key' });
    expect(calls).toHaveLength(1);
  });

  it('retries a 429 rate limit and then succeeds, counting each attempt', async () => {
    const rl = { error: { code: 'rate_limit_exceeded', message: 'slow down' } };
    const { client, calls, onRequest } = makeClient([
      response(429, rl),
      response(429, rl),
      response(200, OK_BODY),
    ]);
    await expect(client.testConnection()).resolves.toMatchObject({ ok: true });
    expect(calls).toHaveLength(3);
    expect(onRequest).toHaveBeenCalledTimes(3);
  });

  it('gives up after 3 attempts', async () => {
    const err = { error: { code: 'service_unavailable', message: 'down' } };
    const { client, calls } = makeClient([
      response(503, err),
      response(503, err),
      response(503, err),
    ]);
    await expect(client.testConnection()).rejects.toMatchObject({ kind: 'server' });
    expect(calls).toHaveLength(3);
  });

  it('does not retry the daily quota', async () => {
    const { client, calls } = makeClient([
      response(429, { error: { code: 'quota_exceeded', message: 'daily' } }),
    ]);
    await expect(client.testConnection()).rejects.toMatchObject({ kind: 'quota_exceeded' });
    expect(calls).toHaveLength(1);
  });

  it('reports a timeout even though expo/fetch throws a generic "canceled" Error', async () => {
    jest.useFakeTimers();
    try {
      // Mimics expo/fetch: on abort it rejects with a plain Error, not a DOM AbortError.
      const fetchImpl = ((_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new Error('fetch failed: Fetch request has been canceled')),
          );
        })) as unknown as typeof fetch;
      const client = new GeminiClient({ apiKey: 'k', modelId: 'm', fetchImpl });
      const pending = client.testConnection().catch((x: unknown) => x);
      await jest.advanceTimersByTimeAsync(45_000);
      const e = (await pending) as AIError;
      expect(e).toBeInstanceOf(AIError);
      expect(e.kind).toBe('timeout');
      expect(e.detail).toMatch(/Fetch request has been canceled \(after 45\.0 s\)/);
    } finally {
      jest.useRealTimers();
    }
  });

  it('maps fetch failures to network errors', async () => {
    const { client } = makeClient([new TypeError('Network request failed')]);
    const e = await client.testConnection().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(AIError);
    expect((e as AIError).kind).toBe('network');
  });

  it('treats a non-JSON success body as a (retryable) server error', async () => {
    const html = () => response(200, '<html>oops</html>');
    const { client, calls } = makeClient([html(), html(), html()]);
    await expect(client.testConnection()).rejects.toMatchObject({ kind: 'server' });
    expect(calls).toHaveLength(3);
  });
});

describe('extractOutputText', () => {
  it('joins model_output text parts and ignores other steps', () => {
    expect(
      extractOutputText({
        steps: [
          { type: 'thought', content: [{ type: 'text', text: 'hmm' }] },
          { type: 'model_output', content: [{ type: 'text', text: '{"a":' }] },
          { type: 'model_output', content: [{ type: 'text', text: '1}' }] },
        ],
      }),
    ).toBe('{"a":1}');
  });
});
