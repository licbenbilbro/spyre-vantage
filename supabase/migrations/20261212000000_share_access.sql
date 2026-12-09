-- Dec 9, 2026: an email gate on the share page (/s/{token} and share domains), for offers whose share
-- block turns it on. The visitor types an email address and sees the page at once: no confirmation
-- email or code. Staff download every address entered.
--  * public.share_access: one row each time an address is entered (a returning browser keeps its
--    access cookie and is not asked again).
--  * register_share_access(): the only way in, callable without signing in. Rate limits: 20 per
--    network address an hour and 2,000 per offer a day.
--  * export_share_access(): staff only, one row per address with first and last entry. Logged (CS-9).

create table public.share_access (
  id uuid primary key default gen_random_uuid(),
  offer_slug text not null check (offer_slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  email text not null check (char_length(email) between 3 and 160 and email = lower(email)),
  user_agent text not null default '' check (char_length(user_agent) <= 400),
  client_hash text check (client_hash is null or client_hash ~ '^[0-9a-f]{8,64}$'),
  entered_at timestamptz not null default now()
);
comment on table public.share_access is 'Email addresses entered to open a share page. Staff read it; nobody writes it directly.';
create index share_access_offer_idx on public.share_access (offer_slug, entered_at);
create index share_access_client_idx on public.share_access (client_hash, entered_at);

alter table public.share_access enable row level security;
create policy share_access_read on public.share_access for select to authenticated using (public.is_staff());
revoke all on public.share_access from public, anon, authenticated;
grant select on public.share_access to authenticated;

create function public.register_share_access(p_offer text, p_email text, p_user_agent text, p_client text)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  saved timestamptz;
begin
  if p_client is not null and (select count(*) from public.share_access
      where client_hash = p_client and entered_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if (select count(*) from public.share_access
      where offer_slug = p_offer and entered_at > now() - interval '1 day') >= 2000 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.share_access (offer_slug, email, user_agent, client_hash)
  values (p_offer, lower(trim(p_email)), left(coalesce(p_user_agent, ''), 400), p_client)
  returning entered_at into saved;
  return saved;
end;
$$;
revoke execute on function public.register_share_access(text, text, text, text) from public;
grant execute on function public.register_share_access(text, text, text, text) to anon, authenticated;

create function public.export_share_access(p_offer text)
returns table (email text, first_entered timestamptz, last_entered timestamptz, times_entered bigint)
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select a.email, min(a.entered_at), max(a.entered_at), count(*)
      from public.share_access a
     where a.offer_slug = p_offer
     group by a.email
     order by 2;
  get diagnostics n = row_count;
  insert into public.audit_log (member_id, action, offer_slug, detail)
  values (auth.uid(), 'admin_export', p_offer, jsonb_build_object('rows', n, 'list', 'share_access'));
end;
$$;
revoke execute on function public.export_share_access(text) from public, anon;
grant execute on function public.export_share_access(text) to authenticated;
