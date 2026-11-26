import { GEMINI } from '@/config';

export type ReachabilityReport = {
  /** Can the phone reach the internet at all (Google's generate_204 endpoint)? */
  internet: boolean;
  /** Can it get *any* HTTP response from the Gemini host (even an error)? */
  gemini: boolean;
  internetError?: string;
  geminiError?: string;
};

async function probe(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    await fetchImpl(url, { ...init, signal: controller.signal });
    return null; // any HTTP status counts as reachable
  } catch (err) {
    return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Diagnoses a network failure: is the phone offline, or is only the Gemini host unreachable
 * (VPN, Private DNS / ad-blocker, firewall)? Sends no API key.
 */
export async function checkReachability(
  fetchImpl: typeof fetch = fetch,
): Promise<ReachabilityReport> {
  const [internetError, geminiError] = await Promise.all([
    probe('https://www.google.com/generate_204', { method: 'GET' }, fetchImpl),
    probe(`${GEMINI.baseUrl}/models`, { method: 'GET' }, fetchImpl),
  ]);
  return {
    internet: internetError === null,
    gemini: geminiError === null,
    internetError: internetError ?? undefined,
    geminiError: geminiError ?? undefined,
  };
}

export function explainReachability(r: ReachabilityReport, detail?: string): string {
  const tech = detail ? `\n\nTechnical detail: ${detail}` : '';
  if (!r.internet && !r.gemini) {
    return `This phone couldn’t reach the internet from inside the app. Check Wi-Fi/mobile data, and turn off any VPN or “Private DNS” setting, then try again.${tech}`;
  }
  if (r.internet && !r.gemini) {
    return `Your internet works, but Google’s Gemini server (generativelanguage.googleapis.com) is blocked from this phone. A VPN, ad-blocker, “Private DNS” setting or network firewall is the usual cause — try mobile data or turn those off.${tech}\nGemini probe: ${r.geminiError ?? ''}`;
  }
  return `Gemini is reachable, but this request failed. Please try again; if it keeps happening, send this to the developer.${tech}`;
}
