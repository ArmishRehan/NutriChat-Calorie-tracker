import type { ChatMessage } from '@/db/chatRepo';

export type ChatRow =
  { kind: 'day'; key: string; date: string } | { kind: 'msg'; key: string; m: ChatMessage };

/**
 * Rows for the inverted chat list (newest first) with a day divider whenever the date changes.
 * Every key is guaranteed unique: a repeated message is skipped (and logged) instead of
 * triggering React's "two children with the same key" error.
 */
export function buildChatRows(messages: ChatMessage[]): ChatRow[] {
  const out: ChatRow[] = [];
  const seen = new Set<string>();
  let lastDate: string | null = null;
  for (const m of messages) {
    const key = `m-${String(m.id)}`;
    if (seen.has(key)) {
      console.warn('chat: skipped duplicate message', m.id, m.role, m.status);
      continue;
    }
    seen.add(key);
    if (m.date !== lastDate) {
      out.push({ kind: 'day', key: `day-${m.date}-${String(m.id)}`, date: m.date });
      lastDate = m.date;
    }
    out.push({ kind: 'msg', key, m });
  }
  return out.reverse();
}
