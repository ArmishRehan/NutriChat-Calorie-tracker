/**
 * Minimal typed subset of the Gemini Interactions API (REST, v1beta).
 * Docs: https://ai.google.dev/api-reference/interactions-api/create-interaction
 */

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mime_type: 'image/jpeg' | 'image/png' | 'image/webp' };

export interface InputStep {
  type: 'user_input' | 'model_output';
  content: ContentPart[];
}

export interface CreateInteractionRequest {
  model: string;
  input: string | InputStep[];
  system_instruction?: string;
  generation_config?: {
    thinking_level?: 'low' | 'medium' | 'high';
    max_output_tokens?: number;
  };
  response_format?: {
    type: 'text';
    mime_type: 'application/json';
    schema: Record<string, unknown>;
  };
  /** false = Google does not keep the interaction for later retrieval. */
  store?: boolean;
}

export interface InteractionResponse {
  id?: string;
  model?: string;
  status?: string;
  steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
  usage?: { total_input_tokens?: number; total_output_tokens?: number; total_tokens?: number };
}

/** Concatenates the text parts of all model_output steps. */
export function extractOutputText(res: InteractionResponse): string {
  return (res.steps ?? [])
    .filter((s) => s.type === 'model_output')
    .flatMap((s) => s.content ?? [])
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text as string)
    .join('');
}
