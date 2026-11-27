import type { ChatMessage } from '@/db/chatRepo';
import {
  isStalePending,
  replyDateFor,
  saveDateFor,
  STALE_PENDING_MS,
} from '@/features/chat/queuePolicy';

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
  it('only applies to pending user messages', () => {
    expect(isStalePending(msg(STALE_PENDING_MS * 10, { status: 'failed' }), NOW)).toBe(false);
    expect(isStalePending(msg(STALE_PENDING_MS * 10, { role: 'assistant' }), NOW)).toBe(false);
  });
});

describe('which day entries go to', () => {
  it('keeps the typed day inside the offline window (23:55 meal stays on that day)', () => {
    const now = new Date(2026, 10, 28, 0, 5);
    const m = msg(0, {
      date: '2026-11-27',
      createdAt: new Date(2026, 10, 27, 23, 55).toISOString(),
    });
    expect(replyDateFor(m, now)).toBe('2026-11-27');
  });
  it('an old attempt answered today belongs to today (saving must reduce today’s total)', () => {
    const now = new Date(2026, 10, 28, 9, 0);
    const m = msg(0, {
      date: '2026-11-27',
      createdAt: new Date(2026, 10, 27, 20, 0).toISOString(),
    });
    expect(replyDateFor(m, now)).toBe('2026-11-28');
  });
  it('a card saves to the day it was created, fixing cards stuck on an old day', () => {
    const card = msg(0, {
      role: 'assistant',
      date: '2026-11-27',
      createdAt: new Date(2026, 10, 28, 9, 0).toISOString(),
    });
    expect(saveDateFor(card)).toBe('2026-11-28');
  });
});
