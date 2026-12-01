import type { ChatMessage } from '@/db/chatRepo';
import { isStalePending, NO_KEY_ERROR, STALE_PENDING_MS } from '@/features/chat/queuePolicy';

const NOW = Date.parse('2026-11-28T12:00:00Z');
const msg = (ageMs: number, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 1,
  date: '2026-11-28',
  role: 'user',
  text: 'coffee',
  photoUri: null,
  payload: null,
  status: 'pending',
  cardState: null,
  error: null,
  createdAt: new Date(NOW - ageMs).toISOString(),
  ...extra,
});

describe('isStalePending', () => {
  it('sends fresh messages (normal offline queue)', () => {
    expect(isStalePending(msg(60_000), NOW)).toBe(false);
  });
  it('stops old attempts from being answered later (the repeated-coffee bug)', () => {
    expect(isStalePending(msg(STALE_PENDING_MS + 1), NOW)).toBe(true);
  });
  it('never expires a message waiting for the AI to be connected', () => {
    expect(isStalePending(msg(STALE_PENDING_MS * 100, { error: NO_KEY_ERROR }), NOW)).toBe(false);
  });
  it('only applies to pending user messages', () => {
    expect(isStalePending(msg(STALE_PENDING_MS * 10, { status: 'failed' }), NOW)).toBe(false);
    expect(isStalePending(msg(STALE_PENDING_MS * 10, { role: 'assistant' }), NOW)).toBe(false);
  });
});
