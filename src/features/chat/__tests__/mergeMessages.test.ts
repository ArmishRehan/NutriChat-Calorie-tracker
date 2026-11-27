import type { ChatMessage } from '@/db/chatRepo';
import { mergeMessages } from '@/features/chat/mergeMessages';

const msg = (id: number, text = `m${id}`): ChatMessage => ({
  id,
  date: '2026-11-28',
  role: 'user',
  text,
  photoUri: null,
  payload: null,
  status: 'sent',
  cardState: null,
  error: null,
  createdAt: '',
});

describe('mergeMessages', () => {
  it('never duplicates a message that arrives twice (duplicate React key bug)', () => {
    const merged = mergeMessages([msg(1), msg(2)], [msg(2, 'newer'), msg(3)]);
    expect(merged.map((m) => m.id)).toEqual([1, 2, 3]);
    expect(merged[1]!.text).toBe('newer');
  });

  it('keeps oldest-first order', () => {
    expect(mergeMessages([msg(5)], [msg(2), msg(9)]).map((m) => m.id)).toEqual([2, 5, 9]);
  });
});
