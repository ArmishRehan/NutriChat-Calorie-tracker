import { AIError } from '@/ai/errors';

/** What the simple Connect screen shows. `busy` still means the key was saved. */
export type ConnectKind = 'connected' | 'busy' | 'bad_key' | 'offline' | 'failed';

export const CONNECT_TEXT: Record<ConnectKind, string> = {
  connected: 'Connected ✓',
  busy: 'Connected ✓ (Google is busy right now, that’s fine).',
  bad_key: 'That key didn’t work. Copy it again from AI Studio.',
  offline: 'No internet. Try again.',
  failed: 'Couldn’t connect right now. Try again in a minute.',
};

/** Maps a test failure to the plain result. Rate / quota limits prove the key is valid. */
export function connectKindFor(err: unknown): ConnectKind {
  if (!(err instanceof AIError)) return 'failed';
  switch (err.kind) {
    case 'rate_limited':
    case 'quota_exceeded':
      return 'busy';
    case 'invalid_key':
    case 'no_key':
      return 'bad_key';
    case 'network':
      return 'offline';
    default:
      return 'failed';
  }
}
