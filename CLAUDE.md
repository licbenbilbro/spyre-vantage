# Spyre Vantage Club offer site

A members-only site where Spyre presents private investment offers to family-office investors. The specification and the running build status are in `docs/PRD.md`; read its "Build status" section first and update it at the end of each working session.

## Commands

- `npm run dev`: local dev server with the stand-in back end. `npm run build`: type check and server build (Node server in `dist/`, or the Vercel adapter when `VERCEL` is set). `npm start`: run the built server (reads `.env`; set `VANTAGE_STANDIN=1` there for the stand-in).
- `npm run invite -- --email … --name … [--role staff]`: invite a member (staff computer only; needs the service-role key in `.env`).
- `npm run report [slug] [--all] [--strict]`: the readiness report (55 facts by source). `--strict` exits 1 if a published offer has blockers.
- `npm test`: unit tests, including the Supabase migration run in PGlite (`tests/unit/db.test.ts`). `npm run test:e2e`: Playwright and axe against the built server with the stand-in back end (build first).
- `npm run compare [slug]`: screenshot the build beside `reference/{slug}.html` into `compare-output/` (needs `npm run preview` running, with `VANTAGE_STANDIN=1` in `.env`).
- `npm run covers`: regenerate cover SVGs in `src/covers/` from the prototypes.

## How content works

- One YAML file per offer in `content/offers/` (files starting with `_` are ignored). Site-wide copy, legal templates and nav are in `content/site.yaml`.
- Every offer carries the 55 facts A1–H3 defined in `src/lib/facts.ts`. Each fact is `{ value, source, ref, note }`, and `source` is one of provided, researched, drafted, missing, na. An absent fact counts as missing.
- `draft: true` hides an offer from members. The build **fails** if a non-draft offer has a missing Required fact, a placeholder such as `[TBD]`, a researched fact whose `ref` is not a G5 source id, or (for full pages) missing disclaimer entities. `page: false` means a home card only, which checks only the card facts (A1, A3–A8). `pageDraft: true` keeps a full page staff-only while members see the card, and the build then checks only the card facts.
- Page copy lives under `content:`: the hero, the mobile bar, the interest band, `sections` (types: summary (bold-titled points), problem, howItWorks, evidence, factsGrid (split or wide), valuation, team, deal, returns (one-scenario `calculator` or two-option `feeOptions`), milestones, eligibility, risks, terms) and the disclaimer slots. Copy supports `**bold**`, `*em*` and `[text](url)`.

## Section to facts

- Hero term strip: B1, B5, B7, B11. Updated date: A8. Status pill: A4.
- Team: C8. Valuation: D3. Comparables (returns): E2. Calculator presets and dilution: F3, F4. Milestones: F2. Risks: G1. Terms table: rows reference facts via `facts:`. Sources: G5. Disclaimer entities: G4 (falling back to site.yaml). Interest bands: H2. Visibility: H3. IR contact: H1.

## Rules

- Never invent figures. Use only what is in the deal materials, tag each fact's source honestly, and leave unknowns `missing` so the report shows them.
- **Legal text** (site.yaml disclaimers, interest notice, privacy and terms) changes only with Spyre's sign-off and counsel's approval. Bump `legalVersion` whenever it changes.
- Use the design tokens in `src/styles/tokens.css` (--bg --ink --mute --cream --line --card --gold --gold-light --gold-deep --black --peach --charcoal). Body text must meet 4.5:1 contrast.
- Keep every page noindex. Never commit `.env` files, member data or real email addresses.
- STAND-IN marks the local back end (`src/lib/server/local-backend.ts`: fictional member, in-memory data, for dev and tests) and the stand-in logo in `src/components/Logo.astro`.

## Server, sign-in and data (Phase 4)

- Open sign-in (Dec 8, 2026): any address that confirms the emailed link becomes a member (`register_self`), after a Confirm sign-in button on `/auth/confirm` (never sign in on GET). Every address typed is recorded in `sign_in_requests`; staff see `/admin/visitors`. Sessions: 30 days for members, 12 hours for staff (`SESSION_HOURS` in `src/lib/session.ts`). Bumping `legalVersion` makes everyone accept the Terms again.
- Reviewers (Dec 17, 2026): `public.offer_reviewers` lists addresses that may preview one offer before release (drafts and page drafts included) without being staff. Rules in `src/lib/visibility.ts`; `Viewer.reviewOffers` comes from `my_review_offers()`. Add rows in the Supabase SQL editor, never in code.
- Every page renders per request. `src/middleware.ts` is the sign-in gate: only `/sign-in`, `/auth/confirm` and `/api/auth/sign-in` are public; a signed-in viewer who has not accepted the current `legalVersion` is sent to `/welcome` (the Terms step) before anything but `/terms`, `/privacy` and sign-out; `/admin` is staff only; every response gets the security headers in `src/lib/server/http.ts` (strict CSP: same-origin scripts only, no inline scripts).
- Pages read the viewer from `Astro.locals.viewer` and data through `Astro.locals.backend` (`src/lib/server/backend.ts`). `config.ts` picks Supabase when `SUPABASE_URL`/`SUPABASE_ANON_KEY` are set, the stand-in only in `astro dev` or with `VANTAGE_STANDIN=1` and never on Vercel, and otherwise fails closed (503).
- The site never holds the Supabase service-role key. Queries run as the signed-in member, so row-level security applies; writes go through the SQL functions in `supabase/migrations/`. Change the database only with a new migration file, and extend `tests/unit/db.test.ts`.
- Server code must not read files at request time (Vercel has no `content/` folder): import them at build time, as `src/lib/site.ts` does with `?raw`.
- Secrets and email addresses live in environment variables (`.env.example` lists them), never in code.
- `reference/` holds the original prototypes. They are the visual reference; do not edit them.
