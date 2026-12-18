import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkAgainstOffer, EventBatch, InterestInput } from '../../src/lib/interest';
import { csvCell, toCsv } from '../../src/lib/server/csv';
import { safeNext } from '../../src/lib/server/http';
import { backendKind, notifyRecipients } from '../../src/lib/server/config';
import { interestEmails } from '../../src/lib/server/email';
import { loadOffers } from '../../src/lib/load';
import { sessionExpired } from '../../src/lib/session';

const adventris = loadOffers().find((o) => o.offer.slug === 'adventris')!.offer;
const valid = { offer: 'adventris', name: ' Alex Morgan ', email: 'alex@example.com', amount: '$5M – $10M', questions: '', eligible: true };

describe('interest input', () => {
  it('accepts a valid submission and trims it', () => {
    const r = InterestInput.parse(valid);
    expect(r.name).toBe('Alex Morgan');
    expect(checkAgainstOffer(r, adventris)).toBeNull();
  });

  it('rejects bad emails, long fields and unknown slugs', () => {
    expect(InterestInput.safeParse({ ...valid, email: 'nope' }).success).toBe(false);
    expect(InterestInput.safeParse({ ...valid, name: 'x'.repeat(121) }).success).toBe(false);
    expect(InterestInput.safeParse({ ...valid, questions: 'x'.repeat(601) }).success).toBe(false);
    expect(InterestInput.safeParse({ ...valid, offer: '../etc' }).success).toBe(false);
  });

  it('requires one of the offer’s bands, and eligibility where the offer asks for it', () => {
    expect(checkAgainstOffer(InterestInput.parse({ ...valid, amount: '$1B' }), adventris)).toMatch(/amount/);
    const needsIt = { ...adventris, facts: { ...adventris.facts, B15: { ...adventris.facts.B15, value: 'US persons only' } } };
    expect(checkAgainstOffer(InterestInput.parse({ ...valid, eligible: false }), needsIt)).toMatch(/eligible/);
  });
});

describe('event batches', () => {
  const ev = { name: 'cta_click', offer: 'adventris', session: 's', at: new Date().toISOString(), props: { location: 'hero' } };
  it('accepts known events', () => expect(EventBatch.safeParse({ events: [ev] }).success).toBe(true));
  it('rejects unknown names, nested props and oversized batches', () => {
    expect(EventBatch.safeParse({ events: [{ ...ev, name: 'evil' }] }).success).toBe(false);
    expect(EventBatch.safeParse({ events: [{ ...ev, props: { a: { b: 1 } } }] }).success).toBe(false);
    expect(EventBatch.safeParse({ events: Array(51).fill(ev) }).success).toBe(false);
  });
});

describe('CSV export', () => {
  it('quotes fields and defuses formulas', () => {
    expect(csvCell('plain')).toBe('"plain"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=SUM(A1)')).toBe(`"'=SUM(A1)"`);
    expect(csvCell('+1')).toBe(`"'+1"`);
    expect(csvCell('@cmd')).toBe(`"'@cmd"`);
    expect(toCsv(['a'], [['b']])).toBe('﻿"a"\r\n"b"\r\n');
  });
});

describe('return URL after sign-in', () => {
  it('allows same-site paths only', () => {
    expect(safeNext('/offerings/adventris?x=1')).toBe('/offerings/adventris?x=1');
    expect(safeNext('//evil.example')).toBe('/offerings');
    expect(safeNext('/\\evil.example')).toBe('/offerings');
    expect(safeNext('https://evil.example')).toBe('/offerings');
    expect(safeNext('/api/auth/sign-out')).toBe('/offerings');
    expect(safeNext(null)).toBe('/offerings');
    expect(safeNext('/welcome?next=/x')).toBe('/offerings');
  });
});

describe('session length (Dec 8, 2026)', () => {
  const H = 60 * 60 * 1000;
  const now = Date.UTC(2026, 11, 8, 12);
  it('members stay signed in for 30 days, staff for 12 hours', () => {
    expect(sessionExpired('member', now - 29 * 24 * H, now)).toBe(false);
    expect(sessionExpired('member', now - 31 * 24 * H, now)).toBe(true);
    expect(sessionExpired('staff', now - 11 * H, now)).toBe(false);
    expect(sessionExpired('staff', now - 13 * H, now)).toBe(true);
  });
  it('an unknown sign-in time counts as expired', () => {
    expect(sessionExpired('member', null, now)).toBe(true);
    expect(sessionExpired('member', Number.NaN, now)).toBe(true);
  });
});

describe('back end selection (fail closed)', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('uses Supabase when configured', () => {
    vi.stubEnv('SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('SUPABASE_ANON_KEY', 'k');
    expect(backendKind()).toBe('supabase');
  });
  it('never uses the stand-in on Vercel', () => {
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VANTAGE_STANDIN', '1');
    expect(backendKind()).toBe('unconfigured');
  });
  it('uses the stand-in only when asked', () => {
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('VANTAGE_STANDIN', '1');
    expect(backendKind()).toBe('local');
  });
  it('reads notification recipients from the environment', () => {
    vi.stubEnv('INTEREST_NOTIFY_TO', ' a@example.com, b@example.com ,');
    expect(notifyRecipients()).toEqual(['a@example.com', 'b@example.com']);
  });
});

describe('interest emails', () => {
  it('goes to staff and the member, with member input kept off the subject line', () => {
    vi.stubEnv('INTEREST_NOTIFY_TO', 'staff@example.com');
    const [staff, member] = interestEmails({
      record: { offer: 'adventris', name: 'Alex\r\nBcc: x@evil.example', email: 'alex@example.com', amount: '$5M – $10M', questions: '', submittedAt: 't', updatedAt: 't', legalVersion: 'v1' },
      updated: false,
      viewer: { role: 'member', memberId: 'm1', firstName: 'Alex', fullName: 'Alex Morgan', email: 'alex@example.com', termsVersion: 'v1', stub: false, reviewOffers: [] },
      offerLabel: 'Adventris',
      pageUrl: 'https://site/offerings/adventris',
      interestNotice: 'Non-binding.',
      irEmail: undefined,
    });
    expect(staff!.to).toEqual(['staff@example.com']);
    expect(staff!.subject).not.toMatch(/[\r\n]/);
    expect(member!.to).toEqual(['alex@example.com']);
    expect(member!.text).toContain('Non-binding.');
    vi.unstubAllEnvs();
  });
});
