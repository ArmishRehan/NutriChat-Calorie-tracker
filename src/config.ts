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
  /**
   * Used automatically when the preferred model is overloaded (503 "high demand"), slow or
   * rate-limited. Both are free-tier, support thinking, JSON output and images (checked Nov 2026).
   */
  defaultFallbackModelIds: ['gemini-3.6-flash', 'gemini-3.5-flash-lite'] as string[],
  /** Gemini 3.8 Flash supports low | medium | high ("minimal" errors). Low = fastest. */
  thinkingLevel: 'low' as const,
  /** Per model attempt; a timeout moves on to the next model in the chain. */
  requestTimeoutMs: 30_000,
  /** Photos take longer to upload and analyse. */
  photoTimeoutMs: 60_000,
  /** Photos are shrunk to this longest side and JPEG quality before upload. */
  photoMaxSidePx: 1024,
  photoJpegQuality: 0.7,
  /** Short timeout for "Test connection" so an overloaded model fails over quickly. */
  testTimeoutMs: 20_000,
  maxAttempts: 3,
} as const;

export const AI_STUDIO_URL = 'https://aistudio.google.com/api-keys';
