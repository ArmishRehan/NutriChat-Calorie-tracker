import { combineReply } from '@/features/chat/replyText';

describe('combineReply (no duplicated chat text)', () => {
  it('shows the sentence once when both fields say the same thing', () => {
    const s = "I can't spot any food in this photo. Please send it again.";
    expect(combineReply(s, s)).toBe(s);
    // Same words, different punctuation: still shown once.
    expect(combineReply(s, "I can't spot any food in this photo — please send it again!")).toBe(s);
  });

  it('drops a question already contained in the reply', () => {
    expect(combineReply('Logged biryani. How big was the plate?', 'How big was the plate?')).toBe(
      'Logged biryani. How big was the plate?',
    );
  });

  it('keeps a genuinely different follow-up question', () => {
    expect(
      combineReply('Logged 1 plate chicken biryani (~650 kcal).', 'Was it a full or half plate?'),
    ).toBe('Logged 1 plate chicken biryani (~650 kcal).\n\nWas it a full or half plate?');
  });

  it('handles missing parts', () => {
    expect(combineReply('Hi', null)).toBe('Hi');
    expect(combineReply('', 'Which one?')).toBe('Which one?');
  });
});
