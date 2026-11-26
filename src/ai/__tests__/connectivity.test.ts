import { checkReachability, explainReachability } from '@/ai/connectivity';

const ok = async () => ({ ok: true, status: 204 }) as Response;
const fail = async () => {
  throw new TypeError('Network request failed');
};

function fetchWhere(rule: (url: string) => boolean): typeof fetch {
  return (async (url: string) => (rule(url) ? ok() : fail())) as unknown as typeof fetch;
}

describe('checkReachability', () => {
  it('reports both reachable', async () => {
    const r = await checkReachability(fetchWhere(() => true));
    expect(r).toMatchObject({ internet: true, gemini: true });
  });

  it('detects a Gemini-only block (VPN / Private DNS / ad-blocker)', async () => {
    const r = await checkReachability(fetchWhere((u) => u.includes('www.google.com')));
    expect(r.internet).toBe(true);
    expect(r.gemini).toBe(false);
    expect(explainReachability(r, 'x')).toMatch(/blocked from this phone/);
  });

  it('detects the phone being offline', async () => {
    const r = await checkReachability(fetchWhere(() => false));
    expect(r).toMatchObject({ internet: false, gemini: false });
    expect(explainReachability(r)).toMatch(/couldn’t reach the internet/);
  });

  it('includes the technical detail', () => {
    expect(
      explainReachability({ internet: true, gemini: true }, 'TypeError: Network request failed'),
    ).toMatch(/Technical detail: TypeError: Network request failed/);
  });
});
