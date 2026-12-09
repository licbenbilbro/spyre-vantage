/**
 * Browser client for /api/interest (IF-7 to IF-10). The server stores the record, so
 * "Interest shared ✓" shows after a reload and on other devices (IF-8).
 * Add ?interestFail=1 to an offer URL to test the failure fallback (local stand-in only).
 */
import type { InterestRecord } from '../lib/interest';

export interface InterestPayload {
  offer: string;
  name: string;
  email: string;
  amount: string;
  questions: string;
  eligible?: boolean;
}

/** inline: the member can fix it in the form. Otherwise the drawer shows the copyable fallback. */
export class InterestError extends Error {
  constructor(message: string, readonly status: number, readonly inline: boolean) {
    super(message);
  }
}

const failMode = () => new URLSearchParams(location.search).has('interestFail');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getInterest(offer: string): Promise<InterestRecord | null> {
  try {
    const res = await fetch(`/api/interest?offer=${encodeURIComponent(offer)}`, { headers: { accept: 'application/json' }, credentials: 'same-origin' });
    if (!res.ok) return null;
    return ((await res.json()) as { record: InterestRecord | null }).record;
  } catch {
    return null;
  }
}

async function attempt(rec: InterestPayload): Promise<{ record: InterestRecord; updated: boolean }> {
  let res: Response;
  try {
    res = await fetch(failMode() ? '/api/interest?fail=1' : '/api/interest', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(rec),
    });
  } catch {
    throw new InterestError('Network error', 0, false);
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; record?: InterestRecord; updated?: boolean };
  if (res.ok && body.record) return { record: body.record, updated: !!body.updated };
  if (res.status === 400) throw new InterestError(body.error ?? 'Please check the form.', 400, true);
  if (res.status === 401) throw new InterestError('Your session has ended. Please reload the page and sign in again.', 401, true);
  throw new InterestError(body.error ?? `HTTP ${res.status}`, res.status, false);
}

/** Saves the record, retrying once on a network or server error before giving up (IF-10). */
export async function submitInterest(rec: InterestPayload): Promise<{ record: InterestRecord; updated: boolean }> {
  try {
    return await attempt(rec);
  } catch (e) {
    if (e instanceof InterestError && (e.inline || e.status === 429 || e.status === 404)) throw e;
    await wait(600);
    return attempt(rec);
  }
}

/** The share page (no sign-in): posts to /api/guest-interest. website is the hidden honeypot field. */
export async function submitGuestInterest(rec: InterestPayload & { firm: string; website: string }): Promise<{ record: InterestRecord; updated: boolean }> {
  const once = async () => {
    let res: Response;
    try {
      res = await fetch(failMode() ? '/api/guest-interest?fail=1' : '/api/guest-interest', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(rec),
        credentials: 'omit',
      });
    } catch {
      throw new InterestError('Network error', 0, false);
    }
    const body = (await res.json().catch(() => ({}))) as { submittedAt?: string; error?: string };
    if (res.ok) {
      const at = body.submittedAt ?? new Date().toISOString();
      return { record: { offer: rec.offer, name: rec.name, email: rec.email, amount: rec.amount, questions: rec.questions, submittedAt: at, updatedAt: at, legalVersion: '' }, updated: false };
    }
    if (res.status === 400 || res.status === 429) throw new InterestError(body.error ?? 'Please check the form.', res.status, true);
    throw new InterestError(body.error ?? `HTTP ${res.status}`, res.status, false);
  };
  try {
    return await once();
  } catch (e) {
    if (e instanceof InterestError && (e.inline || e.status === 404)) throw e;
    await wait(600);
    return once();
  }
}
