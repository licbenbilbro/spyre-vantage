/**
 * STAND-IN back end for development and tests: a fictional member ("Alex Morgan") and data
 * kept in this server process's memory, so it is lost on restart. Never used on Vercel
 * (see config.ts).
 *
 * Each browser gets its own stand-in member ID (cookie vc_dev_member), so parallel test
 * browsers don't see each other's interest. The role comes from the vc_dev_role cookie (set
 * on the stand-in sign-in page) or STUB_ROLE, default staff.
 */
import type { Viewer, Role } from '../session';
import type { EventInput, InterestRecord } from '../interest';
import { getSite } from '../site';
import { env } from './config';
import { RateLimitedError, type Backend, type InterestExportRow, type InterestSave, type RequestContext, type SignInResult } from './backend';

interface StoredInterest extends InterestRecord {
  memberId: string;
  history: InterestRecord[];
}

const store = {
  interest: new Map<string, StoredInterest>(),
  events: [] as (EventInput & { memberId: string; staff: boolean })[],
  audit: [] as { memberId: string; action: string; offer: string; at: number }[],
};

const COOKIE_OPTS = { path: '/', httpOnly: true, sameSite: 'lax' as const, maxAge: 60 * 60 * 24 * 30 };
const ONE_HOUR = 60 * 60 * 1000;

export class LocalBackend implements Backend {
  readonly kind = 'local' as const;
  constructor(private ctx: RequestContext) {}

  async getViewer(): Promise<Viewer | null> {
    const { cookies } = this.ctx;
    if (cookies.get('vc_dev_signed_out')?.value === '1') return null;
    let memberId = cookies.get('vc_dev_member')?.value;
    if (!memberId || !/^[\w-]{1,64}$/.test(memberId)) {
      memberId = `stub-${crypto.randomUUID()}`;
      cookies.set('vc_dev_member', memberId, COOKIE_OPTS);
    }
    const cookieRole = cookies.get('vc_dev_role')?.value;
    const role: Role = (cookieRole ?? env('STUB_ROLE')) === 'member' ? 'member' : 'staff';
    const m = getSite().stubMember;
    return { role, memberId, firstName: m.firstName, fullName: m.fullName, email: m.email, stub: true };
  }

  /** Stand-in sign-in: no email; the sign-in page posts the role to use. */
  async requestSignIn(): Promise<SignInResult> {
    return { ok: true };
  }

  signInAs(role: Role) {
    this.ctx.cookies.delete('vc_dev_signed_out', { path: '/' });
    this.ctx.cookies.set('vc_dev_role', role, COOKIE_OPTS);
  }

  async completeSignIn(): Promise<boolean> {
    return true;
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

  async recordEvents(viewer: Viewer, events: EventInput[]) {
    store.events.push(...events.map((e) => ({ ...e, memberId: viewer.memberId, staff: viewer.role === 'staff' })));
    if (store.events.length > 5000) store.events.splice(0, store.events.length - 5000);
  }

  async logPageView(viewer: Viewer, offer: string) {
    store.audit.push({ memberId: viewer.memberId, action: 'page_view', offer, at: Date.now() });
    if (store.audit.length > 5000) store.audit.splice(0, store.audit.length - 5000);
  }

  async exportInterest(viewer: Viewer, offer: string): Promise<InterestExportRow[]> {
    if (viewer.role !== 'staff') throw new Error('forbidden');
    store.audit.push({ memberId: viewer.memberId, action: 'admin_export', offer, at: Date.now() });
    return [...store.interest.values()]
      .filter((r) => r.offer === offer)
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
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
      }));
  }

  /** Test helper: events this stand-in member has sent (served only by the stand-in at /api/events). */
  eventsFor(viewer: Viewer) {
    return store.events.filter((e) => e.memberId === viewer.memberId);
  }
}
