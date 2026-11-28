import { getApiKey } from '@/ai/apiKeyStore';
import { AIError } from '@/ai/errors';
import { GeminiClient } from '@/ai/gemini/GeminiClient';
import { incrementApiUsage } from '@/db/apiUsageRepo';
import { useSettingsStore } from '@/stores/settingsStore';

/**
 * Builds a client from the stored key and the model ID in Settings.
 * Pass `apiKey` to test a key before saving it.
 */
export async function createAIClient(
  apiKey?: string,
  opts: { forPhoto?: boolean } = {},
): Promise<GeminiClient> {
  const key = apiKey ?? (await getApiKey());
  if (!key) throw new AIError('invalid_key', 'No Gemini API key saved yet.');
  const { modelId, fallbackModelIds, photoModelId } = useSettingsStore.getState();
  const chain = modelChainFor({ modelId, fallbackModelIds, photoModelId }, !!opts.forPhoto);
  return new GeminiClient({
    apiKey: key,
    modelId: chain[0]!,
    fallbackModelIds: chain.slice(1),
    onRequest: () => {
      incrementApiUsage().catch((err: unknown) => console.warn('usage counter failed', err));
    },
  });
}

/**
 * Model order for a request. Photos try the optional "accurate mode" photo model first, then
 * the normal chain, so a photo still gets an answer if that model is busy or not on the free tier.
 */
export function modelChainFor(
  s: { modelId: string; fallbackModelIds: string[]; photoModelId: string | null },
  forPhoto: boolean,
): string[] {
  const order = [
    ...(forPhoto && s.photoModelId ? [s.photoModelId] : []),
    s.modelId,
    ...s.fallbackModelIds,
  ];
  return order.filter((m, i) => m && order.indexOf(m) === i);
}
