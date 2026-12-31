-- Dec 31, 2026: how people arrived at an offer page, for staff.
--  * export_page_views() gains three columns, read from the offer_view_start events the members site
--    already records (events.props ->> 'referrer'):
--      from_main    page loads that came from the main page (/offerings)
--      from_direct  every other recorded page load: a link to the offer itself, including one that
--                   went through sign-in or the Terms step first
--      first_from   'main' or 'direct' for the person's first recorded page load; null if none
--    The counts can add up to less than views: the event is sent by the browser, views are logged by
--    the server. Share-page rows have no events, so theirs are 0, 0 and null.
-- The existing columns, their order, the staff check and the export log are unchanged, so the site's
-- previous code keeps working with this version. A return type can't be altered, hence drop and create.

drop function public.export_page_views(text);

create function public.export_page_views(p_offer text)
returns table (
  email text, source text, role text, views bigint, first_view timestamptz, last_view timestamptz,
  from_main bigint, from_direct bigint, first_from text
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
    with arrivals as (
      select e.member_id as mid,
             count(*) filter (where e.props ->> 'referrer' = 'home_card') as main,
             count(*) filter (where e.props ->> 'referrer' <> 'home_card') as direct,
             (array_agg(case when e.props ->> 'referrer' = 'home_card' then 'main' else 'direct' end
                        order by e.occurred_at, e.id))[1] as first_route
        from public.events e
       where e.name = 'offer_view_start' and e.offer_slug = p_offer and e.props ->> 'referrer' is not null
       group by e.member_id
    )
    select * from (
      select lower(m.email), 'members site'::text, m.role, count(*), min(a.at), max(a.at),
             coalesce(max(r.main), 0), coalesce(max(r.direct), 0), max(r.first_route)
        from public.audit_log a
        join public.members m on m.id = a.member_id
        left join arrivals r on r.mid = m.id
       where a.action = 'page_view' and a.offer_slug = p_offer
       group by m.id, lower(m.email), m.role
      union all
      select v.email, 'share page'::text, ''::text, count(*), min(v.viewed_at), max(v.viewed_at),
             0::bigint, 0::bigint, null::text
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
