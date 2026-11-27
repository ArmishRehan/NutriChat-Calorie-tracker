/**
 * Provider-agnostic interface for the nutrition assistant. The rest of the app depends only on
 * this, so Gemini could be swapped for another provider by writing a new implementation.
 */
import type { PromptContext } from '@/ai/prompts';
import type { AnalysisResponse } from '@/ai/schema';

export interface ConnectionTestResult {
  ok: true;
  /** The model that actually answered (may be a fallback). */
  modelId: string;
  preferredModelId: string;
  latencyMs: number;
}

/** One previous turn. Assistant turns carry the JSON of their (possibly edited) result. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AnalyseRequest {
  message: string;
  context: PromptContext;
  /** Oldest first, excluding the current message. Keep it short (~6 turns). */
  history: ChatTurn[];
  /** Base64 JPEG for photo logging (Milestone 5). */
  imageBase64?: string;
}

export interface AnalyseResult {
  data: AnalysisResponse;
  usedModel: string;
  /** True if the first reply was invalid and a "fix your JSON" retry was needed. */
  repaired: boolean;
  /** Total time including fallbacks/retries. */
  latencyMs: number;
}

export interface NutritionAI {
  /** Makes a tiny request to verify the key + model. Throws AIError on failure. */
  testConnection(): Promise<ConnectionTestResult>;
  /** Interprets a chat message (and optional photo). Throws AIError on failure. */
  analyse(req: AnalyseRequest): Promise<AnalyseResult>;
}
