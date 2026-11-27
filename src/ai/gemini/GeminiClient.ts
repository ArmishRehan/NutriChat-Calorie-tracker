import { AIError, classifyGeminiError } from '@/ai/errors';
import type { CreateInteractionRequest, InteractionResponse } from '@/ai/gemini/interactions';
import type { ConnectionTestResult, NutritionAI } from '@/ai/NutritionAI';
import { withRetry } from '@/ai/retry';
import { GEMINI } from '@/config';

export interface GeminiClientOptions {
  apiKey: string;
  /** Preferred model. */
  modelId: string;
  /** Tried in order when the preferred model is overloaded, times out or is unavailable. */
  fallbackModelIds?: string[];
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

  /** Preferred model first, then fallbacks, de-duplicated. */
  get modelChain(): string[] {
    return [...new Set([this.opts.modelId, ...(this.opts.fallbackModelIds ?? [])])].filter(
      (m) => m.trim() !== '',
    );
  }

  /** One HTTP call, no retries. Throws AIError. */
  private async createOnce(
    body: CreateInteractionRequest,
    timeoutMs: number = GEMINI.requestTimeoutMs,
  ): Promise<InteractionResponse> {
    const doFetch = this.opts.fetchImpl ?? fetch;
    const controller = new AbortController();
    // Track the timeout ourselves: expo/fetch (the global fetch since SDK 58) reports an abort as
    // a generic "fetch failed: Fetch request has been canceled" Error, not a DOM AbortError.
    let timedOut = false;
    const started = Date.now();
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    this.opts.onRequest?.();

    let res: Response;
    let raw: string;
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
      raw = await res.text(); // inside the timeout too: a stalled body must not hang forever
    } catch (err) {
      const elapsed = ((Date.now() - started) / 1000).toFixed(1);
      const detail = `${err instanceof Error ? `${err.name}: ${err.message}` : String(err)} (after ${elapsed} s)`;
      if (timedOut) {
        throw new AIError(
          'timeout',
          `${body.model} didn't answer within ${timeoutMs / 1000} s.`,
          undefined,
          'timeout',
          detail,
        );
      }
      throw new AIError('network', 'Network request failed.', undefined, 'fetch_failed', detail);
    } finally {
      clearTimeout(timer);
    }

    let json: unknown = null;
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

  /**
   * Sends the request down the model chain: on an overloaded (503), timed-out, rate-limited,
   * quota-exhausted or unknown model it moves straight to the next model (free-tier limits are
   * per model). If the whole chain fails with a temporary error, the chain is retried with
   * exponential backoff, up to GEMINI.maxAttempts rounds.
   */
  async createInteraction(
    body: Omit<CreateInteractionRequest, 'model'>,
    options: { timeoutMs?: number } = {},
  ): Promise<InteractionResponse & { usedModel: string }> {
    const chain = this.modelChain;
    return withRetry(
      async () => {
        let lastError: AIError | null = null;
        for (const model of chain) {
          try {
            const res = await this.createOnce({ model, ...body }, options.timeoutMs);
            return { ...res, usedModel: model };
          } catch (err) {
            if (!(err instanceof AIError) || !shouldFallBack(err)) throw err;
            lastError = err;
          }
        }
        throw lastError ?? new AIError('unknown', 'No Gemini model configured.');
      },
      {
        maxAttempts: GEMINI.maxAttempts,
        shouldRetry: (err) => err instanceof AIError && err.retryable,
        sleep: this.opts.sleep,
        onRetry: (err, attempt, delay) => this.opts.onRetry?.(err as AIError, attempt, delay),
      },
    );
  }

  async testConnection(): Promise<ConnectionTestResult> {
    const started = Date.now();
    const res = await this.createInteraction(
      {
        input: 'Reply with the single word OK.',
        generation_config: { thinking_level: 'low', max_output_tokens: 256 },
      },
      { timeoutMs: GEMINI.testTimeoutMs },
    );
    return {
      ok: true,
      modelId: res.usedModel,
      preferredModelId: this.opts.modelId,
      latencyMs: Date.now() - started,
    };
  }
}

/** Errors that another model might not have. Invalid key, safety blocks etc. are final. */
function shouldFallBack(err: AIError): boolean {
  switch (err.kind) {
    case 'server':
    case 'timeout':
    case 'rate_limited':
    case 'quota_exceeded':
    case 'model_not_found':
      return true;
    case 'bad_request':
      // e.g. a fallback model rejecting a generation_config option it doesn't support
      return /thinking|not supported|unsupported/i.test(err.message);
    default:
      return false;
  }
}
