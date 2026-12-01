import { AIError } from '@/ai/errors';
import { CONNECT_TEXT, connectKindFor } from '@/features/apiKey/connectResult';

describe('connectKindFor', () => {
  it('treats rate and quota limits as a valid key (Google is just busy)', () => {
    expect(connectKindFor(new AIError('rate_limited', 'x'))).toBe('busy');
    expect(connectKindFor(new AIError('quota_exceeded', 'x'))).toBe('busy');
  });
  it('says the key did not work only when Google rejected it', () => {
    expect(connectKindFor(new AIError('invalid_key', 'x'))).toBe('bad_key');
  });
  it('maps no internet and everything else to plain results', () => {
    expect(connectKindFor(new AIError('network', 'x'))).toBe('offline');
    expect(connectKindFor(new AIError('timeout', 'x'))).toBe('failed');
    expect(connectKindFor(new AIError('model_not_found', 'x'))).toBe('failed');
    expect(connectKindFor(new Error('boom'))).toBe('failed');
  });
  it('keeps the copy short and free of em dashes and model names', () => {
    for (const text of Object.values(CONNECT_TEXT)) {
      expect(text).not.toMatch(/—|gemini/i);
      expect(text.length).toBeLessThan(70);
    }
  });
});
