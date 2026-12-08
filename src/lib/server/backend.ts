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
}

export type SignInResult = { ok: true } | { ok: false; error: string };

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
  /** Sends the email sign-in link. Never reveals whether the address belongs to a member. */
  requestSignIn(email: string, redirectTo: string): Promise<SignInResult>;
  /** Completes sign-in from the email link (token_hash + type, or a PKCE code). */
  completeSignIn(params: URLSearchParams): Promise<boolean>;
  signOut(): Promise<void>;
  getInterest(viewer: Viewer, offer: string): Promise<InterestRecord | null>;
  /** IF-9: one record per member and offer; an update overwrites it and keeps a history row. */
  saveInterest(viewer: Viewer, input: InterestSave): Promise<{ record: InterestRecord; updated: boolean }>;
  recordEvents(viewer: Viewer, events: EventInput[]): Promise<void>;
  logPageView(viewer: Viewer, offer: string): Promise<void>;
  /** IF-14: staff only, and logged (CS-9). */
  exportInterest(viewer: Viewer, offer: string): Promise<InterestExportRow[]>;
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
