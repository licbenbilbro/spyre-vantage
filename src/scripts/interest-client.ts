/**
 * Interest API client (IF-7 to IF-11).
 * STAND-IN: until /api/interest exists (Phase 4) submissions are kept in this browser's
 * localStorage, so "Interest shared ✓" survives a reload but not a second device.
 * Add ?interestFail=1 to the page URL to test the failure fallback (IF-10).
 */
export interface InterestRecord {
  offer: string;
  name: string;
  email: string;
  amount: string;
  questions: string;
  submittedAt: string;
  updatedAt: string;
  legalVersion: string;
  history?: Omit<InterestRecord, 'history'>[];
}

const key = (offer: string, member: string) => `vc.interest.${member}.${offer}`;
const failMode = () => new URLSearchParams(location.search).has('interestFail');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getInterest(offer: string, member: string): Promise<InterestRecord | null> {
  try {
    const raw = localStorage.getItem(key(offer, member));
    return raw ? (JSON.parse(raw) as InterestRecord) : null;
  } catch {
    return null;
  }
}

async function attempt(rec: Omit<InterestRecord, 'submittedAt' | 'updatedAt' | 'history'>, member: string): Promise<InterestRecord> {
  await wait(350);
  if (failMode()) throw new Error('Simulated network failure');
  const prior = await getInterest(rec.offer, member);
  const now = new Date().toISOString();
  const { history: _h, ...priorFlat } = prior ?? ({} as InterestRecord);
  // IF-9: one record per member per offer; an update overwrites it and keeps a history row.
  const saved: InterestRecord = {
    ...rec,
    submittedAt: prior?.submittedAt ?? now,
    updatedAt: now,
    history: prior ? [...(prior.history ?? []), priorFlat as InterestRecord] : [],
  };
  localStorage.setItem(key(rec.offer, member), JSON.stringify(saved));
  return saved;
}

/** Saves the record, retrying once before giving up (IF-10). */
export async function submitInterest(rec: Omit<InterestRecord, 'submittedAt' | 'updatedAt' | 'history'>, member: string): Promise<{ record: InterestRecord; updated: boolean }> {
  const prior = await getInterest(rec.offer, member);
  try {
    return { record: await attempt(rec, member), updated: !!prior };
  } catch {
    await wait(600);
    const record = await attempt(rec, member);
    return { record, updated: !!prior };
  }
}
