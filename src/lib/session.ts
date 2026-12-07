/**
 * STAND-IN for sign-in (Phase 4 replaces this with the auth provider's session).
 * The static build renders for one viewer role, chosen by the STUB_ROLE env var:
 *  - staff (default): sees drafts and staff-only offers, with a "Draft — not visible to members" banner
 *  - member: sees only published offers visible to members
 */
import { getSite } from './site';

export type Role = 'staff' | 'member';

export interface Viewer {
  role: Role;
  memberId: string;
  firstName: string;
  fullName: string;
  email: string;
  stub: true;
}

export function getViewer(): Viewer {
  const role: Role = (import.meta.env.STUB_ROLE ?? process.env.STUB_ROLE) === 'member' ? 'member' : 'staff';
  const m = getSite().stubMember;
  return { role, memberId: 'stub-member-1', firstName: m.firstName, fullName: m.fullName, email: m.email, stub: true };
}
