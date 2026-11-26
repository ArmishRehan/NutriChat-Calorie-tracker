import * as SecureStore from 'expo-secure-store';

/** The Gemini key lives only in the Android Keystore-backed SecureStore — never in SQLite or code. */
const KEY = 'gemini_api_key';

export async function getApiKey(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export async function setApiKey(value: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, value.trim());
}

export async function deleteApiKey(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}

/** "AIza…Xy9k" — enough to recognise the key without revealing it. */
export function maskKey(key: string): string {
  if (key.length <= 10) return '••••';
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

/** Cheap sanity check before hitting the network. Google keys are ~39 chars, URL-safe. */
export function looksLikeApiKey(value: string): boolean {
  return /^[A-Za-z0-9_-]{30,}$/.test(value.trim());
}
