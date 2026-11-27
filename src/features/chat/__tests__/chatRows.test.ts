import type { ChatMessage } from '@/db/chatRepo';
import { buildChatRows } from '@/features/chat/chatRows';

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
