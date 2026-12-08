/**
 * Production back end: Supabase Auth (invite-only email links) and Postgres.
 *
 * Every query runs as the signed-in member, with the publishable (anon) key and the member's
 * session, so row-level security decides what each request can read or write. The site never
 * holds the service-role key. Writes go through the SQL functions in supabase/migrations,
 * which keep history, summaries and the audit log in step.
 */
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { EmailOtpType, SupabaseClient } from '@supabase/supabase-js';
import type { Viewer } from '../session';
import type { EventInput, InterestRecord } from '../interest';
import { env, isSecureContext } from './config';
import { RateLimitedError, type Backend, type InterestExportRow, type InterestSave, type RequestContext, type SignInResult } from './backend';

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

  getViewer(): Promise<Viewer | null> {
    this.viewer ??= (async () => {
      // getUser() checks the session with Supabase Auth, so a revoked session stops working at once.
      const { data, error } = await this.sb.auth.getUser();
      if (error || !data.user) return null;
      const { data: m, error: mErr } = await this.sb
        .from('members')
        .select('id, email, full_name, first_name, role, status')
        .eq('id', data.user.id)
        .maybeSingle();
      if (mErr) console.error('[auth] member lookup failed', mErr.message);
      if (!m || m.status !== 'active') return null;
      return { role: m.role === 'staff' ? 'staff' : 'member', memberId: m.id, firstName: m.first_name, fullName: m.full_name, email: m.email, stub: false };
    })();
    return this.viewer;
  }

  async requestSignIn(email: string, redirectTo: string): Promise<SignInResult> {
    const { error } = await this.sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } });
    if (!error) return { ok: true };
    // Unknown addresses fail with "Signups not allowed"; report success anyway so the form
    // never reveals who is a member. Rate limits and outages are worth surfacing.
    if (error.status === 429) return { ok: false, error: 'Too many sign-in requests. Please wait a minute and try again.' };
    if (error.status && error.status >= 500) {
      console.error('[auth] sign-in link failed', error.message);
      return { ok: false, error: 'We could not send a sign-in link just now. Please try again shortly.' };
    }
    return { ok: true };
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
    }));
  }
}
