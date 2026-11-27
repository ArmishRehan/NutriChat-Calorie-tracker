import { getApiKey } from '@/ai/apiKeyStore';
import { AIError } from '@/ai/errors';
import { GeminiClient } from '@/ai/gemini/GeminiClient';
import { incrementApiUsage } from '@/db/apiUsageRepo';
import { useSettingsStore } from '@/stores/settingsStore';

/**
 * Builds a client from the stored key and the model ID in Settings.
 * Pass `apiKey` to test a key before saving it.
 */
export async function createAIClient(apiKey?: string): Promise<GeminiClient> {
  const key = apiKey ?? (await getApiKey());
  if (!key) throw new AIError('invalid_key', 'No Gemini API key saved yet.');
  const { modelId, fallbackModelIds } = useSettingsStore.getState();
  return new GeminiClient({
    apiKey: key,
    modelId,
    fallbackModelIds,
    onRequest: () => {
      incrementApiUsage().catch((err: unknown) => console.warn('usage counter failed', err));
    },
  });
}
