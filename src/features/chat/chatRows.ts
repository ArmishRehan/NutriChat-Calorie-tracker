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

/**
 * Hides what the user threw away so the chat stays clean:
 * - a discarded/deleted card disappears together with the message(s) that produced it, and
 *   the earlier versions it replaced ("2 roti" → "actually 3 roti") with their messages;
 * - a replaced (superseded) card disappears, but the conversation stays.
 * Messages still waiting for a reply are always shown.
 */
export function visibleMessages(messages: ChatMessage[]): ChatMessage[] {
  const turnOf = new Map<number, number[]>(); // assistant id → its user message ids
  const replacedBy = new Map<number, number[]>(); // assistant id → cards it superseded
  let pendingUsers: number[] = [];
  for (const m of messages) {
    if (m.role === 'user') {
      pendingUsers.push(m.id);
      continue;
    }
    turnOf.set(m.id, pendingUsers);
    pendingUsers = [];
    const by = m.payload?.supersededBy;
    if (by) replacedBy.set(by, [...(replacedBy.get(by) ?? []), m.id]);
  }

  const hidden = new Set<number>();
  const visited = new Set<number>();
  const hideTurn = (id: number) => {
    if (visited.has(id)) return;
    visited.add(id);
    hidden.add(id);
    for (const u of turnOf.get(id) ?? []) hidden.add(u);
    for (const older of replacedBy.get(id) ?? []) hideTurn(older);
  };
  for (const m of messages) {
    if (m.role !== 'assistant' || m.cardState !== 'discarded') continue;
    if (m.payload?.supersededBy) hidden.add(m.id);
    else hideTurn(m.id);
  }
  return messages.filter((m) => !hidden.has(m.id));
}
