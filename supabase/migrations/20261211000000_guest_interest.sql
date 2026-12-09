-- Dec 8, 2026: interest from the unbranded share page (/s/{token}), where visitors are not signed in.
--  * public.guest_interest: one row per submission (a guest cannot update a response; a resend is a new row).
--  * submit_guest_interest(): the only way in, callable without signing in. Rate limits: 5 per network
--    address and 3 per email address an hour, and 300 per offer a day in total.
--  * export_interest() now returns member and guest rows together, with a source column.

create table public.guest_interest (
  id uuid primary key default gen_random_uuid(),
  offer_slug text not null check (offer_slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 160),
  firm text not null default '' check (char_length(firm) <= 120),
  amount_band text not null check (char_length(amount_band) between 1 and 40),
  questions text not null default '' check (char_length(questions) <= 600),
  legal_version text not null check (char_length(legal_version) <= 40),
  user_agent text not null default '' check (char_length(user_agent) <= 400),
  client_hash text check (client_hash is null or client_hash ~ '^[0-9a-f]{8,64}$'),
  submitted_at timestamptz not null default now()
);
comment on table public.guest_interest is 'Non-binding interest from the share page, where visitors are not signed in. Staff read it; nobody writes it directly.';
create index guest_interest_offer_idx on public.guest_interest (offer_slug, submitted_at);
create index guest_interest_client_idx on public.guest_interest (client_hash, submitted_at);
create index guest_interest_email_idx on public.guest_interest (lower(email), submitted_at);

alter table public.guest_interest enable row level security;
create policy guest_interest_read on public.guest_interest for select to authenticated using (public.is_staff());
revoke all on public.guest_interest from public, anon, authenticated;
grant select on public.guest_interest to authenticated;

create function public.submit_guest_interest(
  p_offer text, p_name text, p_email text, p_firm text, p_amount text, p_questions text,
  p_legal_version text, p_user_agent text, p_client text
)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  saved timestamptz;
begin
  if p_client is not null and (select count(*) from public.guest_interest
      where client_hash = p_client and submitted_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if (select count(*) from public.guest_interest
      where lower(email) = lower(trim(p_email)) and submitted_at > now() - interval '1 hour') >= 3 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if (select count(*) from public.guest_interest
      where offer_slug = p_offer and submitted_at > now() - interval '1 day') >= 300 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.guest_interest (offer_slug, name, email, firm, amount_band, questions, legal_version, user_agent, client_hash)
  values (p_offer, trim(p_name), trim(p_email), coalesce(trim(p_firm), ''), p_amount, coalesce(trim(p_questions), ''),
          p_legal_version, left(coalesce(p_user_agent, ''), 400), p_client)
  returning submitted_at into saved;
  return saved;
end;
$$;

revoke execute on function public.submit_guest_interest(text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_guest_interest(text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- The staff export now covers both kinds of interest. The return type changes, so drop and recreate.
drop function public.export_interest(text);
create function public.export_interest(p_offer text)
returns table (
  submitted_at timestamptz, updated_at timestamptz, member_id uuid, name text, email text, firm text,
  amount_band text, questions text, legal_version text, source text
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
    select * from (
      select i.submitted_at, i.updated_at, i.member_id, i.name, i.email, m.firm, i.amount_band, i.questions, i.legal_version, 'member'::text
        from public.interest i join public.members m on m.id = i.member_id
       where i.offer_slug = p_offer
      union all
      select g.submitted_at, g.submitted_at, null::uuid, g.name, g.email, g.firm, g.amount_band, g.questions, g.legal_version, 'share page'::text
        from public.guest_interest g
       where g.offer_slug = p_offer
    ) rows
    order by 1;
  get diagnostics n = row_count;
  insert into public.audit_log (member_id, action, offer_slug, detail)
  values (auth.uid(), 'admin_export', p_offer, jsonb_build_object('rows', n));
end;
$$;
revoke execute on function public.export_interest(text) from public, anon;
grant execute on function public.export_interest(text) to authenticated;
