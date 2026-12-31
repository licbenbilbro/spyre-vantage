/**
 * STAND-IN back end for development and tests: a fictional member ("Alex Morgan") and data
 * kept in this server process's memory, so it is lost on restart. Never used on Vercel
 * (see config.ts).
 *
 * Each browser gets its own stand-in member ID (cookie vc_dev_member), so parallel test
 * browsers don't see each other's interest. The role comes from the vc_dev_role cookie (set
 * on the stand-in sign-in page) or STUB_ROLE, default staff.
 *
 * Two ways in: the preview shortcuts ("Continue as staff / as a member"), which skip the email
 * and the Terms step; and the real flow with any email address, where no email is sent and
 * the sign-in page shows the link instead. That flow signs in as a member, keeps the address in
 * vc_dev_email and needs the Terms step, like production. vc_dev_signed_in_at enforces the
 * session length once someone has signed in.
 */
import { sessionExpired, type Viewer, type Role } from '../session';
import type { EventInput, InterestRecord } from '../interest';
import { getSite } from '../site';
import { env } from './config';
import { RateLimitedError, type ActivitySummaryRow, type Backend, type GuestInterestSave, type InterestExportRow, type InterestSave, type NotifyRow, type PageViewRow, type RequestContext, type ShareAccessRow, type ShareAccessSave, type SignInInput, type SignInResult, type VisitorRow } from './backend';

interface StoredInterest extends InterestRecord {
  memberId: string;
  history: InterestRecord[];
}

const store = {
  interest: new Map<string, StoredInterest>(),
  guests: [] as (GuestInterestSave & { submittedAt: string; at: number })[],
  access: [] as (ShareAccessSave & { at: number })[],
  events: [] as (EventInput & { memberId: string; staff: boolean })[],
  audit: [] as { memberId: string; action: string; offer: string; at: number; email?: string; role?: string }[],
  views: [] as { offer: string; email: string; client: string | null; at: number }[],
  signIns: [] as { entered: string; email: string | null; outcome: string; at: number }[],
  tokens: new Map<string, { email: string; at: number }>(),
  joined: new Map<string, { confirmedAt: number; termsVersion: string | null; termsAt: number | null }>(),
  /** Notify me: key `${memberId}:${offer}`. */
  notify: new Map<string, { memberId: string; offer: string; name: string; email: string; role: string; at: number }>(),
};

const COOKIE_OPTS = { path: '/', httpOnly: true, sameSite: 'lax' as const, maxAge: 60 * 60 * 24 * 30 };
const ONE_HOUR = 60 * 60 * 1000;
/**
 * STAND-IN reviewer list (fictional address), like public.offer_reviewers: sign in as this address to preview
 * Etched's page draft. (Adventris until Dec 21, 2026, when it was published to all members.)
 */
const STANDIN_REVIEWERS: Record<string, string[]> = { 'reviewer@example.com': ['etched'] };

export class LocalBackend implements Backend {
  readonly kind = 'local' as const;
  constructor(private ctx: RequestContext) {}

  async getViewer(): Promise<Viewer | null> {
    const { cookies } = this.ctx;
    if (cookies.get('vc_dev_signed_out')?.value === '1') return null;
    const email = cookies.get('vc_dev_email')?.value;
    const signedInAt = cookies.get('vc_dev_signed_in_at')?.value;
    let memberId = cookies.get('vc_dev_member')?.value;
    if (!memberId || !/^[\w-]{1,64}$/.test(memberId)) {
      memberId = `stub-${crypto.randomUUID()}`;
      cookies.set('vc_dev_member', memberId, COOKIE_OPTS);
    }
    const cookieRole = cookies.get('vc_dev_role')?.value;
    const role: Role = email ? 'member' : (cookieRole ?? env('STUB_ROLE')) === 'member' ? 'member' : 'staff';
    if (signedInAt !== undefined && sessionExpired(role, Number(signedInAt))) return null;
    if (email) {
      return { role, memberId, firstName: '', fullName: '', email, termsVersion: cookies.get('vc_dev_terms')?.value ?? null, stub: true, reviewOffers: role === 'member' ? (STANDIN_REVIEWERS[email.toLowerCase()] ?? []) : [] };
    }
    const m = getSite().stubMember;
    return { role, memberId, firstName: m.firstName, fullName: m.fullName, email: m.email, termsVersion: getSite().legalVersion, stub: true, reviewOffers: [] };
  }

  /** Stand-in: records the request like production and returns the link instead of emailing it. */
  async requestSignIn(input: SignInInput): Promise<SignInResult> {
    const now = Date.now();
    const record = (outcome: string) => {
      store.signIns.push({ entered: input.entered.slice(0, 160), email: input.email, outcome, at: now });
      if (store.signIns.length > 5000) store.signIns.splice(0, store.signIns.length - 5000);
    };
    if (!input.entered) return { ok: false, error: 'invalid' };
    if (!input.email) {
      record('invalid_format');
      return { ok: false, error: 'invalid' };
    }
    const recent = store.signIns.filter((r) => r.email === input.email && r.outcome === 'sent' && r.at > now - ONE_HOUR).length;
    if (recent >= 5) {
      record('rate_limited');
      return { ok: false, error: 'rate_limited' };
    }
    record('sent');
    const token = crypto.randomUUID();
    store.tokens.set(token, { email: input.email, at: now });
    return { ok: true, previewLink: `/auth/confirm?token_hash=${token}&type=email` };
  }

  /** Preview shortcut: signs in as the fictional member with the chosen role. */
  signInAs(role: Role) {
    const { cookies } = this.ctx;
    cookies.delete('vc_dev_signed_out', { path: '/' });
    cookies.delete('vc_dev_email', { path: '/' });
    cookies.delete('vc_dev_terms', { path: '/' });
    cookies.set('vc_dev_role', role, COOKIE_OPTS);
    cookies.set('vc_dev_signed_in_at', String(Date.now()), COOKIE_OPTS);
  }

  /** The emailed link: single use, valid for an hour. */
  async completeSignIn(params: URLSearchParams): Promise<boolean> {
    const token = params.get('token_hash') ?? '';
    const t = store.tokens.get(token);
    store.tokens.delete(token);
    if (!t || Date.now() - t.at > ONE_HOUR) return false;
    const { cookies } = this.ctx;
    const joined = store.joined.get(t.email) ?? { confirmedAt: Date.now(), termsVersion: null, termsAt: null };
    store.joined.set(t.email, joined);
    cookies.delete('vc_dev_signed_out', { path: '/' });
    cookies.set('vc_dev_email', t.email, COOKIE_OPTS);
    cookies.set('vc_dev_role', 'member', COOKIE_OPTS);
    cookies.set('vc_dev_member', `stub-${crypto.randomUUID()}`, COOKIE_OPTS);
    cookies.set('vc_dev_signed_in_at', String(Date.now()), COOKIE_OPTS);
    if (joined.termsVersion) cookies.set('vc_dev_terms', joined.termsVersion, COOKIE_OPTS);
    else cookies.delete('vc_dev_terms', { path: '/' });
    return true;
  }

  async acceptTerms(viewer: Viewer, version: string) {
    this.ctx.cookies.set('vc_dev_terms', version, COOKIE_OPTS);
    const joined = store.joined.get(viewer.email);
    if (joined) Object.assign(joined, { termsVersion: version, termsAt: Date.now() });
  }

  async listVisitors(viewer: Viewer, opts: { download: boolean }): Promise<VisitorRow[]> {
    if (viewer.role !== 'staff') throw new Error('forbidden');
    const iso = (n: number | null | undefined) => (n ? new Date(n).toISOString() : '');
    const rows = new Map<string, VisitorRow & { last: number }>();
    for (const r of store.signIns) {
      const key = r.email ?? `invalid:${r.entered}`;
      const row = rows.get(key) ?? {
        email: r.email ?? r.entered, status: r.email ? 'Link not sent' : 'Not a valid email address', role: '', source: '',
        firstSeen: iso(r.at), lastRequest: '', linkRequests: 0, confirmedAt: '', termsVersion: '', termsAcceptedAt: '', last: 0,
      };
      row.linkRequests++;
      row.lastRequest = iso(r.at);
      row.last = r.at;
      if (r.outcome === 'sent' && row.status === 'Link not sent') row.status = 'Link sent, not confirmed';
      rows.set(key, row);
    }
    for (const [email, j] of store.joined) {
      const row = rows.get(email);
      if (!row) continue;
      Object.assign(row, {
        status: j.termsAt ? 'Accepted terms' : 'Confirmed, terms not accepted', role: 'member', source: 'self_sign_up',
        confirmedAt: iso(j.confirmedAt), termsVersion: j.termsVersion ?? '', termsAcceptedAt: iso(j.termsAt),
      });
    }
    if (opts.download) store.audit.push({ memberId: viewer.memberId, action: 'visitor_export', offer: '', at: Date.now() });
    return [...rows.values()].sort((a, b) => b.last - a.last).map(({ last: _l, ...r }) => r);
  }

  async signOut() {
    this.ctx.cookies.set('vc_dev_signed_out', '1', COOKIE_OPTS);
  }

  async getInterest(viewer: Viewer, offer: string): Promise<InterestRecord | null> {
    const r = store.interest.get(`${viewer.memberId}:${offer}`);
    if (!r) return null;
    const { memberId: _m, history: _h, ...record } = r;
    return record;
  }

  async saveInterest(viewer: Viewer, input: InterestSave) {
    const since = Date.now() - ONE_HOUR;
    const recent = store.audit.filter((a) => a.memberId === viewer.memberId && a.action.startsWith('interest_') && a.at > since).length;
    if (recent >= 5) throw new RateLimitedError();
    const key = `${viewer.memberId}:${input.offer}`;
    const prior = store.interest.get(key);
    const now = new Date().toISOString();
    const { memberId: _m, history: _h, ...priorRecord } = prior ?? ({} as StoredInterest);
    const record: InterestRecord = {
      offer: input.offer,
      name: input.name,
      email: input.email,
      amount: input.amount,
      questions: input.questions,
      legalVersion: input.legalVersion,
      submittedAt: prior?.submittedAt ?? now,
      updatedAt: now,
    };
    store.interest.set(key, { ...record, memberId: viewer.memberId, history: prior ? [...prior.history, priorRecord as InterestRecord] : [] });
    store.audit.push({ memberId: viewer.memberId, action: prior ? 'interest_updated' : 'interest_submitted', offer: input.offer, at: Date.now() });
    return { record, updated: !!prior };
  }

  async saveGuestInterest(input: GuestInterestSave) {
    const since = Date.now() - ONE_HOUR;
    const recent = store.guests.filter((g) => g.at > since);
    if ((input.client && recent.filter((g) => g.client === input.client).length >= 5) || recent.filter((g) => g.email.toLowerCase() === input.email.toLowerCase()).length >= 3) {
      throw new RateLimitedError();
    }
    const submittedAt = new Date().toISOString();
    store.guests.push({ ...input, submittedAt, at: Date.now() });
    return { submittedAt };
  }

  async registerShareAccess(input: ShareAccessSave) {
    const since = Date.now() - ONE_HOUR;
    if (input.client && store.access.filter((a) => a.at > since && a.client === input.client).length >= 20) throw new RateLimitedError();
    store.access.push({ ...input, email: input.email.trim().toLowerCase(), at: Date.now() });
  }

  async exportShareAccess(viewer: Viewer, offer: string): Promise<ShareAccessRow[]> {
    if (viewer.role !== 'staff') throw new Error('forbidden');
    store.audit.push({ memberId: viewer.memberId, action: 'admin_export', offer, at: Date.now() });
    const byEmail = new Map<string, ShareAccessRow>();
    for (const a of store.access.filter((x) => x.offer === offer)) {
      const at = new Date(a.at).toISOString();
      const row = byEmail.get(a.email);
      if (row) {
        row.lastEntered = at;
        row.timesEntered++;
      } else byEmail.set(a.email, { email: a.email, firstEntered: at, lastEntered: at, timesEntered: 1 });
    }
    return [...byEmail.values()];
  }

  async logShareView(input: { offer: string; email: string; client: string | null }) {
    const since = Date.now() - ONE_HOUR;
    if (input.client && store.views.filter((v) => v.at > since && v.client === input.client).length >= 120) return;
    store.views.push({ ...input, email: input.email.trim().toLowerCase(), at: Date.now() });
  }

  async exportPageViews(viewer: Viewer, offer: string): Promise<PageViewRow[]> {
    if (viewer.role !== 'staff') throw new Error('forbidden');
    const rows = new Map<string, PageViewRow>();
    const add = (email: string, source: string, role: string, at: number) => {
      const iso = new Date(at).toISOString();
      const k = `${source}|${email}`;
      const r = rows.get(k);
      if (r) {
        r.views++;
        if (iso < r.firstView) r.firstView = iso;
        if (iso > r.lastView) r.lastView = iso;
      } else rows.set(k, { email, source, role, views: 1, firstView: iso, lastView: iso, fromMain: 0, fromDirect: 0, firstFrom: '' });
    };
    for (const a of store.audit) if (a.action === 'page_view' && a.offer === offer && a.email) add(a.email, 'members site', a.role ?? 'member', a.at);
    for (const v of store.views) if (v.offer === offer) add(v.email, 'share page', '', v.at);
    const emails = new Map(store.audit.filter((a) => a.email).map((a) => [a.memberId, a.email!]));
    for (const e of store.events.filter((e) => e.name === 'offer_view_start' && e.offer === offer && e.props.referrer).sort((a, b) => a.at.localeCompare(b.at))) {
      const r = rows.get(`members site|${emails.get(e.memberId)}`);
      if (!r) continue;
      const main = e.props.referrer === 'home_card';
      if (main) r.fromMain++;
      else r.fromDirect++;
      r.firstFrom ||= main ? 'main' : 'direct';
    }
    store.audit.push({ memberId: viewer.memberId, action: 'admin_export', offer, at: Date.now() });
    return [...rows.values()].sort((a, b) => b.lastView.localeCompare(a.lastView));
  }

  async recordEvents(viewer: Viewer, events: EventInput[]) {
    store.events.push(...events.map((e) => ({ ...e, memberId: viewer.memberId, staff: viewer.role === 'staff' })));
    if (store.events.length > 5000) store.events.splice(0, store.events.length - 5000);
  }

  async logPageView(viewer: Viewer, offer: string) {
    store.audit.push({ memberId: viewer.memberId, action: 'page_view', offer, at: Date.now(), email: viewer.email.toLowerCase(), role: viewer.role });
    if (store.audit.length > 5000) store.audit.splice(0, store.audit.length - 5000);
  }

  async exportInterest(viewer: Viewer, offer: string): Promise<InterestExportRow[]> {
    if (viewer.role !== 'staff') throw new Error('forbidden');
    store.audit.push({ memberId: viewer.memberId, action: 'admin_export', offer, at: Date.now() });
    const guests: InterestExportRow[] = store.guests
      .filter((g) => g.offer === offer)
      .map((g) => ({ submittedAt: g.submittedAt, updatedAt: g.submittedAt, memberId: '', name: g.name, email: g.email, firm: g.firm, amount: g.amount, questions: g.questions, legalVersion: g.legalVersion, source: 'share page' }));
    return [...store.interest.values()]
      .filter((r) => r.offer === offer)
      .map((r) => ({
        submittedAt: r.submittedAt,
        updatedAt: r.updatedAt,
        memberId: r.memberId,
        name: r.name,
        email: r.email,
        firm: '',
        amount: r.amount,
        questions: r.questions,
        legalVersion: r.legalVersion,
        source: 'member',
      }))
      .concat(guests)
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  }

  async getNotify(viewer: Viewer): Promise<string[]> {
    return [...store.notify.values()].filter((n) => n.memberId === viewer.memberId).map((n) => n.offer);
  }

  async setNotify(viewer: Viewer, offer: string, on: boolean) {
    const since = Date.now() - ONE_HOUR;
    if (store.audit.filter((a) => a.memberId === viewer.memberId && a.action.startsWith('notify_') && a.at > since).length >= 30) throw new RateLimitedError();
    const key = `${viewer.memberId}:${offer}`;
    if (on && !store.notify.has(key)) store.notify.set(key, { memberId: viewer.memberId, offer, name: viewer.fullName, email: viewer.email.toLowerCase(), role: viewer.role, at: Date.now() });
    if (!on) store.notify.delete(key);
    store.audit.push({ memberId: viewer.memberId, action: on ? 'notify_on' : 'notify_off', offer, at: Date.now() });
  }

  async activitySummary(viewer: Viewer): Promise<ActivitySummaryRow[]> {
    if (viewer.role !== 'staff') throw new Error('forbidden');
    const rows = new Map<string, ActivitySummaryRow>();
    const row = (offer: string) => {
      const r = rows.get(offer) ?? { offer, people: 0, views: 0, shareEmails: 0, interest: 0, notify: 0 };
      rows.set(offer, r);
      return r;
    };
    const looked = new Set<string>();
    const look = (offer: string, email: string) => {
      row(offer).views++;
      if (!looked.has(`${offer}|${email}`)) row(offer).people++;
      looked.add(`${offer}|${email}`);
    };
    for (const a of store.audit) if (a.action === 'page_view' && a.email && a.role !== 'staff') look(a.offer, a.email);
    for (const v of store.views) look(v.offer, v.email);
    for (const k of new Set(store.access.map((a) => `${a.offer}|${a.email}`))) row(k.slice(0, k.indexOf('|'))).shareEmails++;
    for (const i of store.interest.values()) row(i.offer).interest++;
    for (const g of store.guests) row(g.offer).interest++;
    for (const n of store.notify.values()) row(n.offer).notify++;
    return [...rows.values()];
  }

  async exportNotify(viewer: Viewer, offer: string): Promise<NotifyRow[]> {
    if (viewer.role !== 'staff') throw new Error('forbidden');
    store.audit.push({ memberId: viewer.memberId, action: 'admin_export', offer, at: Date.now() });
    return [...store.notify.values()]
      .filter((n) => n.offer === offer)
      .sort((a, b) => b.at - a.at)
      .map((n) => ({ name: n.name, email: n.email, role: n.role, requestedAt: new Date(n.at).toISOString() }));
  }

  /** Test helper: events this stand-in member has sent (served only by the stand-in at /api/events). */
  eventsFor(viewer: Viewer) {
    return store.events.filter((e) => e.memberId === viewer.memberId);
  }
}
