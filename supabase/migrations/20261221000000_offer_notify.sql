-- Dec 21, 2026: "Notify me" on Coming soon offers.
--  * public.offer_notify: one row per member and offer they asked to hear about. A member reads
--    their own rows; staff read all. Nobody writes the table directly.
--  * set_offer_notify(): the only way in, as the signed-in member. Turning it on twice keeps one
--    row; turning it off deletes the row. Past 30 changes a member an hour, raises rate_limited.
--    Each change is in the audit log (notify_on / notify_off).
--  * export_notify(): staff only, who asked about one offer, newest first. Logged (CS-9).
-- The site checks that the offer is visible to the member and Coming soon before calling in.

create table public.offer_notify (
  member_id uuid not null references public.members (id) on delete cascade,
  offer_slug text not null check (offer_slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  created_at timestamptz not null default now(),
  primary key (member_id, offer_slug)
);
comment on table public.offer_notify is 'Members who asked to be told when a Coming soon offer opens. Written only by set_offer_notify().';
create index offer_notify_offer_idx on public.offer_notify (offer_slug, created_at);

alter table public.offer_notify enable row level security;
create policy offer_notify_read on public.offer_notify for select to authenticated
  using (member_id = auth.uid() or public.is_staff());
revoke all on public.offer_notify from public, anon, authenticated;
grant select on public.offer_notify to authenticated;

alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in (
  'page_view', 'interest_submitted', 'interest_updated', 'admin_export', 'self_sign_up', 'terms_accepted', 'visitor_export',
  'made_staff', 'notify_on', 'notify_off'));

create function public.set_offer_notify(p_offer text, p_on boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.members where id = uid and status = 'active') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if (select count(*) from public.audit_log
      where member_id = uid and action in ('notify_on', 'notify_off') and at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if p_on then
    insert into public.offer_notify (member_id, offer_slug) values (uid, p_offer) on conflict do nothing;
  else
    delete from public.offer_notify where member_id = uid and offer_slug = p_offer;
  end if;
  insert into public.audit_log (member_id, action, offer_slug)
  values (uid, case when p_on then 'notify_on' else 'notify_off' end, p_offer);
  return p_on;
end;
$$;
revoke execute on function public.set_offer_notify(text, boolean) from public, anon;
grant execute on function public.set_offer_notify(text, boolean) to authenticated;

create function public.export_notify(p_offer text)
returns table (name text, email text, role text, requested_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select m.full_name, lower(m.email), m.role, o.created_at
      from public.offer_notify o join public.members m on m.id = o.member_id
     where o.offer_slug = p_offer
     order by o.created_at desc;
  get diagnostics n = row_count;
  insert into public.audit_log (member_id, action, offer_slug, detail)
  values (auth.uid(), 'admin_export', p_offer, jsonb_build_object('rows', n, 'list', 'notify'));
end;
$$;
revoke execute on function public.export_notify(text) from public, anon;
grant execute on function public.export_notify(text) to authenticated;
