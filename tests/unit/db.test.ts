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

const SUPABASE_STANDIN = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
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
