import { AIError, classifyGeminiError } from '@/ai/errors';
import type { CreateInteractionRequest, InteractionResponse } from '@/ai/gemini/interactions';
import type { ConnectionTestResult, NutritionAI } from '@/ai/NutritionAI';
import { withRetry } from '@/ai/retry';
import { GEMINI } from '@/config';

export interface GeminiClientOptions {
  apiKey: string;
  modelId: string;
  /** Called once per HTTP attempt (for the local daily request counter). */
  onRequest?: () => void;
  onRetry?: (err: AIError, attempt: number, delayMs: number) => void;
  fetchImpl?: typeof fetch;
  /** Injected in tests to skip real backoff delays. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Gemini via plain fetch to the Interactions REST endpoint. Chosen over the @google/genai SDK
 * because it has no Node/Web polyfill requirements under Hermes and gives us full control of
 * retries, timeouts and error mapping.
 */
export class GeminiClient implements NutritionAI {
  constructor(private readonly opts: GeminiClientOptions) {}

  get modelId(): string {
    return this.opts.modelId;
  }

  /** One HTTP call, no retries. Throws AIError. */
  private async createOnce(body: CreateInteractionRequest): Promise<InteractionResponse> {
    const doFetch = this.opts.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GEMINI.requestTimeoutMs);
    this.opts.onRequest?.();

    let res: Response;
    try {
      res = await doFetch(`${GEMINI.baseUrl}/interactions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.opts.apiKey,
          'Api-Revision': GEMINI.apiRevision,
        },
        body: JSON.stringify({ store: false, ...body }),
        signal: controller.signal,
      });
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      const detail = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      throw new AIError(
        'network',
        aborted
          ? `The request timed out after ${GEMINI.requestTimeoutMs / 1000} s.`
          : 'Network request failed.',
        undefined,
        aborted ? 'timeout' : 'fetch_failed',
        detail,
      );
    } finally {
      clearTimeout(timer);
    }

    let json: unknown = null;
    const raw = await res.text();
    try {
      json = raw ? JSON.parse(raw) : null;
    } catch {
      // non-JSON body (e.g. a proxy error page) — handled below
    }

    if (!res.ok) throw classifyGeminiError(res.status, json);
    if (!json || typeof json !== 'object') {
      throw new AIError('server', 'Gemini returned an empty or non-JSON response.', res.status);
    }
    return json as InteractionResponse;
  }

  /** Calls the API with exponential backoff on rate limits / 5xx (max GEMINI.maxAttempts). */
  async createInteraction(
    body: Omit<CreateInteractionRequest, 'model'>,
  ): Promise<InteractionResponse> {
    return withRetry(() => this.createOnce({ model: this.opts.modelId, ...body }), {
      maxAttempts: GEMINI.maxAttempts,
      shouldRetry: (err) => err instanceof AIError && err.retryable,
      sleep: this.opts.sleep,
      onRetry: (err, attempt, delay) => this.opts.onRetry?.(err as AIError, attempt, delay),
    });
  }

  async testConnection(): Promise<ConnectionTestResult> {
    const started = Date.now();
    await this.createInteraction({
      input: 'Reply with the single word OK.',
      generation_config: { thinking_level: 'low', max_output_tokens: 256 },
    });
    return { ok: true, modelId: this.opts.modelId, latencyMs: Date.now() - started };
  }
}
