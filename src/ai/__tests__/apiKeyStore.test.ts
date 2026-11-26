import { looksLikeApiKey, maskKey, normalizeApiKey } from '@/ai/apiKeyStore';

// Fake keys of the right *shape* only — not real credentials.
const LEGACY_STYLE = 'AIza' + 'x'.repeat(35);
const AUTH_STYLE = 'AQ.' + 'Ab12_cd-34.EfGh'.repeat(4);

describe('api key helpers', () => {
  it('accepts legacy AIza-style keys', () => {
    expect(looksLikeApiKey(LEGACY_STYLE)).toBe(true);
  });

  it('accepts new authorization-key formats that do not start with AIza', () => {
    expect(looksLikeApiKey(AUTH_STYLE)).toBe(true);
  });

  it('strips spaces and line breaks picked up while copying', () => {
    expect(normalizeApiKey(`  ${AUTH_STYLE.slice(0, 10)}\n${AUTH_STYLE.slice(10)} `)).toBe(
      AUTH_STYLE,
    );
    expect(looksLikeApiKey(` ${LEGACY_STYLE}\n`)).toBe(true);
  });

  it('rejects obviously incomplete or non-ASCII input', () => {
    expect(looksLikeApiKey('')).toBe(false);
    expect(looksLikeApiKey('abc123')).toBe(false);
    expect(looksLikeApiKey('ключ'.repeat(10))).toBe(false);
  });

  it('masks keys', () => {
    expect(maskKey(LEGACY_STYLE)).toBe('AIza…xxxx');
    expect(maskKey('short')).toBe('••••');
  });
});
