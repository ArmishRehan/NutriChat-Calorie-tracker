import { AIError, BAD_KEY_TEXT, classifyGeminiError, NO_KEY_TEXT, userMessage } from '@/ai/errors';

/** Captured verbatim from the live endpoint with a bad key (Nov 2026). */
const REAL_INVALID_KEY_BODY = [
  {
    error: {
      code: 400,
      message: 'API key not valid. Please pass a valid API key.',
      status: 'INVALID_ARGUMENT',
      details: [
        {
          '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
          reason: 'API_KEY_INVALID',
          domain: 'googleapis.com',
          metadata: { service: 'generativelanguage.googleapis.com' },
        },
      ],
    },
  },
];

const iErr = (code: string, message = 'msg') => ({ error: { code, message } });

describe('classifyGeminiError', () => {
  it('detects an invalid key from the real legacy 400 response', () => {
    const e = classifyGeminiError(400, REAL_INVALID_KEY_BODY);
    expect(e.kind).toBe('invalid_key');
    expect(e.message).toBe('API key not valid. Please pass a valid API key.');
  });

  it('detects documented auth errors', () => {
    expect(classifyGeminiError(401, iErr('authentication')).kind).toBe('invalid_key');
    expect(classifyGeminiError(403, iErr('permission_denied')).kind).toBe('invalid_key');
  });

  it('separates per-minute rate limits from daily quota', () => {
    const rl = classifyGeminiError(429, iErr('rate_limit_exceeded'));
    expect(rl.kind).toBe('rate_limited');
    expect(rl.retryable).toBe(true);

    const q = classifyGeminiError(429, iErr('quota_exceeded'));
    expect(q.kind).toBe('quota_exceeded');
    expect(q.retryable).toBe(false);
  });

  it('handles legacy RESOURCE_EXHAUSTED', () => {
    const body = {
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        message: 'Quota exceeded for requests per minute',
      },
    };
    expect(classifyGeminiError(429, body).kind).toBe('rate_limited');
    const daily = {
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        message: 'Quota exceeded: requests per day',
      },
    };
    expect(classifyGeminiError(429, daily).kind).toBe('quota_exceeded');
  });

  it('maps model_not_found, safety blocks and server errors', () => {
    expect(classifyGeminiError(404, iErr('model_not_found')).kind).toBe('model_not_found');
    expect(classifyGeminiError(400, iErr('safety')).kind).toBe('blocked');
    const s = classifyGeminiError(503, iErr('service_unavailable'));
    expect(s.kind).toBe('server');
    expect(s.retryable).toBe(true);
  });

  it('copes with non-JSON / empty bodies', () => {
    const e = classifyGeminiError(502, null);
    expect(e.kind).toBe('server');
    expect(e.message).toBe('HTTP 502 from Gemini');
    expect(classifyGeminiError(400, '<html>').kind).toBe('bad_request');
  });

  it('produces friendly messages', () => {
    expect(userMessage(new AIError('invalid_key', 'x'))).toBe(BAD_KEY_TEXT);
    // No key yet is not an error the user made: no "invalid" wording.
    expect(userMessage(new AIError('no_key', 'x'))).toBe(NO_KEY_TEXT);
    expect(NO_KEY_TEXT).not.toMatch(/invalid/i);
    expect(userMessage(new AIError('rate_limited', 'x'))).toMatch(/minute/);
  });
});
