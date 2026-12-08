/**
 * Who is viewing. The middleware (src/middleware.ts) resolves the viewer on every request and
 * puts it on Astro.locals.viewer: from Supabase sign-in in production, or from the local
 * stand-in (src/lib/server/local-backend.ts) in development and tests.
 */
export type Role = 'staff' | 'member';

export interface Viewer {
  role: Role;
  memberId: string;
  firstName: string;
  fullName: string;
  email: string;
  /** True for the local stand-in viewer, never for a real signed-in member. */
  stub: boolean;
}
