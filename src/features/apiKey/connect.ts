import { createAIClient } from '@/ai';
import { deleteApiKey, looksLikeApiKey, normalizeApiKey, setApiKey } from '@/ai/apiKeyStore';
import { checkReachability, explainReachability } from '@/ai/connectivity';
import { AIError, userMessage } from '@/ai/errors';
import type { ConnectionTestResult } from '@/ai/NutritionAI';
import { useAiKeyStore } from '@/features/apiKey/aiKeyStore';
import { connectKindFor, type ConnectKind } from '@/features/apiKey/connectResult';
import { useChatStore } from '@/features/chat/chatStore';

export interface ConnectOutcome {
  kind: ConnectKind;
  /** Technical detail for Settings > Advanced. */
  detail: string;
}

/** Full technical explanation of a failure, diagnosing network problems on the spot. */
export async function describeError(err: unknown): Promise<string> {
  if (err instanceof AIError) {
    if (err.kind === 'network') {
      const report = await checkReachability();
      return explainReachability(report, [err.message, err.detail].filter(Boolean).join(' '));
    }
    const head = err.kind === 'invalid_key' ? 'Google rejected this key.' : userMessage(err);
    // Google's own wording is often the most specific hint.
    const google =
      err.message && !head.includes(err.message) ? `\n\nGoogle says: ${err.message}` : '';
    const tech = err.detail ? `\n\nTechnical detail: ${err.detail}` : '';
    return `${head}${google}${tech}`;
  }
  return err instanceof Error ? err.message : String(err);
}

export function connectedText(r: ConnectionTestResult): string {
  const secs = (r.latencyMs / 1000).toFixed(1);
  return r.modelId === r.preferredModelId
    ? `Connected to ${r.modelId} in ${secs} s.`
    : `Connected in ${secs} s. ${r.preferredModelId} is busy right now, so ${r.modelId} answered. The app switches automatically.`;
}

/** After a key is saved: update the status everywhere and send messages that were waiting. */
function onKeySaved() {
  useAiKeyStore.getState().setHasKey(true);
  void useChatStore.getState().processQueue();
}

/**
 * Tests a pasted key and saves it only if it works (or if the test fails only on rate / quota
 * limits, which proves the key is valid).
 */
export async function connectKey(raw: string): Promise<ConnectOutcome> {
  const candidate = normalizeApiKey(raw);
  if (!looksLikeApiKey(candidate)) {
    return { kind: 'bad_key', detail: 'That doesn’t look like a complete API key.' };
  }
  try {
    const client = await createAIClient(candidate);
    const r = await client.testConnection();
    await setApiKey(candidate);
    useAiKeyStore.getState().setLastError(null);
    onKeySaved();
    return { kind: 'connected', detail: connectedText(r) };
  } catch (err) {
    const kind = connectKindFor(err);
    const detail = await describeError(err);
    if (kind === 'busy') {
      await setApiKey(candidate);
      onKeySaved();
    }
    useAiKeyStore.getState().setLastError(detail);
    return { kind, detail };
  }
}

/** Tests the saved key (Settings > Advanced). */
export async function testSavedKey(): Promise<{ ok: boolean; detail: string }> {
  try {
    const client = await createAIClient();
    const r = await client.testConnection();
    return { ok: true, detail: connectedText(r) };
  } catch (err) {
    const detail = await describeError(err);
    useAiKeyStore.getState().setLastError(detail);
    return { ok: false, detail };
  }
}

export async function removeKey(): Promise<void> {
  await deleteApiKey();
  useAiKeyStore.getState().setHasKey(false);
}
