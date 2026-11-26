import * as SecureStore from 'expo-secure-store';

/** The Gemini key lives only in the Android Keystore-backed SecureStore — never in SQLite or code. */
const KEY = 'gemini_api_key';

/**
 * Strips whitespace anywhere in the pasted text (copying from a browser on a phone can add
 * spaces or line breaks).
 */
export function normalizeApiKey(value: string): string {
  return value.replace(/\s+/g, '');
}

export async function getApiKey(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export async function setApiKey(value: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, normalizeApiKey(value));
}

export async function deleteApiKey(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}

/** First and last 4 characters — enough to recognise the key without revealing it. */
export function maskKey(key: string): string {
  if (key.length <= 10) return '••••';
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

/**
 * Loose sanity check before hitting the network. Since 28 May 2026 AI Studio issues
 * "authorization keys" whose format differs from the old `AIza…` standard keys, so we don't
 * check a prefix — the connection test is the real validation. We only require printable ASCII
 * (HTTP headers can't carry anything else) and a plausible length.
 */
export function looksLikeApiKey(value: string): boolean {
  return /^[\x21-\x7E]{20,512}$/.test(normalizeApiKey(value));
}
