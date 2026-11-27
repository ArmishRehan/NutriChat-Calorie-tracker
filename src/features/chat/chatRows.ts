import type { ChatMessage } from '@/db/chatRepo';

export interface ChatRow {
  key: string;
  m: ChatMessage;
}

/**
 * Rows for the inverted chat list (newest first). Every key is guaranteed unique: a repeated
 * message is skipped (and logged) instead of triggering React's "same key" error.
 */
export function buildChatRows(messages: ChatMessage[]): ChatRow[] {
  const out: ChatRow[] = [];
  const seen = new Set<string>();
  for (const m of messages) {
    const key = `m-${String(m.id)}`;
    if (seen.has(key)) {
      console.warn('chat: skipped duplicate message', m.id, m.role, m.status);
      continue;
    }
    seen.add(key);
    out.push({ key, m });
  }
  return out.reverse();
}
