/**
 * Provider-agnostic interface for the nutrition assistant. The rest of the app depends only on
 * this, so Gemini could be swapped for another provider by writing a new implementation.
 * Milestone 3 adds `analyse(...)` for chat/photo logging.
 */
export interface ConnectionTestResult {
  ok: true;
  /** The model that actually answered (may be a fallback). */
  modelId: string;
  preferredModelId: string;
  latencyMs: number;
}

export interface NutritionAI {
  /** Makes a tiny request to verify the key + model. Throws AIError on failure. */
  testConnection(): Promise<ConnectionTestResult>;
}
