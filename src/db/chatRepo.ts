import type { AnalysisResponse } from '@/ai/schema';
import { getDb } from '@/db/client';
import type { DraftCard } from '@/features/log/draft';
import { nowIso, toDateKey, type DateKey } from '@/utils/date';

export type MessageStatus = 'sent' | 'pending' | 'failed';
export type CardState = 'draft' | 'saved' | 'discarded';

/** What an assistant message carries: the AI reply plus the (editable) card built from it. */
export interface AssistantPayload {
  ai: AnalysisResponse;
  card: DraftCard;
  usedModel: string;
  /** How long the estimate took (ms). */
  latencyMs?: number;
  /** The photo this card was estimated from (stored in the app), if any. */
  photoUri?: string | null;
  /** Set when a later reply replaced this draft ("actually 3 roti"). */
  supersededBy?: number;
}

export interface ChatMessage {
  id: number;
  date: DateKey;
  role: 'user' | 'assistant';
  text: string | null;
  photoUri: string | null;
  payload: AssistantPayload | null;
  status: MessageStatus;
  cardState: CardState | null;
  error: string | null;
  createdAt: string;
}

interface Row {
  id: number;
  date: string;
  role: 'user' | 'assistant';
  text: string | null;
  photo_uri: string | null;
  parsed_json: string | null;
  status: MessageStatus;
  card_state: CardState | null;
  error: string | null;
  created_at: string;
}

function fromRow(r: Row): ChatMessage {
  let payload: AssistantPayload | null = null;
  if (r.parsed_json) {
    try {
      payload = JSON.parse(r.parsed_json) as AssistantPayload;
    } catch {
      payload = null; // corrupt row: show the text only
    }
  }
  return {
    id: r.id,
    date: r.date,
    role: r.role,
    text: r.text,
    photoUri: r.photo_uri,
    payload,
    status: r.status,
    cardState: r.card_state,
    error: r.error,
    createdAt: r.created_at,
  };
}

export async function insertMessage(m: {
  role: 'user' | 'assistant';
  text: string | null;
  photoUri?: string | null;
  payload?: AssistantPayload | null;
  status?: MessageStatus;
  cardState?: CardState | null;
  error?: string | null;
  date?: DateKey;
}): Promise<ChatMessage> {
  const db = await getDb();
  const createdAt = nowIso();
  const date = m.date ?? toDateKey();
  const res = await db.runAsync(
    `INSERT INTO chat_messages (date, role, text, photo_uri, parsed_json, status, card_state, error, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    date,
    m.role,
    m.text,
    m.photoUri ?? null,
    m.payload ? JSON.stringify(m.payload) : null,
    m.status ?? 'sent',
    m.cardState ?? null,
    m.error ?? null,
    createdAt,
  );
  return {
    id: res.lastInsertRowId,
    date,
    role: m.role,
    text: m.text,
    photoUri: m.photoUri ?? null,
    payload: m.payload ?? null,
    status: m.status ?? 'sent',
    cardState: m.cardState ?? null,
    error: m.error ?? null,
    createdAt,
  };
}

export async function updateMessage(
  id: number,
  patch: Partial<Pick<ChatMessage, 'status' | 'cardState' | 'error' | 'payload' | 'date'>>,
): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const args: (string | number | null)[] = [];
  if (patch.status !== undefined) {
    sets.push('status = ?');
    args.push(patch.status);
  }
  if (patch.date !== undefined) {
    sets.push('date = ?');
    args.push(patch.date);
  }
  if (patch.cardState !== undefined) {
    sets.push('card_state = ?');
    args.push(patch.cardState);
  }
  if (patch.error !== undefined) {
    sets.push('error = ?');
    args.push(patch.error);
  }
  if (patch.payload !== undefined) {
    sets.push('parsed_json = ?');
    args.push(patch.payload ? JSON.stringify(patch.payload) : null);
  }
  if (sets.length === 0) return;
  args.push(id);
  await db.runAsync(`UPDATE chat_messages SET ${sets.join(', ')} WHERE id = ?`, ...args);
}

export async function deleteMessage(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM chat_messages WHERE id = ?', id);
}

/** Most recent `limit` messages, returned oldest first. */
export async function listRecentMessages(limit = 200): Promise<ChatMessage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM chat_messages ORDER BY id DESC LIMIT ?',
    limit,
  );
  return rows.reverse().map(fromRow);
}

export async function getMessage(id: number): Promise<ChatMessage | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Row>('SELECT * FROM chat_messages WHERE id = ?', id);
  return r ? fromRow(r) : null;
}

/** All messages of one log day, oldest first. */
export async function listMessagesForDate(date: DateKey): Promise<ChatMessage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM chat_messages WHERE date = ? ORDER BY id ASC',
    date,
  );
  return rows.map(fromRow);
}

export async function listPendingMessages(): Promise<ChatMessage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    "SELECT * FROM chat_messages WHERE status = 'pending' ORDER BY id ASC",
  );
  return rows.map(fromRow);
}
