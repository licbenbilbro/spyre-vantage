-- Open sign-in (decided by Ben, Dec 8, 2026): for this stage anyone who enters an email address
-- and confirms it from the emailed link may enter the site. Every address entered is saved, even
-- ones that are not valid or never confirmed, so Spyre can see who is arriving. A first-time
-- visitor must accept the Terms and Privacy notice before seeing any page.
--
--  * Self sign-ups become members (role 'member', source 'self_sign_up') once their email is
--    confirmed. Only staff can make someone staff, with scripts/invite.ts as before.
--  * sign_in_requests records each address typed on the sign-in form. The site calls
--    begin_sign_in_request before sending a link (it also applies the rate limits) and
--    finish_sign_in_request after.
--  * Staff see the visitor list with list_visitors(); the CSV download is logged.

-- ─── Members: self sign-ups and terms acceptance ─────────────────────────────────────────────

-- Self sign-ups have no name until they give one (the interest form asks for it).
alter table public.members
  drop constraint members_full_name_check,
  drop constraint members_first_name_check;
alter table public.members
  add constraint members_full_name_check check (char_length(full_name) <= 120),
  add constraint members_first_name_check check (char_length(first_name) <= 60),
  alter column full_name set default '',
  alter column first_name set default '',
  alter column invited_at drop not null,
  add column source text not null default 'invited' check (source in ('invited', 'self_sign_up')),
  add column terms_version text check (char_length(terms_version) <= 60),
  add column terms_accepted_at timestamptz;
comment on column public.members.terms_version is 'The legal text version (site.yaml legalVersion) the member last accepted.';

alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in (
  'page_view', 'interest_submitted', 'interest_updated', 'admin_export', 'self_sign_up', 'terms_accepted', 'visitor_export'));

-- ─── Sign-in requests ────────────────────────────────────────────────────────────────────────

create table public.sign_in_requests (
  id bigint generated always as identity primary key,
  -- What was typed, trimmed and cut to 160 characters, valid or not.
  email_entered text not null check (char_length(email_entered) between 1 and 160),
  -- The lower-cased address when it is a valid email address; null otherwise.
  email text check (char_length(email) <= 160),
  outcome text not null check (outcome in ('pending', 'sent', 'invalid_format', 'rejected', 'rate_limited', 'send_failed')),
  -- A one-way hash of the requester's network address, for the rate limit. Never the address itself.
  client_hash text check (char_length(client_hash) <= 64),
  requested_at timestamptz not null default now()
);
comment on table public.sign_in_requests is 'Every address entered on the sign-in form, with what happened to it.';
create index sign_in_requests_email_idx on public.sign_in_requests (email, requested_at);
create index sign_in_requests_client_idx on public.sign_in_requests (client_hash, requested_at);

alter table public.sign_in_requests enable row level security;
create policy sign_in_requests_read on public.sign_in_requests for select to authenticated
  using ((select public.is_staff()));
revoke all on public.sign_in_requests from anon, authenticated;
grant select on public.sign_in_requests to authenticated;

-- Records an address typed on the sign-in form and decides whether a link may be sent.
-- Limits: 5 links an hour to one address, 20 an hour from one network address. Past 100
-- entries an hour from one network address nothing more is recorded (it stops log flooding).
-- Returns { id, allowed }: allowed is false for an invalid address or a rate limit.
create function public.begin_sign_in_request(p_entered text, p_email text, p_client text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  entered text := left(btrim(coalesce(p_entered, '')), 160);
  addr text := lower(left(btrim(p_email), 160));
  client text := left(p_client, 64);
  by_client integer := 0;
  by_email integer := 0;
  result text;
  new_id bigint;
begin
  if entered = '' then
    return jsonb_build_object('id', null, 'allowed', false);
  end if;
  if client is not null then
    select count(*) into by_client from public.sign_in_requests
     where client_hash = client and requested_at > now() - interval '1 hour';
    if by_client >= 100 then
      return jsonb_build_object('id', null, 'allowed', false, 'reason', 'rate_limited');
    end if;
  end if;
  if addr is not null and addr <> '' then
    select count(*) into by_email from public.sign_in_requests
     where email = addr and outcome in ('pending', 'sent') and requested_at > now() - interval '1 hour';
  end if;

  result := case
    when addr is null or addr = '' then 'invalid_format'
    when by_email >= 5 or by_client >= 20 then 'rate_limited'
    else 'pending'
  end;

  insert into public.sign_in_requests (email_entered, email, outcome, client_hash)
  values (entered, nullif(addr, ''), result, client)
  returning id into new_id;

  return jsonb_build_object('id', new_id, 'allowed', result = 'pending', 'reason', result);
end;
$$;

-- Records whether the link went out. Only changes a request that is still pending.
create function public.finish_sign_in_request(p_id bigint, p_outcome text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_outcome not in ('sent', 'rejected', 'rate_limited', 'send_failed') then
    raise exception 'bad_outcome' using errcode = '22023';
  end if;
  update public.sign_in_requests set outcome = p_outcome where id = p_id and outcome = 'pending';
end;
$$;

-- ─── Joining and terms ───────────────────────────────────────────────────────────────────────

-- Called by the site for a signed-in user with a confirmed email and no member row yet: makes
-- them a member. Never changes an existing row, so a suspended member stays suspended.
create function public.register_self() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  addr text;
  st text;
begin
  select lower(u.email) into addr from auth.users u where u.id = uid and u.email_confirmed_at is not null;
  if addr is null then
    raise exception 'not_confirmed' using errcode = '42501';
  end if;
  insert into public.members (id, email, source, invited_at)
  values (uid, addr, 'self_sign_up', null)
  on conflict do nothing;
  if found then
    insert into public.audit_log (member_id, action) values (uid, 'self_sign_up');
  end if;
  select status into st from public.members where id = uid;
  return st;
end;
$$;

-- The member accepts the Terms and Privacy notice at the given legal text version.
create function public.accept_terms(p_version text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_active_member() then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if p_version is null or char_length(p_version) not between 1 and 60 then
    raise exception 'bad_version' using errcode = '22023';
  end if;
  update public.members set terms_version = p_version, terms_accepted_at = now() where id = auth.uid();
  insert into public.audit_log (member_id, action, detail)
  values (auth.uid(), 'terms_accepted', jsonb_build_object('version', p_version));
end;
$$;

-- ─── Visitor list (staff) ────────────────────────────────────────────────────────────────────

-- One row per address: every member, every valid address entered on the sign-in form, and every
-- distinct invalid entry. p_export logs the call as a download (CS-9).
create function public.list_visitors(p_export boolean default false)
returns table (
  email text, status text, role text, source text, first_seen timestamptz, last_request timestamptz,
  link_requests integer, confirmed_at timestamptz, terms_version text, terms_accepted_at timestamptz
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
    with req as (
      select r.email as addr, min(r.requested_at) as first_at, max(r.requested_at) as last_at,
             count(*)::integer as n_all, bool_or(r.outcome in ('pending', 'sent')) as any_sent
        from public.sign_in_requests r where r.email is not null group by r.email
    ),
    bad as (
      select r.email_entered as addr, min(r.requested_at) as first_at, max(r.requested_at) as last_at, count(*)::integer as n_all
        from public.sign_in_requests r where r.email is null group by r.email_entered
    )
    select coalesce(m.email, req.addr),
           case
             when m.id is not null and m.status <> 'active' then 'Suspended or ended'
             when m.id is not null and m.terms_accepted_at is not null then 'Accepted terms'
             when m.id is not null then 'Confirmed, terms not accepted'
             when req.any_sent then 'Link sent, not confirmed'
             else 'Link not sent'
           end,
           m.role, m.source,
           least(m.created_at, req.first_at), req.last_at, coalesce(req.n_all, 0),
           m.created_at, m.terms_version, m.terms_accepted_at
      from public.members m full join req on req.addr = m.email
    union all
    select bad.addr, 'Not a valid email address', null, null, bad.first_at, bad.last_at, bad.n_all, null, null, null
      from bad
    order by 6 desc nulls last, 5 desc;
  get diagnostics n = row_count;
  if p_export then
    insert into public.audit_log (member_id, action, detail)
    values (auth.uid(), 'visitor_export', jsonb_build_object('rows', n));
  end if;
end;
$$;

revoke execute on function public.begin_sign_in_request(text, text, text), public.finish_sign_in_request(bigint, text),
  public.register_self(), public.accept_terms(text), public.list_visitors(boolean) from public;
-- The sign-in form is used before anyone is signed in, so the anonymous role may record requests.
grant execute on function public.begin_sign_in_request(text, text, text), public.finish_sign_in_request(bigint, text) to anon, authenticated;
grant execute on function public.register_self(), public.accept_terms(text), public.list_visitors(boolean) to authenticated;
