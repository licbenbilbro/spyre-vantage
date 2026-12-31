/**
 * The seam between the site and its data: sign-in, interest, events, audit and export.
 * One instance per request, created by the middleware and kept on Astro.locals.backend.
 */
import type { AstroCookies } from 'astro';
import type { Viewer } from '../session';
import type { EventInput, InterestRecord } from '../interest';
import { backendKind, type BackendKind } from './config';

export interface InterestSave {
  offer: string;
  name: string;
  email: string;
  amount: string;
  questions: string;
  legalVersion: string;
  userAgent: string;
}

/** Interest from the share page, where the visitor is not signed in. */
export interface GuestInterestSave {
  offer: string;
  name: string;
  email: string;
  firm: string;
  amount: string;
  questions: string;
  legalVersion: string;
  userAgent: string;
  /** One-way hash of the network address, for the rate limit. */
  client: string | null;
}

/** An email address entered at a share page's email gate. */
export interface ShareAccessSave {
  offer: string;
  email: string;
  userAgent: string;
  /** One-way hash of the network address, for the rate limit. */
  client: string | null;
}

/** One row of the staff list of addresses entered at a share page's email gate. */
export interface ShareAccessRow {
  email: string;
  firstEntered: string;
  lastEntered: string;
  timesEntered: number;
}

/** One row of the staff page-views list: one person on one site, with their view count. */
export interface PageViewRow {
  email: string;
  /** "members site" or "share page". */
  source: string;
  /** member or staff on the members site; empty for the share page. */
  role: string;
  views: number;
  firstView: string;
  lastView: string;
  /** Recorded visits from the main page, and by any other route (see lib/arrival.ts). */
  fromMain: number;
  fromDirect: number;
  /** The first recorded visit: "main", "direct", or empty. */
  firstFrom: string;
}

export interface InterestExportRow {
  submittedAt: string;
  updatedAt: string;
  memberId: string;
  name: string;
  email: string;
  firm: string;
  amount: string;
  questions: string;
  legalVersion: string;
  /** "member" (signed in) or "share page". */
  source: string;
}

/** One row of the staff list of members who asked to hear when a Coming soon offer opens. */
export interface NotifyRow {
  name: string;
  email: string;
  role: string;
  requestedAt: string;
}

/** One offer's totals on the Staff reports page. The same counts as its activity page; no personal data. */
export interface ActivitySummaryRow {
  offer: string;
  /** Distinct addresses that looked, on either site, staff excluded. */
  people: number;
  /** Their page views. */
  views: number;
  shareEmails: number;
  interest: number;
  notify: number;
}

/** What was typed on the sign-in form. email is the lower-cased address when it is valid, else null. */
export interface SignInInput {
  entered: string;
  email: string | null;
  /** A one-way hash of the requester's network address, for the rate limit. */
  client: string | null;
}

/** previewLink: the stand-in only, which sends no email and shows the link instead. */
export type SignInResult = { ok: true; previewLink?: string } | { ok: false; error: 'invalid' | 'rate_limited' | 'send' };

/** One row of the staff visitor list: every address entered on the sign-in form, and every member. */
export interface VisitorRow {
  email: string;
  status: string;
  role: string;
  source: string;
  firstSeen: string;
  lastRequest: string;
  linkRequests: number;
  confirmedAt: string;
  termsVersion: string;
  termsAcceptedAt: string;
}

/** Thrown for the IF-9 rate limit (5 submissions per member per hour). */
export class RateLimitedError extends Error {
  constructor() {
    super('rate_limited');
  }
}

export interface Backend {
  readonly kind: Exclude<BackendKind, 'unconfigured'>;
  /** The signed-in, active member, or null. */
  getViewer(): Promise<Viewer | null>;
  /**
   * Records what was typed (valid or not) and, for a valid address within the rate limits,
   * emails a sign-in link. Anyone may sign up (open sign-in, Dec 8, 2026).
   */
  requestSignIn(input: SignInInput, redirectTo: string): Promise<SignInResult>;
  /** Completes sign-in from the email link (token_hash + type, or a PKCE code). */
  completeSignIn(params: URLSearchParams): Promise<boolean>;
  signOut(): Promise<void>;
  /** Records that the viewer accepted the Terms and Privacy notice at this legal text version. */
  acceptTerms(viewer: Viewer, version: string): Promise<void>;
  /** Staff only. With download: true the call is logged as an export (CS-9). */
  listVisitors(viewer: Viewer, opts: { download: boolean }): Promise<VisitorRow[]>;
  getInterest(viewer: Viewer, offer: string): Promise<InterestRecord | null>;
  /** IF-9: one record per member and offer; an update overwrites it and keeps a history row. */
  saveInterest(viewer: Viewer, input: InterestSave): Promise<{ record: InterestRecord; updated: boolean }>;
  /** Share page: one row per submission, rate-limited by network address, email and offer. */
  saveGuestInterest(input: GuestInterestSave): Promise<{ submittedAt: string }>;
  /** Share page email gate: one row each time an address is entered, rate-limited by network address and offer. */
  registerShareAccess(input: ShareAccessSave): Promise<void>;
  /** Staff only, one row per address, and logged (CS-9). */
  exportShareAccess(viewer: Viewer, offer: string): Promise<ShareAccessRow[]>;
  /** A let-in browser opened a gated share page. Never throws: a failed log must not stop the page. */
  logShareView(input: { offer: string; email: string; client: string | null }): Promise<void>;
  /** Staff only: who has looked at the offer, on the members site and the share page. Logged (CS-9). */
  exportPageViews(viewer: Viewer, offer: string): Promise<PageViewRow[]>;
  recordEvents(viewer: Viewer, events: EventInput[]): Promise<void>;
  logPageView(viewer: Viewer, offer: string): Promise<void>;
  /** IF-14: staff only, and logged (CS-9). */
  exportInterest(viewer: Viewer, offer: string): Promise<InterestExportRow[]>;
  /** Notify me (Dec 21, 2026): the Coming soon offers this viewer asked to hear about. */
  getNotify(viewer: Viewer): Promise<string[]>;
  /** Turns Notify me on or off for one offer; rate-limited (RateLimitedError). The caller checks the offer is Coming soon. */
  setNotify(viewer: Viewer, offer: string, on: boolean): Promise<void>;
  /** Staff only: who asked to hear about one offer, newest first. Logged (CS-9). */
  exportNotify(viewer: Viewer, offer: string): Promise<NotifyRow[]>;
  /** Staff only: totals for every offer with activity. Counts only, so not logged. */
  activitySummary(viewer: Viewer): Promise<ActivitySummaryRow[]>;
}

export interface RequestContext {
  request: Request;
  cookies: AstroCookies;
  url: URL;
}

export async function createBackend(ctx: RequestContext): Promise<Backend | null> {
  const kind = backendKind();
  if (kind === 'supabase') return new (await import('./supabase-backend')).SupabaseBackend(ctx);
  if (kind === 'local') return new (await import('./local-backend')).LocalBackend(ctx);
  return null;
}
