/**
 * Invite a member (or Spyre staff) to Vantage Club: creates the sign-in account, sends
 * Supabase's invite email, and adds the members row (CS-2).
 *
 *   npm run invite -- --email jane@family.office --name "Jane Doe" [--first Jane] [--firm "Doe Family Office"]
 *                     [--role staff] [--basis "Spyre has a reasonable belief: ..."] [--invited-by ben@...]
 *
 * Needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SITE_URL in the environment (or .env).
 * The service-role key bypasses row-level security: keep it on staff computers only, never
 * in Vercel or the repo.
 */
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';

try {
  process.loadEnvFile();
} catch {
  /* no .env */
}

const { values: a } = parseArgs({
  options: {
    email: { type: 'string' },
    name: { type: 'string' },
    first: { type: 'string' },
    firm: { type: 'string' },
    role: { type: 'string', default: 'member' },
    basis: { type: 'string' },
    'invited-by': { type: 'string' },
  },
});

const fail = (msg: string): never => {
  console.error(msg);
  process.exit(1);
};

const url = process.env.SUPABASE_URL ?? fail('Set SUPABASE_URL.');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? fail('Set SUPABASE_SERVICE_ROLE_KEY (staff computer only).');
const site = (process.env.SITE_URL ?? fail('Set SITE_URL, e.g. https://vantage.example.com')).replace(/\/$/, '');
const email = (a.email ?? fail('--email is required')).trim().toLowerCase();
const fullName = (a.name ?? fail('--name is required')).trim();
const firstName = (a.first ?? fullName.split(/\s+/)[0] ?? fullName).trim();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(`Not an email address: ${email}`);
if (a.role !== 'member' && a.role !== 'staff') fail('--role must be member or staff');

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

let invitedBy: string | null = null;
if (a['invited-by']) {
  const { data } = await sb.from('members').select('id').eq('email', a['invited-by'].trim().toLowerCase()).maybeSingle();
  invitedBy = data?.id ?? fail(`No member with email ${a['invited-by']}`);
}

const { data: invited, error } = await sb.auth.admin.inviteUserByEmail(email, { redirectTo: `${site}/auth/confirm?next=/offerings` });
if (error || !invited.user) fail(`Invite failed: ${error?.message ?? 'no user returned'}`);

const { error: insertError } = await sb.from('members').insert({
  id: invited.user!.id,
  email,
  full_name: fullName,
  first_name: firstName,
  firm: a.firm ?? null,
  role: a.role,
  invited_by: invitedBy,
  accreditation_basis: a.basis ?? null,
});
if (insertError) fail(`Account created and invite sent, but the members row failed: ${insertError.message}. Add it in the Supabase table editor.`);

console.log(`Invited ${fullName} <${email}> as ${a.role}. They will receive an email with a sign-in link.`);
