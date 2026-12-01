/** Provider-agnostic error categories the UI knows how to present. */
export type AIErrorKind =
  | 'no_key' // nothing saved yet: not an error the user caused, just "connect the AI"
  | 'invalid_key' // a key Google actually rejected
  | 'rate_limited' // per-minute limit: retry with backoff
  | 'quota_exceeded' // daily limit: don't retry
  | 'network' // offline / DNS: queue and retry later
  | 'timeout' // connected, but no reply in time
  | 'model_not_found'
  | 'blocked' // safety / content policy
  | 'bad_request'
  | 'server' // 5xx: retry
  | 'malformed_output'
  | 'unknown';

export class AIError extends Error {
  constructor(
    public readonly kind: AIErrorKind,
    message: string,
    public readonly status?: number,
    public readonly code?: string,
    /** Low-level cause (e.g. the native fetch error) for diagnostics. */
    public readonly detail?: string,
  ) {
    super(message);
    this.name = 'AIError';
  }

  get retryable(): boolean {
    return this.kind === 'rate_limited' || this.kind === 'server';
  }
}

export const NO_KEY_TEXT = 'Connect the AI to get estimates. It’s free and takes 2 minutes.';
export const BAD_KEY_TEXT = 'Your AI key isn’t working. Tap to fix.';

/** Friendly, user-facing text for each error kind. */
export function userMessage(err: AIError): string {
  switch (err.kind) {
    case 'no_key':
      return NO_KEY_TEXT;
    case 'invalid_key':
      return BAD_KEY_TEXT;
    case 'rate_limited':
      return 'Rate limit reached. Try again in a minute.';
    case 'quota_exceeded':
      return 'Daily Gemini quota used up. It resets at midnight Pacific time (around 12–1 pm in Pakistan).';
    case 'network':
      return 'No internet connection. Your message will be sent when you are back online.';
    case 'timeout':
      return 'Gemini took too long to answer. Try again in a moment.';
    case 'model_not_found':
      return 'The model ID in Settings was not found. Check the model name.';
    case 'blocked':
      return 'Gemini declined to answer that message. Try rephrasing it.';
    case 'malformed_output':
      return 'The AI reply could not be understood. You can enter the item manually.';
    case 'bad_request':
      return `Request rejected by Gemini: ${err.message}`;
    case 'server':
      return /demand|overloaded|unavailable/i.test(err.message)
        ? 'All Gemini models are busy right now (high demand). Try again in a minute.'
        : 'Gemini is having problems right now. Try again shortly.';
    default:
      return `Something went wrong: ${err.message}`;
  }
}

interface NewStyleError {
  code?: unknown;
  message?: unknown;
  status?: unknown;
  details?: unknown;
}

function extractErrorObject(body: unknown): NewStyleError | null {
  // Legacy Google RPC errors are sometimes wrapped in an array: [{ error: {...} }]
  const candidate = Array.isArray(body) ? body[0] : body;
  if (candidate && typeof candidate === 'object' && 'error' in candidate) {
    const e = (candidate as { error: unknown }).error;
    if (e && typeof e === 'object') return e as NewStyleError;
  }
  return null;
}

function detailReasons(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  return details
    .map((d) => (d && typeof d === 'object' && 'reason' in d ? String(d.reason) : null))
    .filter((r): r is string => r !== null);
}

const BLOCKED_CODES = new Set([
  'safety',
  'recitation',
  'language',
  'prohibited_content',
  'spii',
  'blocklist',
  'content_blocked',
]);

/**
 * Maps a Gemini HTTP error to an AIError. Handles both the Interactions API format
 * ({ error: { code: "rate_limit_exceeded", message } }) and the legacy Google RPC format
 * ([{ error: { code: 400, status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }]),
 * which is what an invalid key actually returns today.
 */
export function classifyGeminiError(status: number, body: unknown): AIError {
  const e = extractErrorObject(body);
  const code = typeof e?.code === 'string' ? e.code : undefined;
  const rpcStatus = typeof e?.status === 'string' ? e.status : undefined;
  const message =
    typeof e?.message === 'string' && e.message ? e.message : `HTTP ${status} from Gemini`;
  const reasons = detailReasons(e?.details);
  const tag = code ?? rpcStatus;

  if (
    status === 401 ||
    status === 403 ||
    code === 'authentication' ||
    code === 'permission_denied' ||
    reasons.includes('API_KEY_INVALID') ||
    reasons.includes('API_KEY_SERVICE_BLOCKED') ||
    rpcStatus === 'PERMISSION_DENIED' ||
    rpcStatus === 'UNAUTHENTICATED'
  ) {
    return new AIError('invalid_key', message, status, tag);
  }
  if (status === 429 || rpcStatus === 'RESOURCE_EXHAUSTED') {
    const daily =
      code === 'quota_exceeded' ||
      /per ?day|daily/i.test(message) ||
      reasons.includes('QUOTA_EXCEEDED');
    return new AIError(daily ? 'quota_exceeded' : 'rate_limited', message, status, tag);
  }
  if (code === 'model_not_found' || (status === 404 && /model/i.test(message))) {
    return new AIError('model_not_found', message, status, tag);
  }
  if (code && BLOCKED_CODES.has(code)) {
    return new AIError('blocked', message, status, tag);
  }
  if (status >= 500) {
    return new AIError('server', message, status, tag);
  }
  if (status >= 400) {
    return new AIError('bad_request', message, status, tag);
  }
  return new AIError('unknown', message, status, tag);
}
