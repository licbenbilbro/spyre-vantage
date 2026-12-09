-- Pre-approved staff (Ben, Dec 8, 2026): Spyre can name colleagues before they first sign in.
-- An address on this list becomes staff the first time it signs in; a member already on the site
-- becomes staff as soon as their address is added. Removing an address does not demote anyone
-- (change members.role for that).
--
-- Only staff can read the list, and nobody writes it through the API: add addresses in the
-- Supabase SQL editor, e.g.
--   insert into public.staff_allowlist (email, note) values ('name@thespyre.com', 'Reviewer');

create table public.staff_allowlist (
  email text primary key check (email = lower(btrim(email)) and char_length(email) between 3 and 160),
  note text check (char_length(note) <= 200),
  added_at timestamptz not null default now()
);
comment on table public.staff_allowlist is 'Addresses that become staff when they sign in (or at once, if already members).';

alter table public.staff_allowlist enable row level security;
create policy staff_allowlist_read on public.staff_allowlist for select to authenticated
  using ((select public.is_staff()));
revoke all on public.staff_allowlist from anon, authenticated;
grant select on public.staff_allowlist to authenticated;

alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in (
  'page_view', 'interest_submitted', 'interest_updated', 'admin_export', 'self_sign_up', 'terms_accepted', 'visitor_export',
  'made_staff'));

-- A member already on the site becomes staff as soon as their address is listed.
create function public.promote_listed_member() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  with changed as (
    update public.members set role = 'staff'
     where lower(email) = new.email and role <> 'staff'
    returning id
  )
  insert into public.audit_log (member_id, action, detail)
  select id, 'made_staff', jsonb_build_object('via', 'staff_allowlist') from changed;
  return new;
end;
$$;
create trigger staff_allowlist_promote after insert on public.staff_allowlist
  for each row execute function public.promote_listed_member();

-- register_self as before, except a listed address joins as staff.
create or replace function public.register_self() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  addr text;
  st text;
  listed boolean;
begin
  select lower(u.email) into addr from auth.users u where u.id = uid and u.email_confirmed_at is not null;
  if addr is null then
    raise exception 'not_confirmed' using errcode = '42501';
  end if;
  listed := exists (select 1 from public.staff_allowlist where email = addr);
  insert into public.members (id, email, source, invited_at, role)
  values (uid, addr, 'self_sign_up', null, case when listed then 'staff' else 'member' end)
  on conflict do nothing;
  if found then
    insert into public.audit_log (member_id, action, detail)
    values (uid, 'self_sign_up', jsonb_build_object('role', case when listed then 'staff' else 'member' end));
  end if;
  select status into st from public.members where id = uid;
  return st;
end;
$$;

revoke execute on function public.promote_listed_member() from public, anon, authenticated;
revoke execute on function public.register_self() from public, anon;
grant execute on function public.register_self() to authenticated;
