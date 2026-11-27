import type { ChatMessage } from '@/db/chatRepo';
import { toDateKey, type DateKey } from '@/utils/date';

/**
 * A message that has waited longer than this is not sent automatically any more — otherwise
 * old attempts (e.g. "coffee" typed 5× while the AI was down) all get answered later, ahead of
 * what the user just typed. The user can still tap Retry.
 */
export const STALE_PENDING_MS = 15 * 60 * 1000;

export const STALE_ERROR = 'Not sent — it waited too long. Tap Retry to send it now, or Remove.';

export function isStalePending(m: ChatMessage, now: number = Date.now()): boolean {
  if (m.role !== 'user' || m.status !== 'pending') return false;
  const created = Date.parse(m.createdAt);
  return Number.isFinite(created) && now - created > STALE_PENDING_MS;
}

function messageAge(m: ChatMessage, now: number): number {
  const created = Date.parse(m.createdAt);
  return Number.isFinite(created) ? now - created : 0;
}

/**
 * Which day an AI reply belongs to. Normally the day the user typed it (so a meal sent offline
 * at 23:55 stays on that day). A message that waited longer than the offline window (e.g. an old
 * attempt the user retried) is about *now*, so it goes to today.
 */
export function replyDateFor(userMsg: ChatMessage, now: Date = new Date()): DateKey {
  return messageAge(userMsg, now.getTime()) > STALE_PENDING_MS ? toDateKey(now) : userMsg.date;
}

/**
 * The day a card is saved to: the day the reply was created. Fixes cards that older versions
 * attached to the day of a long-forgotten attempt (saving them left today's total unchanged).
 */
export function saveDateFor(card: ChatMessage): DateKey {
  const created = Date.parse(card.createdAt);
  return Number.isFinite(created) ? toDateKey(new Date(created)) : card.date;
}
