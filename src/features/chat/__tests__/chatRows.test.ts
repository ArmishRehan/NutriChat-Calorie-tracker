import type { ChatMessage } from '@/db/chatRepo';
import { buildChatRows } from '@/features/chat/chatRows';

const msg = (id: number, date = '2026-11-28'): ChatMessage => ({
  id,
  date,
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
    const rows = buildChatRows([msg(1, '2026-11-27'), msg(2), msg(2), msg(3, '2026-11-27')]);
    const keys = rows.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(rows.filter((r) => r.kind === 'msg')).toHaveLength(3);
    warn.mockRestore();
  });

  it('is newest first with a divider when the day changes', () => {
    const rows = buildChatRows([msg(1, '2026-11-27'), msg(2)]);
    expect(rows.map((r) => r.key)).toEqual(['m-2', 'day-2026-11-28-2', 'm-1', 'day-2026-11-27-1']);
  });
});
