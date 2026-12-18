/**
 * Who is viewing. The middleware (src/middleware.ts) resolves the viewer on every request and
 * puts it on Astro.locals.viewer: from Supabase sign-in in production, or from the local
 * stand-in (src/lib/server/local-backend.ts) in development and tests.
 */
export type Role = 'staff' | 'member';

export interface Viewer {
  role: Role;
  memberId: string;
  /** Empty for people who signed themselves up and have not given a name yet. */
  firstName: string;
  fullName: string;
  email: string;
  /** The legal text version (site.yaml legalVersion) the viewer last accepted, or null. */
  termsVersion: string | null;
  /** True for the local stand-in viewer, never for a real signed-in member. */
  stub: boolean;
  /** Offers this person may preview before release (public.offer_reviewers, Dec 17, 2026). Staff see every offer anyway. */
  reviewOffers: string[];
}

/**
 * How long a sign-in lasts before the emailed link is needed again (decided Dec 8, 2026).
 * Staff are shorter because they can download investor data.
 */
export const SESSION_HOURS: Record<Role, number> = { member: 24 * 30, staff: 12 };

/** True when a sign-in made at signedInAt (ms) is past its role's limit, or the time is unknown. */
export function sessionExpired(role: Role, signedInAt: number | null, now = Date.now()): boolean {
  if (signedInAt === null || !Number.isFinite(signedInAt)) return true;
  return now - signedInAt > SESSION_HOURS[role] * 60 * 60 * 1000;
}
