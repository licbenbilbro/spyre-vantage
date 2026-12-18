# Phase 4 setup: Supabase, Vercel and Resend

*Written Dec 8, 2026. The code for sign-in, interest, tracking and the admin export is built and tested against a local stand-in. These are the account steps that connect it to the real services.*

**Status, Dec 8, 2026:** done for internal review. Live at https://spyre-vantage.vercel.app (Vercel team spyre-vantage, deploys from `main`); Supabase project `pwndaprzcnkuhsgpvkrf` (West US, Oregon) with all three migrations applied, sign-ups and Confirm email on, Site URL and redirect URLs set. Not done: email templates and custom SMTP (Supabase locks templates until custom SMTP is set up, so its default links are used for now: they work only in the browser that asked for the link), Resend, the domain.

Order matters: set up Supabase and invite yourself **before** importing the repo into Vercel, so the first deploy is already members-only. If Vercel is imported before the Supabase settings exist, the site answers every request with "Sign-in is not configured" (it fails closed), so nothing leaks, but nobody can use it either.

## 1. Supabase project `spyre-vantage`

1. **Run the migrations, in order.** SQL Editor → New query → paste `supabase/migrations/20261208000000_init.sql` → Run, then the same for `20261209000000_open_sign_in.sql` and `20261210000000_staff_allowlist.sql`. (Or, with the Supabase CLI linked to the project, `supabase db push`.) Later migrations go in the same way, in date order: `20261211000000_guest_interest.sql` (share page interest) and `20261212000000_share_access.sql` (the share page email gate, Dec 9, 2026; run it before deploying the code that turns the gate on, or every email entry fails) and `20261213000000_page_views.sql` (who has looked at an offer page, Dec 10, 2026; run it before deploying, or share-page views go unrecorded and the page-views CSV fails) and `20261218000000_offer_reviewers.sql` (reviewers who preview one offer, Dec 17, 2026; until it runs, nobody gets a preview and the site logs `my_review_offers failed`). It creates the tables, row-level security and the functions the site calls. It is tested in `tests/unit/db.test.ts`.
2. **Sign-ups on (open sign-in, Dec 8).** Authentication → Sign In / Providers: keep "Allow new users to sign up" **on**, the Email provider on, and "Confirm email" on. Anyone who confirms an email address can enter the site. To go back to invite-only later, turn sign-ups off: existing members keep working and new addresses get no link (the site still records them).
3. **URLs.** Authentication → URL Configuration:
   - Site URL: the site's address (for now the Vercel production URL; later the Spyre domain).
   - Redirect URLs: add `https://<site>/auth/confirm` and, for local testing, `http://localhost:4321/auth/confirm`.
4. **Email templates.** Authentication → Emails. So that a link opened on a phone works even if the member asked for it on a laptop, change the link in two templates:
   - **Magic link** (returning people): `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   - **Confirm signup** (first sign-in): `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   - **Invite user** (`npm run invite`): `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite`

   The link opens a page with a **Confirm sign-in** button, so email scanners that open links cannot use them up. When the link is opened in the browser that asked for it, the member lands on the page they were trying to reach; on another device, on the home page. Suggested subject: "Your Vantage Club sign-in link"; body: the button, "The link works once and expires within the hour", and "Didn't ask for this? You can ignore this email."

   The wording of these emails is member-facing copy: Spyre should review it.
5. **Custom SMTP (needs the domain).** Supabase's built-in email is rate-limited and not for production. Once Resend is set up (section 3), Authentication → Emails → SMTP Settings → enter Resend's SMTP details, so sign-in links come from the Spyre domain.
6. **Keys.** Project Settings → API keys. You need the project URL, the anon (publishable) key and, for inviting only, the service-role (secret) key.
7. **Two-factor sign-in** on the Supabase account (data policy §7).

## 2. Staff accounts

**Preferred (Dec 8):** add the address to the staff allowlist in the SQL Editor; they become staff the first time they sign in, or at once if they already have:

```sql
insert into public.staff_allowlist (email, note) values ('name@thespyre.com', 'Reviewer');
```

Addresses must be lower-case. Removing an address does not demote anyone; set `members.role` back to 'member' for that.

## 2a. Reviewers: an early look at one offer (Dec 17, 2026)

For people outside Spyre (a co-sponsor, advisers) who should see an offer before it is released to members, without becoming staff. A reviewer sees that offer's card and full page even while it is a draft, with a "Preview" note on the card; they get no admin pages, no member data and no other drafts. They sign in like anyone else and accept the Terms. Add one row per person and offer in the SQL Editor (lower-case, the address they will sign in with):

```sql
insert into public.offer_reviewers (email, offer_slug, note) values
  ('name@example.com', 'adventris', 'Co-sponsor');
```

Remove the row to end the preview: `delete from public.offer_reviewers where email = 'name@example.com' and offer_slug = 'adventris';`. Once the offer is released to members, the rows no longer matter.

### Inviting by script (needs working email templates)

On your own computer, in the repo, create `.env` (never committed) with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `SITE_URL`, then:

```bash
npm run invite -- --email <ben's address> --name "Ben Bilbrough" --role staff
npm run invite -- --email <rebecca's address> --name "Rebecca <surname>" --role staff
```

Members are invited the same way without `--role`, optionally with `--firm`, `--invited-by` and `--basis` (the accreditation basis, once counsel says what to record). The service-role key bypasses all security rules: keep it on staff computers only and never put it in Vercel.

## 3. Resend (needs the domain)

1. Add and verify the sending domain (DNS records).
2. Create an API key with sending access only.
3. Choose the sender, e.g. `Spyre Vantage Club <vantage@<domain>>`.

Until this is done, interest is still saved and visible in the admin export; the notification and confirmation emails are skipped and logged.

## 4. Vercel (team "Spyre Vantage")

1. **Environment variables** (Project → Settings → Environment Variables), for Production and Preview:

   | Name | Value |
   | --- | --- |
   | `SUPABASE_URL` | project URL |
   | `SUPABASE_ANON_KEY` | anon / publishable key |
   | `SITE_URL` | the site's public address, no trailing slash |
   | `RESEND_API_KEY` | from Resend (when ready) |
   | `EMAIL_FROM` | verified sender (when ready) |
   | `INTEREST_NOTIFY_TO` | Rebecca's and Ben's addresses, comma-separated |

   Do **not** add `SUPABASE_SERVICE_ROLE_KEY` or `VANTAGE_STANDIN`.
2. **Import the repo** `licbenbilbro/spyre-vantage`. Framework preset: Astro. The build uses the Vercel adapter automatically (`astro.config.mjs` switches on `VERCEL`).
3. **Deployment protection.** Leave Vercel Authentication on for Preview deployments, so pull-request previews are visible only to the Vercel team as well as being behind member sign-in.
4. **Check after the first deploy:** opening any page signed out goes to /sign-in; your invite link signs you in; `/admin` works for staff; a test interest submission appears in the CSV and (once Resend is set up) in your inbox.

## 5. Share page (unbranded, no sign-in)

An offer with a `share` block in its YAML (Etched, Dec 8, 2026) can be shown on one unbranded page
with the soft-interest form and no sign-in, for a small, known audience (Spyre confirmed the Etched
audience and that this is allowed).

1. Supabase SQL editor: run `20261211000000_guest_interest.sql` (once).
2. Vercel → Settings → Environment Variables (Production): `SHARE_LINKS` = `etched:{token}`, with a
   random token of 16 or more characters (see `.env.example`). Redeploy. The page is then
   `https://{site}/s/{token}`. To retire a link, change or remove the token and redeploy.
3. Own domain (optional): add the domain to the Vercel project, then `SHARE_HOSTS` =
   `{domain}=etched`. That domain serves only the share page and its form; every other path is 404.
   Etched uses **etchedinvestment.com**: Vercel → Settings → Domains, add `etchedinvestment.com` and
   `www.etchedinvestment.com`; set the DNS records Vercel shows at the domain's registrar; then
   `SHARE_HOSTS` = `etchedinvestment.com=etched,www.etchedinvestment.com=etched` and redeploy.

Interest from the share page lands in `guest_interest` and comes out in the same staff CSV
(`/admin/interest/etched.csv`) with Source "share page" and the visitor's firm. Visitors get no
email; staff get one only when `INTEREST_NOTIFY_TO` and Resend are set. Limits: 5 submissions per
network address and 3 per email address an hour, 300 per offer a day. A hidden honeypot field drops
simple bots. The page is noindex, sends no engagement events and shows no legal-text version.

What changes on the page is set in the offer's `share` block: `replace` (find and replace on every
string), `omit` (drop list items such as the "Spyre vehicle" terms row), `compensation`,
`footerNote`, `followUp` and `fallbackContact`. The disclaimer comes from `shareDisclaimer` in
`content/site.yaml` (counsel to approve). A test fails if "Spyre" appears anywhere the page sends,
scripts and styles included.

## What each piece does

| Piece | Where |
| --- | --- |
| Sign-in gate, security headers | `src/middleware.ts`, `src/lib/server/http.ts` |
| Choice of back end (fails closed) | `src/lib/server/config.ts` |
| Supabase sign-in and data | `src/lib/server/supabase-backend.ts` |
| Local stand-in (dev and tests only) | `src/lib/server/local-backend.ts` |
| Interest API | `src/pages/api/interest.ts` |
| Tracking endpoint | `src/pages/api/events.ts` |
| Admin export | `src/pages/admin/` |
| Emails | `src/lib/server/email.ts` |
| Database | `supabase/migrations/` |
