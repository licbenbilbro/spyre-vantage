-- Spyre Vantage Club: customer records (PRD ET-2, IF-9, IF-11, CS-7, CS-9, CS-11).
--
-- Security model
--  * The site talks to Postgres only as the signed-in member (anon key + the member's session),
--    so row-level security applies to every request. The site never holds the service-role key.
--  * Members can read their own profile and interest. Staff can read everything.
--  * Nobody writes tables directly through the API: writes go through the SECURITY DEFINER
--    functions below, which check the caller and keep history, summaries and the audit log in step.
--  * Members are created by staff with scripts/invite.ts (service role, run from a staff computer).
--
-- Retention periods are not set yet (docs/data-policy.md section 5, for counsel). Interest rows
-- block deleting the member they belong to, so records are not lost by accident.

-- ─── Tables ──────────────────────────────────────────────────────────────────────────────────

create table public.members (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (char_length(email) between 3 and 160),
  full_name text not null check (char_length(full_name) between 1 and 120),
  first_name text not null check (char_length(first_name) between 1 and 60),
  firm text check (char_length(firm) <= 160),
  role text not null default 'member' check (role in ('member', 'staff')),
  status text not null default 'active' check (status in ('active', 'suspended', 'ended')),
  invited_by uuid references public.members (id) on delete set null,
  invited_at timestamptz not null default now(),
  -- CS-2: the basis for Spyre's reasonable belief that the member is accredited. What exactly is
  -- stored here is for counsel to decide; never store documents or financial details.
  accreditation_basis text check (char_length(accreditation_basis) <= 200),
  accreditation_verified_on date,
  created_at timestamptz not null default now()
);
comment on table public.members is 'Invited members and Spyre staff. One row per auth user.';

create table public.interest (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  offer_slug text not null check (offer_slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 160),
  amount_band text not null check (char_length(amount_band) between 1 and 40),
  questions text not null default '' check (char_length(questions) <= 600),
  legal_version text not null check (char_length(legal_version) <= 60),
  user_agent text check (char_length(user_agent) <= 400),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, offer_slug)
);
comment on table public.interest is 'IF-9: one non-binding expression of interest per member and offer.';

create table public.interest_history (
  id bigint generated always as identity primary key,
  interest_id uuid not null references public.interest (id) on delete cascade,
  member_id uuid not null,
  offer_slug text not null,
  name text not null,
  email text not null,
  amount_band text not null,
  questions text not null,
  legal_version text not null,
  user_agent text,
  submitted_at timestamptz not null,
  updated_at timestamptz not null,
  replaced_at timestamptz not null default now()
);
comment on table public.interest_history is 'IF-9: the previous version of an interest row, saved each time the member updates it.';
create index interest_history_interest_idx on public.interest_history (interest_id);

create table public.events (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  offer_slug text not null check (offer_slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  session_id text not null check (char_length(session_id) <= 64),
  name text not null check (name in (
    'offer_view_start', 'offer_view_end', 'section_view', 'read_more_open', 'calculator_use',
    'chart_interaction', 'source_open', 'cta_click', 'interest_submitted', 'interest_updated', 'document_open')),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  is_staff boolean not null default false,
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 4096)
);
comment on table public.events is 'ET-1: raw engagement events. Staff events are flagged and left out of summaries (ET-3).';
create index events_member_offer_idx on public.events (member_id, offer_slug, name);

create table public.member_offer_summary (
  member_id uuid not null references public.members (id) on delete cascade,
  offer_slug text not null,
  visits integer not null default 0,
  active_seconds integer not null default 0,
  sections_viewed text[] not null default '{}',
  read_more_opens integer not null default 0,
  calculator_sessions integer not null default 0,
  max_amount_tried numeric,
  interest_band text,
  last_visit_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (member_id, offer_slug)
);
comment on table public.member_offer_summary is 'ET-2: what the future Spyre dashboard reads. Rebuilt from events on each batch.';

create table public.audit_log (
  id bigint generated always as identity primary key,
  -- No foreign key: the audit trail outlives the member row.
  member_id uuid,
  action text not null check (action in ('page_view', 'interest_submitted', 'interest_updated', 'admin_export')),
  offer_slug text,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
comment on table public.audit_log is 'CS-11: page views, interest submissions and updates, admin exports.';
create index audit_log_member_action_idx on public.audit_log (member_id, action, at);

-- ─── Helpers ─────────────────────────────────────────────────────────────────────────────────

create function public.is_active_member() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'active');
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'active' and role = 'staff');
$$;

-- ─── Row-level security ──────────────────────────────────────────────────────────────────────

alter table public.members enable row level security;
alter table public.interest enable row level security;
alter table public.interest_history enable row level security;
alter table public.events enable row level security;
alter table public.member_offer_summary enable row level security;
alter table public.audit_log enable row level security;

-- Read access only; there are no insert, update or delete policies, so direct writes are refused.
create policy members_read on public.members for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
create policy interest_read on public.interest for select to authenticated
  using (member_id = (select auth.uid()) or (select public.is_staff()));
create policy interest_history_read on public.interest_history for select to authenticated
  using ((select public.is_staff()));
create policy events_read on public.events for select to authenticated
  using ((select public.is_staff()));
create policy summary_read on public.member_offer_summary for select to authenticated
  using ((select public.is_staff()));
create policy audit_read on public.audit_log for select to authenticated
  using ((select public.is_staff()));

revoke all on public.members, public.interest, public.interest_history, public.events,
  public.member_offer_summary, public.audit_log from anon, authenticated;
grant select on public.members, public.interest, public.interest_history, public.events,
  public.member_offer_summary, public.audit_log to authenticated;

-- ─── Functions the site calls ────────────────────────────────────────────────────────────────

-- IF-9, IF-11, CS-7: save or update the caller's interest in one offer, keeping a history row,
-- and log it. Rate limit: 5 submissions per member per hour (PRD spam controls).
create function public.submit_interest(
  p_offer text, p_name text, p_email text, p_amount text, p_questions text, p_legal_version text, p_user_agent text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  prior public.interest;
  saved public.interest;
  recent integer;
  is_update boolean;
begin
  if not public.is_active_member() then
    raise exception 'not_member' using errcode = '42501';
  end if;

  select count(*) into recent from public.audit_log
   where member_id = uid and action in ('interest_submitted', 'interest_updated') and at > now() - interval '1 hour';
  if recent >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  select * into prior from public.interest where member_id = uid and offer_slug = p_offer for update;
  is_update := found;

  if is_update then
    insert into public.interest_history
      (interest_id, member_id, offer_slug, name, email, amount_band, questions, legal_version, user_agent, submitted_at, updated_at)
    values
      (prior.id, prior.member_id, prior.offer_slug, prior.name, prior.email, prior.amount_band, prior.questions,
       prior.legal_version, prior.user_agent, prior.submitted_at, prior.updated_at);
    update public.interest
       set name = p_name, email = p_email, amount_band = p_amount, questions = coalesce(p_questions, ''),
           legal_version = p_legal_version, user_agent = p_user_agent, updated_at = now()
     where id = prior.id
    returning * into saved;
  else
    insert into public.interest (member_id, offer_slug, name, email, amount_band, questions, legal_version, user_agent)
    values (uid, p_offer, p_name, p_email, p_amount, coalesce(p_questions, ''), p_legal_version, p_user_agent)
    returning * into saved;
  end if;

  insert into public.audit_log (member_id, action, offer_slug, detail)
  values (uid, case when is_update then 'interest_updated' else 'interest_submitted' end, p_offer,
          jsonb_build_object('amount_band', p_amount, 'legal_version', p_legal_version));

  if not public.is_staff() then
    insert into public.member_offer_summary (member_id, offer_slug, interest_band)
    values (uid, p_offer, p_amount)
    on conflict (member_id, offer_slug) do update set interest_band = excluded.interest_band, updated_at = now();
  end if;

  return jsonb_build_object('record', to_jsonb(saved), 'updated', is_update);
end;
$$;

-- ET-2: rebuild one member's summary for one offer from their events. Internal only.
create function public.refresh_member_offer_summary(p_member uuid, p_offer text) returns void
language sql security definer set search_path = ''
as $$
  with ev as (
    select * from public.events where member_id = p_member and offer_slug = p_offer and not is_staff
  ),
  visit_time as (
    -- Each page load reports its running active time; take the last (largest) per page load.
    select max(case when jsonb_typeof(props -> 'activeSeconds') = 'number' then (props ->> 'activeSeconds')::numeric end) as secs
      from ev
     where name = 'offer_view_end'
     group by coalesce(props ->> 'view', session_id)
  )
  insert into public.member_offer_summary as s
    (member_id, offer_slug, visits, active_seconds, sections_viewed, read_more_opens, calculator_sessions,
     max_amount_tried, last_visit_at, updated_at)
  select
    p_member,
    p_offer,
    (select count(*) from ev where name = 'offer_view_start'),
    coalesce((select round(sum(secs)) from visit_time), 0),
    coalesce((select array_agg(distinct props ->> 'section' order by props ->> 'section')
                from ev where name = 'section_view' and props ? 'section'), '{}'),
    (select count(*) from ev where name = 'read_more_open'),
    (select count(distinct coalesce(props ->> 'view', session_id)) from ev where name = 'calculator_use'),
    (select max(case when jsonb_typeof(props -> 'investmentUsd') = 'number' then (props ->> 'investmentUsd')::numeric end)
       from ev where name = 'calculator_use'),
    (select max(occurred_at) from ev where name = 'offer_view_start'),
    now()
  on conflict (member_id, offer_slug) do update set
    visits = excluded.visits,
    active_seconds = excluded.active_seconds,
    sections_viewed = excluded.sections_viewed,
    read_more_opens = excluded.read_more_opens,
    calculator_sessions = excluded.calculator_sessions,
    max_amount_tried = excluded.max_amount_tried,
    last_visit_at = excluded.last_visit_at,
    updated_at = now();
$$;

-- ET-1, ET-3: store a batch of events (already validated by the site) and refresh summaries.
create function public.record_events(p_events jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  staff boolean;
  slug text;
begin
  if not public.is_active_member() then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 50 then
    raise exception 'bad_batch' using errcode = '22023';
  end if;
  staff := public.is_staff();

  insert into public.events (member_id, offer_slug, session_id, name, occurred_at, is_staff, props)
  select uid, e ->> 'offer', left(e ->> 'session', 64), e ->> 'name',
         least(coalesce((e ->> 'at')::timestamptz, now()), now()), staff, coalesce(e -> 'props', '{}'::jsonb)
    from jsonb_array_elements(p_events) as e;

  if not staff then
    for slug in select distinct e ->> 'offer' from jsonb_array_elements(p_events) as e loop
      perform public.refresh_member_offer_summary(uid, slug);
    end loop;
  end if;
end;
$$;

-- CS-11: audit an offer page view (called by the site when it renders the page).
create function public.log_page_view(p_offer text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_active_member() then
    raise exception 'not_member' using errcode = '42501';
  end if;
  insert into public.audit_log (member_id, action, offer_slug) values (auth.uid(), 'page_view', p_offer);
end;
$$;

-- IF-14, CS-9: staff-only export of all interest for one offer, logged.
create function public.export_interest(p_offer text)
returns table (
  submitted_at timestamptz, updated_at timestamptz, member_id uuid, name text, email text, firm text,
  amount_band text, questions text, legal_version text
)
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select i.submitted_at, i.updated_at, i.member_id, i.name, i.email, m.firm, i.amount_band, i.questions, i.legal_version
      from public.interest i join public.members m on m.id = i.member_id
     where i.offer_slug = p_offer
     order by i.submitted_at;
  get diagnostics n = row_count;
  insert into public.audit_log (member_id, action, offer_slug, detail)
  values (auth.uid(), 'admin_export', p_offer, jsonb_build_object('rows', n));
end;
$$;

-- Only signed-in users may call the site's functions; the summary rebuild is internal.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_active_member(), public.is_staff(), public.submit_interest(text, text, text, text, text, text, text),
  public.record_events(jsonb), public.log_page_view(text), public.export_interest(text) to authenticated;
revoke execute on function public.refresh_member_offer_summary(uuid, text) from authenticated;
