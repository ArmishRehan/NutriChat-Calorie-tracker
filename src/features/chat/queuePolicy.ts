import type { ChatMessage } from '@/db/chatRepo';

/**
 * A message that has waited longer than this is not sent automatically any more — otherwise
 * old attempts (e.g. "coffee" typed 5× while the AI was down) all get answered later, ahead of
 * what the user just typed. The user can still tap Retry.
 */
export const STALE_PENDING_MS = 15 * 60 * 1000;

export const STALE_ERROR = 'Not sent. It waited too long. Tap Retry to send it now, or Remove.';

/**
 * Marks a message waiting because no AI key is saved yet. It is sent automatically once the
 * user connects, however long that takes, so it never goes stale.
 */
export const NO_KEY_ERROR = 'no_key';

export function isStalePending(m: ChatMessage, now: number = Date.now()): boolean {
  if (m.role !== 'user' || m.status !== 'pending') return false;
  if (m.error === NO_KEY_ERROR) return false;
  const created = Date.parse(m.createdAt);
  return Number.isFinite(created) && now - created > STALE_PENDING_MS;
}
