-- Dec 21, 2026: the counts on the Staff reports page (/admin).
--  * activity_summary(): staff only, one row per offer that has any activity, totals only. The counts
--    match each offer's activity page: people and views leave staff out; emails are distinct addresses;
--    interest is members plus the share page; notify is Notify me requests.
-- It returns no names or addresses, so unlike the export_* functions it is not logged as an export.

create function public.activity_summary()
returns table (slug text, people bigint, views bigint, share_emails bigint, interest_count bigint, notify_count bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    with looked as (
      select a.offer_slug as s, lower(m.email) as e
        from public.audit_log a join public.members m on m.id = a.member_id
       where a.action = 'page_view' and a.offer_slug is not null and m.role <> 'staff'
      union all
      select v.offer_slug, v.email from public.share_views v
    ),
    totals as (
      select l.s, count(distinct l.e) as p, count(*) as v, 0::bigint as se, 0::bigint as i, 0::bigint as n from looked l group by l.s
      union all
      select x.offer_slug, 0, 0, count(distinct x.email), 0, 0 from public.share_access x group by x.offer_slug
      union all
      select x.offer_slug, 0, 0, 0, count(*), 0 from public.interest x group by x.offer_slug
      union all
      select x.offer_slug, 0, 0, 0, count(*), 0 from public.guest_interest x group by x.offer_slug
      union all
      select x.offer_slug, 0, 0, 0, 0, count(*) from public.offer_notify x group by x.offer_slug
    )
    select t.s, sum(t.p)::bigint, sum(t.v)::bigint, sum(t.se)::bigint, sum(t.i)::bigint, sum(t.n)::bigint
      from totals t group by t.s order by t.s;
end;
$$;
revoke execute on function public.activity_summary() from public, anon;
grant execute on function public.activity_summary() to authenticated;
