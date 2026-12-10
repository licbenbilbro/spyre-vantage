-- Dec 10, 2026: who has looked at an offer page, for staff.
--  * public.share_views: one row each time a share page with an email gate is opened by a browser
--    that has been let in (the gate's address is the "who"). Return visits count; the gate entry
--    itself is in share_access.
--  * log_share_view(): the only way in, callable without signing in. Past 120 views per network
--    address an hour, further views are quietly not recorded (the page still opens).
--  * export_page_views(): staff only, one row per person and source, joining these share-page views
--    with the members' page views already in audit_log. Logged (CS-9).

create table public.share_views (
  id bigint generated always as identity primary key,
  offer_slug text not null check (offer_slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  email text not null check (char_length(email) between 3 and 160 and email = lower(email)),
  client_hash text check (client_hash is null or client_hash ~ '^[0-9a-f]{8,64}$'),
  viewed_at timestamptz not null default now()
);
comment on table public.share_views is 'Each opening of a gated share page, by the address entered at the gate. Staff read it; nobody writes it directly.';
create index share_views_offer_idx on public.share_views (offer_slug, viewed_at);
create index share_views_client_idx on public.share_views (client_hash, viewed_at);

alter table public.share_views enable row level security;
create policy share_views_read on public.share_views for select to authenticated using (public.is_staff());
revoke all on public.share_views from public, anon, authenticated;
grant select on public.share_views to authenticated;

create function public.log_share_view(p_offer text, p_email text, p_client text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_client is not null and (select count(*) from public.share_views
      where client_hash = p_client and viewed_at > now() - interval '1 hour') >= 120 then
    return;
  end if;
  insert into public.share_views (offer_slug, email, client_hash) values (p_offer, lower(trim(p_email)), p_client);
end;
$$;
revoke execute on function public.log_share_view(text, text, text) from public;
grant execute on function public.log_share_view(text, text, text) to anon, authenticated;

create function public.export_page_views(p_offer text)
returns table (email text, source text, role text, views bigint, first_view timestamptz, last_view timestamptz)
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
      select lower(m.email), 'members site'::text, m.role, count(*), min(a.at), max(a.at)
        from public.audit_log a join public.members m on m.id = a.member_id
       where a.action = 'page_view' and a.offer_slug = p_offer
       group by lower(m.email), m.role
      union all
      select v.email, 'share page'::text, ''::text, count(*), min(v.viewed_at), max(v.viewed_at)
        from public.share_views v
       where v.offer_slug = p_offer
       group by v.email
    ) rows
    order by 6 desc;
  get diagnostics n = row_count;
  insert into public.audit_log (member_id, action, offer_slug, detail)
  values (auth.uid(), 'admin_export', p_offer, jsonb_build_object('rows', n, 'list', 'page_views'));
end;
$$;
revoke execute on function public.export_page_views(text) from public, anon;
grant execute on function public.export_page_views(text) to authenticated;
