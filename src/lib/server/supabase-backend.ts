/**
 * Production back end: Supabase Auth (email links; open sign-in since Dec 8, 2026) and Postgres.
 *
 * Every query runs as the signed-in member, with the publishable (anon) key and the member's
 * session, so row-level security decides what each request can read or write. The site never
 * holds the service-role key. Writes go through the SQL functions in supabase/migrations,
 * which keep history, summaries and the audit log in step.
 */
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { EmailOtpType, SupabaseClient } from '@supabase/supabase-js';
import { sessionExpired, type Viewer } from '../session';
import type { EventInput, InterestRecord } from '../interest';
import { env, isSecureContext } from './config';
import { RateLimitedError, type ActivitySummaryRow, type Backend, type GuestInterestSave, type InterestExportRow, type InterestSave, type NotifyRow, type PageViewRow, type RequestContext, type ShareAccessRow, type ShareAccessSave, type SignInInput, type SignInResult, type VisitorRow } from './backend';

interface InterestRow {
  offer_slug: string;
  name: string;
  email: string;
  amount_band: string;
  questions: string;
  legal_version: string;
  submitted_at: string;
  updated_at: string;
}

const toRecord = (r: InterestRow): InterestRecord => ({
  offer: r.offer_slug,
  name: r.name,
  email: r.email,
  amount: r.amount_band,
  questions: r.questions,
  legalVersion: r.legal_version,
  submittedAt: r.submitted_at,
  updatedAt: r.updated_at,
});

const OTP_TYPES: EmailOtpType[] = ['email', 'magiclink', 'invite', 'signup', 'recovery', 'email_change'];

export class SupabaseBackend implements Backend {
  readonly kind = 'supabase' as const;
  private sb: SupabaseClient;
  private viewer: Promise<Viewer | null> | undefined;

  constructor(ctx: RequestContext) {
    const secure = isSecureContext(ctx.url);
    this.sb = createServerClient(env('SUPABASE_URL')!, env('SUPABASE_ANON_KEY')!, {
      cookies: {
        getAll: () => parseCookieHeader(ctx.request.headers.get('cookie') ?? '').map((c) => ({ name: c.name, value: c.value ?? '' })),
        setAll: (list) => {
          for (const { name, value, options } of list) {
            // CS-8: the browser never talks to Supabase directly, so session cookies can be httpOnly.
            ctx.cookies.set(name, value, { ...options, httpOnly: true, secure, sameSite: 'lax', path: '/' });
          }
        },
      },
      auth: { flowType: 'pkce' },
    });
  }

  private async member(id: string) {
    const { data, error } = await this.sb
      .from('members')
      .select('id, email, full_name, first_name, role, status, terms_version')
      .eq('id', id)
      .maybeSingle();
    if (error) console.error('[auth] member lookup failed', error.message);
    return data;
  }

  getViewer(): Promise<Viewer | null> {
    this.viewer ??= (async () => {
      // getUser() checks the session with Supabase Auth, so a revoked session stops working at once.
      const { data, error } = await this.sb.auth.getUser();
      if (error || !data.user) return null;
      let m = await this.member(data.user.id);
      if (!m && data.user.email_confirmed_at) {
        // Open sign-in: a confirmed address with no member row joins as a member.
        const { error: rErr } = await this.sb.rpc('register_self');
        if (rErr) console.error('[auth] register_self failed', rErr.message);
        m = await this.member(data.user.id);
      }
      if (!m || m.status !== 'active') return null;
      const role = m.role === 'staff' ? 'staff' : 'member';
      // Session length (src/lib/session.ts) counts from the last time this person used an email link.
      const at = data.user.last_sign_in_at ? Date.parse(data.user.last_sign_in_at) : null;
      if (sessionExpired(role, at)) {
        await this.sb.auth.signOut({ scope: 'local' });
        return null;
      }
      // Offers this member may preview before release. If the list can't be read, preview nothing (fail closed).
      let reviewOffers: string[] = [];
      if (role === 'member') {
        const { data: rev, error: revErr } = await this.sb.rpc('my_review_offers');
        if (revErr) console.error('[auth] my_review_offers failed', revErr.message);
        else reviewOffers = ((rev ?? []) as unknown[]).filter((x): x is string => typeof x === 'string');
      }
      return { role, memberId: m.id, firstName: m.first_name ?? '', fullName: m.full_name ?? '', email: m.email, termsVersion: m.terms_version ?? null, stub: false, reviewOffers };
    })();
    return this.viewer;
  }

  async requestSignIn(input: SignInInput, redirectTo: string): Promise<SignInResult> {
    // Record the address first (valid or not); this also applies the rate limits. If recording
    // fails, still send the link: Supabase's own limits remain.
    const { data: gate, error: gErr } = await this.sb.rpc('begin_sign_in_request', { p_entered: input.entered, p_email: input.email, p_client: input.client });
    if (gErr) console.error('[auth] sign-in request not recorded', gErr.message);
    const g = (gate ?? null) as { id: number | null; allowed: boolean; reason?: string } | null;
    if (!input.email) return { ok: false, error: 'invalid' };
    if (g && !g.allowed) return { ok: false, error: g.reason === 'invalid_format' ? 'invalid' : 'rate_limited' };

    const { error } = await this.sb.auth.signInWithOtp({ email: input.email, options: { shouldCreateUser: true, emailRedirectTo: redirectTo } });
    const result: SignInResult = !error
      ? { ok: true }
      : error.status === 429
        ? { ok: false, error: 'rate_limited' }
        : error.code === 'email_address_invalid'
          ? { ok: false, error: 'invalid' }
          : { ok: false, error: 'send' };
    if (error) console.warn('[auth] sign-in link not sent', error.status, error.code ?? error.message);
    if (g?.id) {
      const outcome = result.ok ? 'sent' : result.error === 'rate_limited' ? 'rate_limited' : result.error === 'invalid' ? 'rejected' : 'send_failed';
      const { error: fErr } = await this.sb.rpc('finish_sign_in_request', { p_id: g.id, p_outcome: outcome });
      if (fErr) console.error('[auth] sign-in outcome not recorded', fErr.message);
    }
    return result;
  }

  async completeSignIn(params: URLSearchParams): Promise<boolean> {
    const tokenHash = params.get('token_hash');
    const type = params.get('type') as EmailOtpType | null;
    if (tokenHash && type && OTP_TYPES.includes(type)) {
      const { error } = await this.sb.auth.verifyOtp({ token_hash: tokenHash, type });
      if (error) console.warn('[auth] verifyOtp failed', error.message);
      return !error;
    }
    const code = params.get('code');
    if (code) {
      const { error } = await this.sb.auth.exchangeCodeForSession(code);
      if (error) console.warn('[auth] code exchange failed', error.message);
      return !error;
    }
    return false;
  }

  async signOut() {
    await this.sb.auth.signOut();
  }

  async acceptTerms(_viewer: Viewer, version: string) {
    const { error } = await this.sb.rpc('accept_terms', { p_version: version });
    if (error) throw new Error(`accept_terms failed: ${error.message}`);
  }

  async listVisitors(_viewer: Viewer, opts: { download: boolean }): Promise<VisitorRow[]> {
    const { data, error } = await this.sb.rpc('list_visitors', { p_export: opts.download });
    if (error) throw new Error(`list_visitors failed: ${error.message}`);
    return (data as Record<string, string | number | null>[]).map((r) => ({
      email: String(r.email ?? ''),
      status: String(r.status ?? ''),
      role: String(r.role ?? ''),
      source: String(r.source ?? ''),
      firstSeen: String(r.first_seen ?? ''),
      lastRequest: String(r.last_request ?? ''),
      linkRequests: Number(r.link_requests ?? 0),
      confirmedAt: String(r.confirmed_at ?? ''),
      termsVersion: String(r.terms_version ?? ''),
      termsAcceptedAt: String(r.terms_accepted_at ?? ''),
    }));
  }

  async getInterest(viewer: Viewer, offer: string): Promise<InterestRecord | null> {
    const { data, error } = await this.sb
      .from('interest')
      .select('offer_slug, name, email, amount_band, questions, legal_version, submitted_at, updated_at')
      .eq('member_id', viewer.memberId)
      .eq('offer_slug', offer)
      .maybeSingle<InterestRow>();
    if (error) throw new Error(`interest lookup failed: ${error.message}`);
    return data ? toRecord(data) : null;
  }

  async saveInterest(_viewer: Viewer, input: InterestSave) {
    const { data, error } = await this.sb.rpc('submit_interest', {
      p_offer: input.offer,
      p_name: input.name,
      p_email: input.email,
      p_amount: input.amount,
      p_questions: input.questions,
      p_legal_version: input.legalVersion,
      p_user_agent: input.userAgent,
    });
    if (error) {
      if (error.message.includes('rate_limited')) throw new RateLimitedError();
      throw new Error(`submit_interest failed: ${error.message}`);
    }
    const result = data as { record: InterestRow; updated: boolean };
    return { record: toRecord(result.record), updated: result.updated };
  }

  async saveGuestInterest(input: GuestInterestSave) {
    const { data, error } = await this.sb.rpc('submit_guest_interest', {
      p_offer: input.offer,
      p_name: input.name,
      p_email: input.email,
      p_firm: input.firm,
      p_amount: input.amount,
      p_questions: input.questions,
      p_legal_version: input.legalVersion,
      p_user_agent: input.userAgent,
      p_client: input.client,
    });
    if (error) {
      if (error.message.includes('rate_limited')) throw new RateLimitedError();
      throw new Error(`submit_guest_interest failed: ${error.message}`);
    }
    return { submittedAt: String(data) };
  }

  async registerShareAccess(input: ShareAccessSave) {
    const { error } = await this.sb.rpc('register_share_access', {
      p_offer: input.offer,
      p_email: input.email,
      p_user_agent: input.userAgent,
      p_client: input.client,
    });
    if (error) {
      if (error.message.includes('rate_limited')) throw new RateLimitedError();
      throw new Error(`register_share_access failed: ${error.message}`);
    }
  }

  async exportShareAccess(_viewer: Viewer, offer: string): Promise<ShareAccessRow[]> {
    const { data, error } = await this.sb.rpc('export_share_access', { p_offer: offer });
    if (error) throw new Error(`export_share_access failed: ${error.message}`);
    return (data as Record<string, string | number | null>[]).map((r) => ({
      email: String(r.email ?? ''),
      firstEntered: String(r.first_entered ?? ''),
      lastEntered: String(r.last_entered ?? ''),
      timesEntered: Number(r.times_entered ?? 0),
    }));
  }

  async logShareView(input: { offer: string; email: string; client: string | null }) {
    const { error } = await this.sb.rpc('log_share_view', { p_offer: input.offer, p_email: input.email, p_client: input.client });
    if (error) console.error('[share] view not logged', error.message);
  }

  async exportPageViews(_viewer: Viewer, offer: string): Promise<PageViewRow[]> {
    const { data, error } = await this.sb.rpc('export_page_views', { p_offer: offer });
    if (error) throw new Error(`export_page_views failed: ${error.message}`);
    return (data as Record<string, string | number | null>[]).map((r) => ({
      email: String(r.email ?? ''),
      source: String(r.source ?? ''),
      role: String(r.role ?? ''),
      views: Number(r.views ?? 0),
      firstView: String(r.first_view ?? ''),
      lastView: String(r.last_view ?? ''),
      fromMain: Number(r.from_main ?? 0),
      fromDirect: Number(r.from_direct ?? 0),
      firstFrom: String(r.first_from ?? ''),
    }));
  }

  async recordEvents(_viewer: Viewer, events: EventInput[]) {
    const { error } = await this.sb.rpc('record_events', { p_events: events });
    if (error) throw new Error(`record_events failed: ${error.message}`);
  }

  async logPageView(_viewer: Viewer, offer: string) {
    const { error } = await this.sb.rpc('log_page_view', { p_offer: offer });
    if (error) console.error('[audit] page view not logged', error.message);
  }

  async exportInterest(_viewer: Viewer, offer: string): Promise<InterestExportRow[]> {
    const { data, error } = await this.sb.rpc('export_interest', { p_offer: offer });
    if (error) throw new Error(`export_interest failed: ${error.message}`);
    return (data as Record<string, string | null>[]).map((r) => ({
      submittedAt: r.submitted_at ?? '',
      updatedAt: r.updated_at ?? '',
      memberId: r.member_id ?? '',
      name: r.name ?? '',
      email: r.email ?? '',
      firm: r.firm ?? '',
      amount: r.amount_band ?? '',
      questions: r.questions ?? '',
      legalVersion: r.legal_version ?? '',
      source: r.source ?? 'member',
    }));
  }

  async getNotify(viewer: Viewer): Promise<string[]> {
    const { data, error } = await this.sb.from('offer_notify').select('offer_slug').eq('member_id', viewer.memberId);
    if (error) throw new Error(`notify lookup failed: ${error.message}`);
    return (data as { offer_slug: string }[]).map((r) => r.offer_slug);
  }

  async setNotify(_viewer: Viewer, offer: string, on: boolean) {
    const { error } = await this.sb.rpc('set_offer_notify', { p_offer: offer, p_on: on });
    if (error) {
      if (error.message.includes('rate_limited')) throw new RateLimitedError();
      throw new Error(`set_offer_notify failed: ${error.message}`);
    }
  }

  async activitySummary(_viewer: Viewer): Promise<ActivitySummaryRow[]> {
    const { data, error } = await this.sb.rpc('activity_summary');
    if (error) throw new Error(`activity_summary failed: ${error.message}`);
    return (data as Record<string, string | number | null>[]).map((r) => ({
      offer: String(r.slug ?? ''),
      people: Number(r.people ?? 0),
      views: Number(r.views ?? 0),
      shareEmails: Number(r.share_emails ?? 0),
      interest: Number(r.interest_count ?? 0),
      notify: Number(r.notify_count ?? 0),
    }));
  }

  async exportNotify(_viewer: Viewer, offer: string): Promise<NotifyRow[]> {
    const { data, error } = await this.sb.rpc('export_notify', { p_offer: offer });
    if (error) throw new Error(`export_notify failed: ${error.message}`);
    return (data as Record<string, string | null>[]).map((r) => ({
      name: r.name ?? '',
      email: r.email ?? '',
      role: r.role ?? '',
      requestedAt: r.requested_at ?? '',
    }));
  }
}
