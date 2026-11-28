/**
 * The chat bubble text for an AI reply: the summary plus the follow-up question, without saying
 * the same thing twice. Models sometimes put one sentence in both fields (e.g. "I can't spot any
 * food in this photo…"), which showed up as a duplicated message.
 */
export function combineReply(reply: string, question: string | null): string {
  const r = reply.trim();
  const q = question?.trim() ?? '';
  if (!q) return r;
  if (!r) return q;
  const nr = normalize(r);
  const nq = normalize(q);
  if (nr === nq || nr.includes(nq)) return r;
  if (nq.includes(nr)) return q;
  if (overlap(nr, nq) >= 0.8) return q; // nearly the same sentence: keep the question
  return `${r}\n\n${q}`;
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Share of the shorter text's words that also appear in the longer one. */
function overlap(a: string, b: string): number {
  const wa = new Set(a.split(' '));
  const wb = new Set(b.split(' '));
  const [small, big] = wa.size <= wb.size ? [wa, wb] : [wb, wa];
  if (small.size === 0) return 0;
  let hit = 0;
  for (const w of small) if (big.has(w)) hit++;
  return hit / small.size;
}
