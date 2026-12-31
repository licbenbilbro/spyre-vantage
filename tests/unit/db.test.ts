/**
 * Runs the Supabase migration in PGlite (Postgres in WebAssembly) and checks row-level
 * security and the SQL functions the site calls. A small stand-in for Supabase's auth schema
 * and roles is created first; requests are simulated by switching to the "authenticated" role
 * with the member's ID in request.jwt.claim.sub, as Supabase does.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../../src/lib/load';

const STAFF = '00000000-0000-4000-8000-000000000001';
const ALEX = '00000000-0000-4000-8000-000000000002';
const SAM = '00000000-0000-4000-8000-000000000003';
const NEW = '00000000-0000-4000-8000-000000000004';
const UNCONFIRMED = '00000000-0000-4000-8000-000000000005';

const SUPABASE_STANDIN = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  -- Supabase grants table privileges to these roles by default; the migration must revoke them.
  alter default privileges in schema public grant all on tables to anon, authenticated;
`;

let db: PGlite;

/** Runs fn as the given member (or anonymously), like a request through the Supabase API. */
async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

const submit = (offer: string, amount: string, questions = '') =>
  db.query<{ r: { record: { amount_band: string; submitted_at: string }; updated: boolean } }>(
    `select public.submit_interest($1, 'Alex Morgan', 'alex@example.com', $2, $3, 'v1', 'test-agent') as r`,
    [offer, amount, questions],
  );

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STANDIN);
  const dir = join(ROOT, 'supabase/migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(readFileSync(join(dir, f), 'utf8'));
  await db.exec(`
    insert into auth.users values ('${STAFF}'), ('${ALEX}'), ('${SAM}');
    insert into public.members (id, email, full_name, first_name, role) values
      ('${STAFF}', 'staff@example.com', 'Sta Ff', 'Sta', 'staff'),
      ('${ALEX}', 'alex@example.com', 'Alex Morgan', 'Alex', 'member'),
      ('${SAM}', 'sam@example.com', 'Sam Lee', 'Sam', 'member');
  `);
}, 60_000);

describe('interest', () => {
  it('saves, then updates with a history row (IF-9)', async () => {
    await as(ALEX, async () => {
      const first = (await submit('adventris', '$501K – $5M')).rows[0]!.r;
      expect(first.updated).toBe(false);
      const second = (await submit('adventris', '$5M – $10M', 'Wire date?')).rows[0]!.r;
      expect(second.updated).toBe(true);
      expect(second.record.amount_band).toBe('$5M – $10M');
      expect(second.record.submitted_at).toBe(first.record.submitted_at);
      const own = await db.query<{ amount_band: string }>(`select amount_band from public.interest`);
      expect(own.rows).toEqual([{ amount_band: '$5M – $10M' }]);
    });
    const history = await db.query(`select amount_band from public.interest_history where member_id = $1`, [ALEX]);
    expect(history.rows).toEqual([{ amount_band: '$501K – $5M' }]);
    const audit = await db.query(`select action from public.audit_log where member_id = $1 order by id`, [ALEX]);
    expect(audit.rows.map((r) => (r as { action: string }).action)).toEqual(['interest_submitted', 'interest_updated']);
  });

  it('members see only their own interest; staff see all (CS-9)', async () => {
    await as(SAM, () => submit('adventris', 'Under $500K'));
    expect((await as(SAM, () => db.query(`select member_id from public.interest`))).rows).toEqual([{ member_id: SAM }]);
    expect((await as(STAFF, () => db.query(`select member_id from public.interest`))).rows).toHaveLength(2);
    expect((await as(null, () => db.query(`select 1 from public.interest`).catch((e: Error) => e.message)))).toMatch(/permission denied/);
  });

  it('refuses direct writes, even to your own rows', async () => {
    const err = await as(ALEX, () => db.query(`update public.interest set amount_band = 'x' where member_id = $1`, [ALEX]).catch((e: Error) => e.message));
    expect(err).toMatch(/permission denied/);
    const err2 = await as(ALEX, () => db.query(`update public.members set role = 'staff' where id = $1`, [ALEX]).catch((e: Error) => e.message));
    expect(err2).toMatch(/permission denied/);
  });

  it('rate-limits to 5 submissions an hour', async () => {
    const err = await as(SAM, async () => {
      for (let i = 0; i < 4; i++) await submit('etched', 'Under $500K');
      return submit('etched', 'Under $500K').catch((e: Error) => e.message);
    });
    expect(err).toMatch(/rate_limited/);
  });

  it('refuses anonymous callers and suspended members', async () => {
    expect(await as(null, () => submit('adventris', 'x').catch((e: Error) => e.message))).toMatch(/permission denied/);
    await db.exec(`update public.members set status = 'suspended' where id = '${SAM}'`);
    expect(await as(SAM, () => submit('lights', 'x').catch((e: Error) => e.message))).toMatch(/not_member/);
    await db.exec(`update public.members set status = 'active' where id = '${SAM}'`);
  });
});

describe('events and summaries', () => {
  const ev = (name: string, props: Record<string, unknown>, view = 'v1') => ({ name, offer: 'adventris', session: 's1', at: new Date().toISOString(), props: { ...props, view } });

  it('stores events and rebuilds the member summary (ET-2)', async () => {
    await as(ALEX, () =>
      db.query(`select public.record_events($1::jsonb)`, [
        JSON.stringify([
          ev('offer_view_start', { referrer: 'home_card', device: 'desktop' }),
          ev('section_view', { section: 'risks', seconds: 3 }),
          ev('section_view', { section: 'team', seconds: 3 }),
          ev('read_more_open', { panel: 'p1', section: 'team' }),
          ev('calculator_use', { investmentUsd: 750000, multiple: 9.9 }),
          ev('offer_view_end', { activeSeconds: 40, partial: true }),
          ev('offer_view_end', { activeSeconds: 95 }),
          ev('offer_view_start', {}, 'v2'),
          ev('offer_view_end', { activeSeconds: 'not a number' }, 'v2'),
          ev('offer_view_end', { activeSeconds: 20 }, 'v2'),
        ]),
      ]),
    );
    const s = (await db.query<Record<string, unknown>>(`select * from public.member_offer_summary where member_id = $1 and offer_slug = 'adventris'`, [ALEX])).rows[0]!;
    expect(s.visits).toBe(2);
    expect(s.active_seconds).toBe(115); // last report per page load: 95 + 20
    expect(s.sections_viewed).toEqual(['risks', 'team']);
    expect(s.read_more_opens).toBe(1);
    expect(s.calculator_sessions).toBe(1);
    expect(Number(s.max_amount_tried)).toBe(750000);
    expect(s.interest_band).toBe('$5M – $10M'); // from the interest test above
  });

  it('flags staff events and keeps them out of summaries (ET-3)', async () => {
    await as(STAFF, () => db.query(`select public.record_events($1::jsonb)`, [JSON.stringify([ev('offer_view_start', {})])]));
    const flagged = await db.query(`select is_staff from public.events where member_id = $1`, [STAFF]);
    expect(flagged.rows).toEqual([{ is_staff: true }]);
    expect((await db.query(`select 1 from public.member_offer_summary where member_id = $1`, [STAFF])).rows).toHaveLength(0);
  });

  it('members cannot read events, summaries or the audit log', async () => {
    for (const t of ['events', 'member_offer_summary', 'audit_log', 'interest_history']) {
      expect((await as(ALEX, () => db.query(`select 1 from public.${t}`))).rows).toHaveLength(0);
    }
  });

  it('refuses batches over 50 events', async () => {
    const big = JSON.stringify(Array.from({ length: 51 }, () => ev('cta_click', {})));
    expect(await as(ALEX, () => db.query(`select public.record_events($1::jsonb)`, [big]).catch((e: Error) => e.message))).toMatch(/bad_batch/);
  });

  it('the summary rebuild cannot be called from the API', async () => {
    const err = await as(ALEX, () => db.query(`select public.refresh_member_offer_summary($1, 'adventris')`, [ALEX]).catch((e: Error) => e.message));
    expect(err).toMatch(/permission denied/);
  });
});

describe('page views and export', () => {
  it('logs page views (CS-11)', async () => {
    await as(ALEX, () => db.query(`select public.log_page_view('adventris')`));
    expect((await db.query(`select 1 from public.audit_log where member_id = $1 and action = 'page_view'`, [ALEX])).rows).toHaveLength(1);
  });

  it('export is staff only and logged (IF-14, CS-9)', async () => {
    expect(await as(ALEX, () => db.query(`select * from public.export_interest('adventris')`).catch((e: Error) => e.message))).toMatch(/forbidden/);
    const rows = (await as(STAFF, () => db.query<{ member_id: string; firm: string | null }>(`select * from public.export_interest('adventris')`))).rows;
    expect(rows.map((r) => r.member_id).sort()).toEqual([ALEX, SAM].sort());
    const log = await db.query<{ detail: { rows: number } }>(`select detail from public.audit_log where member_id = $1 and action = 'admin_export'`, [STAFF]);
    expect(log.rows[0]!.detail.rows).toBe(2);
  });
});

describe('open sign-in (Dec 8, 2026)', () => {
  const begin = (entered: string, email: string | null, client = 'c1') =>
    as(null, () => db.query<{ r: { id: number | null; allowed: boolean; reason: string } }>(`select public.begin_sign_in_request($1, $2, $3) as r`, [entered, email, client])).then((q) => q.rows[0]!.r);

  it('records every address entered, valid or not, and anonymous callers can do it', async () => {
    const ok = await begin(' Pat@Example.com ', 'Pat@Example.com');
    expect(ok.allowed).toBe(true);
    await as(null, () => db.query(`select public.finish_sign_in_request($1, 'sent')`, [ok.id]));
    const bad = await begin('pat@example', null);
    expect(bad).toMatchObject({ allowed: false, reason: 'invalid_format' });
    const rows = (await db.query<{ email_entered: string; email: string | null; outcome: string }>(`select email_entered, email, outcome from public.sign_in_requests order by id`)).rows;
    expect(rows).toEqual([
      { email_entered: 'Pat@Example.com', email: 'pat@example.com', outcome: 'sent' },
      { email_entered: 'pat@example', email: null, outcome: 'invalid_format' },
    ]);
  });

  it('finish only changes a pending request', async () => {
    const r = await begin('lee@example.com', 'lee@example.com');
    await as(null, () => db.query(`select public.finish_sign_in_request($1, 'send_failed')`, [r.id]));
    await as(null, () => db.query(`select public.finish_sign_in_request($1, 'sent')`, [r.id]));
    expect((await db.query(`select outcome from public.sign_in_requests where id = $1`, [r.id])).rows).toEqual([{ outcome: 'send_failed' }]);
  });

  it('limits links to 5 an hour per address and 20 per network address', async () => {
    for (let i = 0; i < 5; i++) expect((await begin('kim@example.com', 'kim@example.com', 'c2')).allowed).toBe(true);
    expect(await begin('kim@example.com', 'kim@example.com', 'c3')).toMatchObject({ allowed: false, reason: 'rate_limited' });
    for (let i = 0; i < 15; i++) await begin(`u${i}@example.com`, `u${i}@example.com`, 'c2');
    expect(await begin('fresh@example.com', 'fresh@example.com', 'c2')).toMatchObject({ allowed: false, reason: 'rate_limited' });
    expect((await begin('fresh@example.com', 'fresh@example.com', 'c4')).allowed).toBe(true);
  });

  it('nobody but staff can read the requests', async () => {
    expect((await as(ALEX, () => db.query(`select 1 from public.sign_in_requests`))).rows).toHaveLength(0);
    expect(await as(null, () => db.query(`select 1 from public.sign_in_requests`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect((await as(STAFF, () => db.query(`select 1 from public.sign_in_requests`))).rows.length).toBeGreaterThan(0);
  });

  it('a confirmed sign-up becomes a member; an unconfirmed one cannot', async () => {
    await db.exec(`insert into auth.users values ('${NEW}', 'Pat@Example.com', now()), ('${UNCONFIRMED}', 'kim@example.com', null)`);
    expect((await as(NEW, () => db.query<{ s: string }>(`select public.register_self() as s`))).rows[0]!.s).toBe('active');
    expect((await as(NEW, () => db.query<{ s: string }>(`select public.register_self() as s`))).rows[0]!.s).toBe('active');
    const m = (await db.query(`select email, role, source, full_name from public.members where id = $1`, [NEW])).rows;
    expect(m).toEqual([{ email: 'pat@example.com', role: 'member', source: 'self_sign_up', full_name: '' }]);
    expect((await db.query(`select 1 from public.audit_log where member_id = $1 and action = 'self_sign_up'`, [NEW])).rows).toHaveLength(1);
    expect(await as(UNCONFIRMED, () => db.query(`select public.register_self()`).catch((e: Error) => e.message))).toMatch(/not_confirmed/);
  });

  it('a suspended member stays suspended when they sign in again', async () => {
    await db.exec(`update public.members set status = 'suspended' where id = '${NEW}'`);
    expect((await as(NEW, () => db.query<{ s: string }>(`select public.register_self() as s`))).rows[0]!.s).toBe('suspended');
    await db.exec(`update public.members set status = 'active' where id = '${NEW}'`);
  });

  it('records terms acceptance with the version', async () => {
    await as(NEW, () => db.query(`select public.accept_terms('2026-12-07-draft')`));
    const m = (await db.query<{ terms_version: string; terms_accepted_at: string | null }>(`select terms_version, terms_accepted_at from public.members where id = $1`, [NEW])).rows[0]!;
    expect(m.terms_version).toBe('2026-12-07-draft');
    expect(m.terms_accepted_at).not.toBeNull();
    expect(await as(null, () => db.query(`select public.accept_terms('x')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
  });

  it('the visitor list is staff only, covers every address, and downloads are logged', async () => {
    expect(await as(ALEX, () => db.query(`select * from public.list_visitors()`).catch((e: Error) => e.message))).toMatch(/forbidden/);
    const rows = (await as(STAFF, () => db.query<{ email: string; status: string; link_requests: number }>(`select * from public.list_visitors(true)`))).rows;
    const by = Object.fromEntries(rows.map((r) => [r.email, r]));
    expect(by['pat@example.com']).toMatchObject({ status: 'Accepted terms', link_requests: 1 });
    expect(by['lee@example.com']).toMatchObject({ status: 'Link not sent' });
    expect(by['kim@example.com']).toMatchObject({ status: 'Link sent, not confirmed', link_requests: 6 });
    expect(by['pat@example']).toMatchObject({ status: 'Not a valid email address' });
    expect(by['alex@example.com']).toMatchObject({ status: 'Confirmed, terms not accepted', link_requests: 0 });
    const log = await db.query<{ detail: { rows: number } }>(`select detail from public.audit_log where member_id = $1 and action = 'visitor_export'`, [STAFF]);
    expect(log.rows[0]!.detail.rows).toBe(rows.length);
  });

  it('members cannot make themselves staff or read the visitor list', async () => {
    expect(await as(NEW, () => db.query(`update public.members set role = 'staff' where id = $1`, [NEW]).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(NEW, () => db.query(`select public.list_visitors()`).catch((e: Error) => e.message))).toMatch(/forbidden/);
  });
});

describe('staff allowlist (Dec 8, 2026)', () => {
  const LISTED = '00000000-0000-4000-8000-000000000006';
  const role = async (id: string) => (await db.query<{ role: string }>(`select role from public.members where id = $1`, [id])).rows[0]?.role;

  it('a listed address joins as staff on first sign-in', async () => {
    await db.exec(`insert into public.staff_allowlist (email, note) values ('rebecca@example.com', 'Reviewer')`);
    await db.exec(`insert into auth.users values ('${LISTED}', 'Rebecca@Example.com', now())`);
    expect((await as(LISTED, () => db.query<{ s: string }>(`select public.register_self() as s`))).rows[0]!.s).toBe('active');
    expect(await role(LISTED)).toBe('staff');
    const log = await db.query<{ detail: { role: string } }>(`select detail from public.audit_log where member_id = $1 and action = 'self_sign_up'`, [LISTED]);
    expect(log.rows[0]!.detail.role).toBe('staff');
  });

  it('listing an existing member promotes them at once, and it is logged', async () => {
    expect(await role(SAM)).toBe('member');
    await db.exec(`insert into public.staff_allowlist (email) values ('sam@example.com')`);
    expect(await role(SAM)).toBe('staff');
    expect((await db.query(`select 1 from public.audit_log where member_id = $1 and action = 'made_staff'`, [SAM])).rows).toHaveLength(1);
  });

  it('an unlisted sign-up is still a member', async () => {
    expect(await role(NEW)).toBe('member');
  });

  it('only staff can read the list, and nobody can write it through the API', async () => {
    expect((await as(ALEX, () => db.query(`select 1 from public.staff_allowlist`))).rows).toHaveLength(0);
    expect((await as(STAFF, () => db.query(`select 1 from public.staff_allowlist`))).rows.length).toBe(2);
    expect(await as(null, () => db.query(`select 1 from public.staff_allowlist`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(ALEX, () => db.query(`insert into public.staff_allowlist (email) values ('alex@example.com')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(STAFF, () => db.query(`insert into public.staff_allowlist (email) values ('x@example.com')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(ALEX, () => db.query(`select public.promote_listed_member()`).catch((e: Error) => e.message))).toMatch(/permission denied|trigger/);
  });

  it('addresses must be stored lower-case', async () => {
    expect(await db.query(`insert into public.staff_allowlist (email) values ('Mixed@Example.com')`).catch((e: Error) => e.message)).toMatch(/check constraint/);
  });
});

describe('share page interest (Dec 8, 2026)', () => {
  const guest = (email: string, client: string | null = 'abcdef0123456789', offer = 'etched') =>
    as(null, () => db.query<{ t: string }>(
      `select public.submit_guest_interest($1, 'Jordan Broker', $2, 'Example Securities', '$1M – $5M', '', '2026-12-08', 'test', $3) as t`,
      [offer, email, client],
    ));

  it('anyone can submit without signing in, and staff see it in the export', async () => {
    expect((await guest('jordan@example.com')).rows[0]!.t).toBeTruthy();
    const rows = (await as(STAFF, () => db.query<{ email: string; source: string; member_id: string | null; firm: string }>(`select * from public.export_interest('etched')`))).rows;
    const g = rows.find((r) => r.email === 'jordan@example.com')!;
    expect(g.source).toBe('share page');
    expect(g.member_id).toBeNull();
    expect(g.firm).toBe('Example Securities');
  });

  it('nobody but staff can read it, and nobody can write it directly', async () => {
    expect(await as(null, () => db.query(`select 1 from public.guest_interest`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect((await as(ALEX, () => db.query(`select 1 from public.guest_interest`))).rows).toHaveLength(0);
    expect((await as(STAFF, () => db.query(`select 1 from public.guest_interest`))).rows.length).toBeGreaterThan(0);
    expect(await as(null, () => db.query(`insert into public.guest_interest (offer_slug, name, email, amount_band, legal_version) values ('etched', 'x', 'x@example.com', 'x', 'x')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(ALEX, () => db.query(`select * from public.export_interest('etched')`).catch((e: Error) => e.message))).toMatch(/forbidden/);
    expect(await as(null, () => db.query(`select * from public.export_interest('etched')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
  });

  it('rate-limits by email and by network address', async () => {
    await guest('repeat@example.com', 'aaaaaaaaaaaaaaaa');
    await guest('repeat@example.com', 'bbbbbbbbbbbbbbbb');
    await guest('repeat@example.com', 'cccccccccccccccc');
    expect(await guest('repeat@example.com', 'dddddddddddddddd').catch((e: Error) => e.message)).toMatch(/rate_limited/);
    for (let i = 0; i < 5; i++) await guest(`p${i}@example.com`, '1111111111111111');
    expect(await guest('p9@example.com', '1111111111111111').catch((e: Error) => e.message)).toMatch(/rate_limited/);
  });

  it('rejects bad values', async () => {
    expect(await guest('bad@example.com', null, 'Not A Slug').catch((e: Error) => e.message)).toMatch(/check constraint/);
    expect(await guest('bad@example.com', 'not-hex').catch((e: Error) => e.message)).toMatch(/check constraint/);
  });
});

describe('share page email gate (Dec 9, 2026)', () => {
  const enter = (email: string, client: string | null = 'feedfacefeedface', offer = 'etched') =>
    as(null, () => db.query<{ t: string }>(`select public.register_share_access($1, $2, 'test', $3) as t`, [offer, email, client]));

  it('anyone can enter an address without signing in; staff get one row per address', async () => {
    expect((await enter('Visitor@Example.com', 'abababababababab')).rows[0]!.t).toBeTruthy();
    await enter('visitor@example.com', 'cdcdcdcdcdcdcdcd');
    await enter('other@example.com', 'efefefefefefefef');
    const rows = (await as(STAFF, () => db.query<{ email: string; times_entered: string }>(`select * from public.export_share_access('etched')`))).rows;
    expect(Number(rows.find((r) => r.email === 'visitor@example.com')?.times_entered)).toBe(2);
    expect(Number(rows.find((r) => r.email === 'other@example.com')?.times_entered)).toBe(1);
    const logged = await db.query<{ n: string }>(`select count(*) as n from public.audit_log where action = 'admin_export' and detail->>'list' = 'share_access'`);
    expect(Number(logged.rows[0]!.n)).toBeGreaterThan(0);
  });

  it('nobody but staff can read it, and nobody can write it directly', async () => {
    expect(await as(null, () => db.query(`select 1 from public.share_access`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect((await as(ALEX, () => db.query(`select 1 from public.share_access`))).rows).toHaveLength(0);
    expect((await as(STAFF, () => db.query(`select 1 from public.share_access`))).rows.length).toBeGreaterThan(0);
    expect(await as(null, () => db.query(`insert into public.share_access (offer_slug, email) values ('etched', 'x@example.com')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(ALEX, () => db.query(`select * from public.export_share_access('etched')`).catch((e: Error) => e.message))).toMatch(/forbidden/);
    expect(await as(null, () => db.query(`select * from public.export_share_access('etched')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
  });

  it('rate-limits by network address', async () => {
    for (let i = 0; i < 20; i++) await enter(`r${i}@example.com`, '2222222222222222');
    expect(await enter('r99@example.com', '2222222222222222').catch((e: Error) => e.message)).toMatch(/rate_limited/);
  });

  it('rejects bad values', async () => {
    expect(await enter('bad@example.com', null, 'Not A Slug').catch((e: Error) => e.message)).toMatch(/check constraint/);
    expect(await enter('bad@example.com', 'not-hex').catch((e: Error) => e.message)).toMatch(/check constraint/);
  });
});

describe('page views for staff (Dec 10, 2026)', () => {
  const view = (email: string, client: string | null = '3333333333333333') =>
    as(null, () => db.query(`select public.log_share_view('etched', $1, $2)`, [email, client]));

  it('joins members-site views and share-page views, one row per person and source', async () => {
    await as(ALEX, () => db.query(`select public.log_page_view('etched')`));
    await as(ALEX, () => db.query(`select public.log_page_view('etched')`));
    await view('Looker@Example.com');
    await view('looker@example.com');
    await view('looker@example.com');
    const rows = (await as(STAFF, () => db.query<{ email: string; source: string; role: string; views: number }>(`select * from public.export_page_views('etched')`))).rows;
    const share = rows.find((r) => r.email === 'looker@example.com')!;
    expect(share.source).toBe('share page');
    expect(Number(share.views)).toBe(3);
    const member = rows.find((r) => r.source === 'members site' && r.role === 'member')!;
    expect(Number(member.views)).toBeGreaterThanOrEqual(2);
  });

  it('shows how each person arrived: main page, direct link, and which came first (Dec 31, 2026)', async () => {
    const start = (referrer: string | null, at: string) => ({ name: 'offer_view_start', offer: 'routes', session: 's', at, props: referrer ? { referrer } : {} });
    const visit = (uid: string, events: unknown[]) =>
      as(uid, async () => {
        for (const _ of events) await db.query(`select public.log_page_view('routes')`);
        await db.query(`select public.record_events($1::jsonb)`, [JSON.stringify(events)]);
      });
    // Alex: a direct link that went through sign-in, then twice from the main page. Sent out of order.
    await visit(ALEX, [start('home_card', '2026-12-02T10:00:00Z'), start('internal', '2026-12-01T10:00:00Z'), start('home_card', '2026-12-03T10:00:00Z')]);
    // Sam: one visit from the main page and one whose route was not recorded.
    await visit(SAM, [start('home_card', '2026-12-02T10:00:00Z'), start(null, '2026-12-01T10:00:00Z')]);
    await as(null, () => db.query(`select public.log_share_view('routes', 'looker@example.com', null)`));
    type Row = { email: string; views: number; from_main: number; from_direct: number; first_from: string | null };
    const rows = (await as(STAFF, () => db.query<Row>(`select * from public.export_page_views('routes')`))).rows;
    const pick = (email: string) => rows.filter((r) => r.email === email).map((r) => [Number(r.views), Number(r.from_main), Number(r.from_direct), r.first_from]);
    expect(pick('alex@example.com')).toEqual([[3, 2, 1, 'direct']]);
    expect(pick('sam@example.com')).toEqual([[2, 1, 0, 'main']]);
    expect(pick('looker@example.com')).toEqual([[1, 0, 0, null]]);
  });

  it('nobody but staff can read it, and nobody can write it directly', async () => {
    expect(await as(null, () => db.query(`select 1 from public.share_views`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect((await as(ALEX, () => db.query(`select 1 from public.share_views`))).rows).toHaveLength(0);
    expect(await as(null, () => db.query(`insert into public.share_views (offer_slug, email) values ('etched', 'x@example.com')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(ALEX, () => db.query(`select * from public.export_page_views('etched')`).catch((e: Error) => e.message))).toMatch(/forbidden/);
    expect(await as(null, () => db.query(`select * from public.export_page_views('etched')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
  });

  it('stops recording past 120 views an hour from one address, without an error', async () => {
    for (let i = 0; i < 125; i++) await view('spam@example.com', '4444444444444444');
    const n = await db.query<{ n: number }>(`select count(*)::int as n from public.share_views where email = 'spam@example.com'`);
    expect(n.rows[0]!.n).toBe(120);
  });
});

describe('offer reviewers (Dec 17, 2026)', () => {
  const mine = (uid: string | null) => as(uid, () => db.query<{ s: string }>(`select s from public.my_review_offers() as s`)).then((r) => r.rows.map((x) => x.s));

  it('a listed address previews only its own offers, matched on the member address', async () => {
    await db.exec(`insert into public.offer_reviewers (email, offer_slug, note) values ('alex@example.com', 'adventris', 'Co-sponsor'), ('alex@example.com', 'lights', null), ('other@example.com', 'etched', null)`);
    expect(await mine(ALEX)).toEqual(['adventris', 'lights']);
    expect(await mine(SAM)).toEqual([]);
  });

  it('reviewers do not become staff, and a suspended member previews nothing', async () => {
    expect((await db.query<{ role: string }>(`select role from public.members where id = $1`, [ALEX])).rows[0]!.role).toBe('member');
    await db.exec(`update public.members set status = 'suspended' where id = '${ALEX}'`);
    expect(await mine(ALEX)).toEqual([]);
    await db.exec(`update public.members set status = 'active' where id = '${ALEX}'`);
  });

  it('only staff read the list; nobody writes it through the API; anonymous callers get nothing', async () => {
    expect((await as(ALEX, () => db.query(`select 1 from public.offer_reviewers`))).rows).toHaveLength(0);
    expect((await as(STAFF, () => db.query(`select 1 from public.offer_reviewers`))).rows).toHaveLength(3);
    expect(await as(ALEX, () => db.query(`insert into public.offer_reviewers (email, offer_slug) values ('alex@example.com', 'etched')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(STAFF, () => db.query(`delete from public.offer_reviewers`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(null, () => db.query(`select public.my_review_offers()`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await db.query(`insert into public.offer_reviewers (email, offer_slug) values ('Mixed@Example.com', 'adventris')`).catch((e: Error) => e.message)).toMatch(/check constraint/);
  });
});

describe('notify me and staff totals (Dec 21, 2026)', () => {
  const notify = (uid: string | null, offer: string, on: boolean) =>
    as(uid, () => db.query(`select public.set_offer_notify($1, $2)`, [offer, on])).then(() => 'ok', (e: Error) => e.message);

  it('a member turns it on once and off again; members see their own rows, staff see who asked', async () => {
    expect(await notify(ALEX, 'lights', true)).toBe('ok');
    expect(await notify(ALEX, 'lights', true)).toBe('ok');
    expect((await as(ALEX, () => db.query(`select 1 from public.offer_notify`))).rows).toHaveLength(1);
    expect((await as(STAFF, () => db.query<{ email: string }>(`select * from public.export_notify('lights')`))).rows.map((r) => r.email)).toEqual(['alex@example.com']);
    expect(await notify(ALEX, 'lights', false)).toBe('ok');
    expect((await as(STAFF, () => db.query(`select * from public.export_notify('lights')`))).rows).toHaveLength(0);
  });

  it('refuses anonymous callers, direct writes and members reading the list', async () => {
    expect(await notify(null, 'lights', true)).toMatch(/permission denied/);
    expect(await as(ALEX, () => db.query(`insert into public.offer_notify (member_id, offer_slug) values ('${ALEX}', 'lights')`).catch((e: Error) => e.message))).toMatch(/permission denied/);
    expect(await as(ALEX, () => db.query(`select * from public.export_notify('lights')`).catch((e: Error) => e.message))).toMatch(/forbidden/);
  });

  it('totals match what is stored, leave staff views out, and are staff only', async () => {
    // A fresh offer: 2 member views, 1 staff view, 2 share views by 1 address, 2 gate entries by 1 address, 1 guest response, 1 notify.
    await db.exec(`
      insert into public.audit_log (member_id, action, offer_slug) values
        ('${ALEX}', 'page_view', 'totals'), ('${ALEX}', 'page_view', 'totals'), ('${STAFF}', 'page_view', 'totals');
      insert into public.share_views (offer_slug, email) values ('totals', 'guest@example.com'), ('totals', 'guest@example.com');
      insert into public.share_access (offer_slug, email) values ('totals', 'guest@example.com'), ('totals', 'guest@example.com');
      insert into public.guest_interest (offer_slug, name, email, amount_band, legal_version) values ('totals', 'Guest', 'guest@example.com', '$1M', 'v1');
      insert into public.offer_notify (member_id, offer_slug) values ('${ALEX}', 'totals');
    `);
    const logged = () => db.query<{ n: number }>(`select count(*)::int as n from public.audit_log`).then((r) => r.rows[0]!.n);
    const before = await logged();
    const rows = (await as(STAFF, () => db.query<Record<string, unknown>>(`select * from public.activity_summary() where slug = 'totals'`))).rows;
    expect(rows.map((r) => [r.people, r.views, r.share_emails, r.interest_count, r.notify_count].map(Number))).toEqual([[2, 4, 1, 1, 1]]);
    expect(await logged()).toBe(before);
    expect(await as(ALEX, () => db.query(`select * from public.activity_summary()`).catch((e: Error) => e.message))).toMatch(/forbidden/);
    expect(await as(null, () => db.query(`select * from public.activity_summary()`).catch((e: Error) => e.message))).toMatch(/permission denied/);
  });
});
