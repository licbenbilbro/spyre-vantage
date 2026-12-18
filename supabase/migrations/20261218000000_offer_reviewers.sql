-- Dec 17, 2026: reviewers (Ben). People outside Spyre (co-sponsors, advisers) can preview one
-- offer before it is released to members, without becoming staff: they see that offer's page
-- and card even while it is a draft, but no admin pages and no other drafts.
--
-- Only staff can read the list, and nobody writes it through the API: add addresses in the
-- Supabase SQL editor, e.g.
--   insert into public.offer_reviewers (email, offer_slug, note) values ('name@example.com', 'adventris', 'Co-sponsor');
-- Remove a row to end that person's preview. The address must match the one they sign in with.
-- A reviewer still signs in like anyone else (open sign-in) and accepts the Terms.

create table public.offer_reviewers (
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 160),
  offer_slug text not null check (offer_slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  note text check (char_length(note) <= 200),
  added_at timestamptz not null default now(),
  primary key (email, offer_slug)
);
comment on table public.offer_reviewers is 'Addresses that may preview one offer before it is released to members. Staff read it; nobody writes it through the API.';

alter table public.offer_reviewers enable row level security;
create policy offer_reviewers_read on public.offer_reviewers for select to authenticated
  using ((select public.is_staff()));
revoke all on public.offer_reviewers from public, anon, authenticated;
grant select on public.offer_reviewers to authenticated;

-- The offers the signed-in person may preview: matched on their member address, active members only.
create function public.my_review_offers() returns setof text
language sql stable security definer set search_path = ''
as $$
  select r.offer_slug
    from public.offer_reviewers r
    join public.members m on lower(m.email) = r.email
   where m.id = auth.uid() and m.status = 'active'
   order by r.offer_slug;
$$;
revoke all on function public.my_review_offers() from public, anon;
grant execute on function public.my_review_offers() to authenticated;
