/**
 * App-wide constants. The model IDs here are *defaults* — both can be overridden in
 * Settings → AI model without rebuilding the app.
 *
 * Verified against https://ai.google.dev/gemini-api/docs (Nov 2026):
 *  - gemini-3.8-flash is the current Flash model and is on the free tier.
 *  - The Interactions API (POST /v1beta/interactions) is Google's recommended API.
 */
export const GEMINI = {
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  /** Pins request/response shape so a Google-side change can't silently break parsing. */
  apiRevision: '2026-05-20',
  defaultModelId: 'gemini-3.8-flash',
  /** Gemini 3.8 Flash supports low | medium | high ("minimal" errors). Low = fastest. */
  thinkingLevel: 'low' as const,
  requestTimeoutMs: 45_000,
  maxAttempts: 3,
} as const;

export const AI_STUDIO_URL = 'https://aistudio.google.com/api-keys';
