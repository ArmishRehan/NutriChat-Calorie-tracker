import type { ChatMessage } from '@/db/chatRepo';
import { buildChatRows, visibleMessages } from '@/features/chat/chatRows';

const msg = (id: number): ChatMessage => ({
  id,
  date: '2026-11-28',
  role: 'user',
  text: `m${id}`,
  photoUri: null,
  payload: null,
  status: 'sent',
  cardState: null,
  error: null,
  createdAt: '',
});

describe('buildChatRows', () => {
  it('always produces unique keys, even if a message is present twice', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const rows = buildChatRows([msg(1), msg(2), msg(2), msg(3)]);
    const keys = rows.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(rows).toHaveLength(3);
    warn.mockRestore();
  });

  it('is newest first', () => {
    expect(buildChatRows([msg(1), msg(2)]).map((r) => r.key)).toEqual(['m-2', 'm-1']);
  });
});

describe('visibleMessages (clean chat after discard/delete)', () => {
  const user = (id: number): ChatMessage => msg(id);
  const card = (
    id: number,
    cardState: ChatMessage['cardState'],
    supersededBy?: number,
  ): ChatMessage => ({
    ...msg(id),
    role: 'assistant',
    cardState,
    payload: supersededBy
      ? ({ supersededBy } as unknown as ChatMessage['payload'])
      : ({} as unknown as ChatMessage['payload']),
  });
  const ids = (ms: ChatMessage[]) => ms.map((m) => m.id);

  it('removes a discarded card and the message that produced it', () => {
    expect(
      ids(visibleMessages([user(1), card(2, 'saved'), user(3), card(4, 'discarded')])),
    ).toEqual([1, 2]);
  });

  it('hides a replaced card but keeps the conversation', () => {
    const ms = [user(1), card(2, 'discarded', 4), user(3), card(4, 'draft')];
    expect(ids(visibleMessages(ms))).toEqual([1, 3, 4]);
  });

  it('deleting a corrected card also removes the versions it replaced', () => {
    const ms = [user(1), card(2, 'discarded', 4), user(3), card(4, 'discarded'), user(5)];
    expect(ids(visibleMessages(ms))).toEqual([5]);
  });
});
