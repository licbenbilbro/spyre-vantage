# PRD: Spyre Vantage Club Offer Site

Dec 6, 2026 · \@Ben · Last updated Dec 17, 2026

## Build status, decisions and next steps (living section)

*Updated Dec 31, 2026 (Dec 31, in review, not merged: Staff reports show how each person arrived at an offer, by main page or direct link, on the activity page and in the page-views CSV (migration `20261231000000_arrival_route.sql`: three more columns on `export_page_views()`, read from events already recorded; apply it before deploying); Dec 31, live: the site moved to https://www.spyrevc.com, the old vercel.app address redirects there, and sign-in emails come from confirm@spyrevc.com through Resend; Dec 21, in review, not merged: /admin renamed Staff reports and rebuilt as one table of totals per offer, with each offer's CSV downloads in its row (migration `20261221010000_activity_summary.sql`: staff-only `activity_summary()`, counts only, not logged; apply it before deploying); Notify me shows there only while an offer is Coming soon or if someone asked; a Staff reports link in the footer for signed-in staff only; Dec 21, live: Adventris approved by Spyre and published to all members (`draft: false`; A4 Open now provided); Notify me on Coming soon cards (migration `20261221000000_offer_notify.sql`: table `offer_notify`, `set_offer_notify()`, staff-only `export_notify()`; route `/api/notify`, which also takes a plain form post), with the list on each offer's staff activity page and as a CSV (`/admin/notify/{slug}.csv`); the site does not email anyone, so staff tell those members when the offering opens; the staff activity page now also opens for Coming soon offers without a full page; the stand-in reviewer now previews Etched's page draft. Dec 20, live Dec 20: the home page groups are now three tabs, Active, Coming soon and Past, each naming its count, in place of one long scroll (links such as /offerings#past open a tab; without JavaScript the groups show one after another); the count line now gives only the Updated date; Project Lights and Vertical Semiconductor moved from Active to Coming soon; a Kalshi card in the Past group (`content/offers/kalshi.yaml`, `page: false`, cover from the Kalshi brand kit). Third Light gave written consent to show the deal to members, per Ben. Ben confirmed the deal closed with Spyre members investing, and gave the allocation ($180M), minimum ($1M) and wire date (Nov 16, 2026), so the card is visible to members. Dec 20, earlier: Dec 20, in review, not merged: real photos replace the drawn covers on the Etched and Adventris cards (new `cover` field; files in `public/covers/`): Etched's team photo from its media assets with its white wordmark from its brand assets laid over the top left, and the immune-cell cover image of Adventris's non-confidential corporate overview with its white logo from the same deck; the New label moved from Etched to Adventris (new `badge: new`); the card's View offer link is now the metallic gold of the Express soft interest button; card pitches (A5) now read company sentence, a blank line, then access sentence, with Etched and Adventris drawn from their page headlines and ledes; home page headline and subhead rewritten (site.yaml) and the Your Vantage Point benefits panel removed; card figures (A6) standardized to Post-money, Allocation, Minimum, Wire by (two by two; Etched and Project Lights post-money derived from pre-money plus round size; unknowns "To be confirmed"); timing labels (New, Closing soon, Oversubscribed) sit together at the top right of the card picture in one style, and cards no longer show a status pill (Open needs none); both offer pages keep their video in the hero; home page offers grouped Active (Open, Closing soon, Oversubscribed), Coming soon (new `coming_soon` status, and Pending legal review for staff) and Past (Closed, now shown to members as a card); members open the full page only of an Active offer, while staff and an offer's reviewers open any; each card's deal summary leads with the new `round` field, "Secondary" or "Series D funding round"; the share page serves only Active offers; Dec 17, live: reviewers, people outside Spyre who preview one offer before release without becoming staff (new `offer_reviewers` table, migration `20261218000000_offer_reviewers.sql`); Dec 17, in review, not merged: Adventris Read more panels, Key risks wording and the market lead replaced with Spyre's approved copy ("Adventris Read more panels - Dec 17 2026"), with new panels under Valuation, Market, Returns and Deal terms and the team Read more now a text panel; Dec 16, all live on Dec 17: Adventris terms from Spyre: headquarters Baltimore, MD, the vehicle described as "An SPV co-managed by…", a 5% management fee taken once (the calculator now takes it up front), a $250K minimum everywhere and interest amounts starting at $250K, a shorter calculator note; the Adventris memo compared with the page; Spyre Vantage Club logo from the Adventris memo in the header and footer, reversed for black; offer page sections now alternate black (reversed, via the dark colour tokens) and tan instead of white; Adventris: a Deal summary section (the memo's Investment Summary, new `summary` section type) added before The problem, The deal section removed, Market moved before Returns, new headlines; Moonshot AI removed from the site; copy changes: intro split with a fine line, fees in the term strip, no administrative fee, fees and liquidity risk removed; sticky section bar's interest button made metallic gold; Dec 15: landing page given thespyre.com's textured paper, metallic gold buttons, gold headline words and rounded cards, and card figures now wrap instead of overlapping; Dec 14: Adventris page brought up to the version approved on claude.ai; earlier: Phase 4 built, Etched page migrated as a page draft, open sign-in with a Terms step). This section is the running record of the build. Update it at the end of each working session; the rest of the PRD is the specification and changes only when a decision changes it.*

### Where the build is

| Phase | Status | Notes |
| --- | --- | --- |
| 1. Foundation | Done | Astro 5 + TypeScript strict, tokens, Base layout, Header, Footer, CLAUDE.md, CI workflow. On GitHub at licbenbilbro/spyre-vantage since Dec 8; CI passes. Not deployed yet (see Hosting below). |
| 2. Content model and home | Done | Zod schema for all 55 facts, site.yaml, home cards from data, `npm run report`. The build fails when a non-draft offer is missing a Required fact or still contains a placeholder. |
| 3. Offer page | Done | Every section component, the calculator, chapter bar, mobile bar, interest drawer (stand-in back end), Sources and disclaimer. Adventris migrated and compared with the prototype at 1280 px and 390 px. axe reports no serious issues on home or Adventris. |
| 4. Sign-in and interest | Code built and tested; not connected | Server output (Node locally, Vercel adapter on Vercel), sign-in gate, Supabase email-link sign-in (open to any confirmed address since Dec 8) with member and staff roles, a Confirm sign-in button, a Terms step, session limits, a staff visitor list, interest API, tracking endpoint, admin CSV, notification and confirmation emails (Resend), security headers, database migration with row-level security, invite script. Everything is tested against a local stand-in and the migration is tested in an in-process Postgres. Next: Ben's account steps in `docs/phase-4-setup.md`, then the first deploy. |
| 5. Migrate and launch | Started | Etched page migrated from the prototype as a page draft (staff only; members still see the card). Still to do: Lights and Vertical, legal text, the logo's master vector files, domain. (Moonshot AI was removed on Dec 16.) |

Tests: 91 unit tests (including who sees which offer: staff, members and reviewers, and a team Read more as text or cards) (schema, readiness counts, calculator maths including the Etched fee-option comparison with fees taken up front and IRR, and the Adventris after-fees-and-carry result with its yearly hurdle; interest and event validation, CSV escaping, sign-in return URLs, fail-closed back-end choice, emails; session lengths; and 40 database tests that run all seven Supabase migrations in PGlite and check row-level security, history rows, the rate limits, staff flagging, summaries, export logging, sign-in requests, joining, Terms acceptance, the visitor list, the staff allowlist, share-page interest, the share page email gate, the staff page-views list and offer reviewers; and the share page's content rewrite). 108 end-to-end tests (including a reviewer previewing their draft offer and nothing staff-only, and one Read more per Adventris section) at desktop and mobile sizes (home card figures never running into each other; the Adventris calculator after fees and carry, key dates, investor logos, the video linking to YouTube and founders-first team; the share page: the email gate first, with none of the page sent before an address is entered, immediate entry remembered on reload, every address in the staff CSV, share-page and members-site views in the page-views CSV, the staff activity page showing the same lists on screen (staff only, no serious axe issues, no sideways scroll), bad addresses, the honeypot and forged cookies refused; open signed out, no "Spyre" in anything it sends, no wider than the screen, interest saved to the staff CSV, honeypot and bad input refused, share domain serves only the page; the Etched valuation timeline; the Etched hero quote, key dates, investor logos and top section nav; the Etched full-stack drawing, legacy/emerging chip groups, founders-first team and valuation dot chart; open sign-in from the email through Confirm and the Terms step, single-use links, invalid addresses recorded, the visitor list and its CSV, staff and member session lengths, axe on the new pages; the original 20, the Etched page draft for members and staff, its fee calculator and axe, plus the sign-in gate, sign-out and back in, the member view, interest on a second device, the CSV export and formula escaping, API validation and rate limit, event filtering, security headers, no CSP violations, cross-site form posts refused, staff tools, axe on sign-in); 2 more are skipped by design (desktop-only or mobile-only). All pass, on Linux CI and on Ben's Windows machine.

### Stand-ins in use

-   **Local back end (development and tests only).** `src/lib/server/local-backend.ts`: a fictional member ("Alex Morgan"), data kept in the server's memory, no emails. The stand-in sign-in page takes any email address and shows the sign-in link instead of emailing it, and also offers shortcuts ("Continue as Spyre staff" or "as a member") that skip the email and the Terms step. It runs only in `npm run dev` or with `VANTAGE_STANDIN=1`, and is refused on Vercel. `?interestFail=1` on an offer URL still shows the failure fallback, with the stand-in only.
-   **Hosting (Dec 8).** Live at https://www.spyrevc.com since Dec 31, before that at https://spyre-vantage.vercel.app (Vercel, deploys from `main`) with Supabase project `pwndaprzcnkuhsgpvkrf`. Every page is noindex and robots.txt disallows everything. The Etched page is still a page draft, so only staff see it; staff come from the staff allowlist (`20261210000000_staff_allowlist.sql`): an address on it becomes staff when it signs in, or at once if it already has. Supabase's default sign-in emails are in use until custom SMTP is set up with the domain (a link works only in the browser that asked for it, and Supabase caps the default email at a few an hour). Next: move to www.thespyrevc.com, then Resend and the Confirm sign-in templates.
-   **Share page (Dec 8).** An unbranded, sign-in-free page for one offer, at `/s/{token}` or the home page of its own domain (etchedinvestment.com, once its DNS points at Vercel), for a small group of associated broker-dealers (Spyre confirmed the audience and that it is allowed). No Spyre names anywhere it sends; its own disclaimer (`shareDisclaimer`, counsel to approve); the soft-interest form adds an optional Firm field and saves to `guest_interest` (`20261211000000_guest_interest.sql`), which the staff CSV includes. The token lives in Vercel's `SHARE_LINKS`, not in the repo. Setup: docs/phase-4-setup.md § 5. Etched security recorded as preferred stock (B3), shown as a new "Security" row in the terms.
-   **Logo (Dec 16).** The header and footer use the Spyre Vantage Club logo from the Adventris memo (stacked lockup), reversed for black: `public/brand/spyre-vantage-club-reversed.png`, made from `brand/spyre-vantage-club-memo-source.jpg` (212 × 138, the size embedded in the memo). It replaces the stand-in drawing. Master vector files, including a reversed version, are still needed so it stays sharp at every size (brand/README.md).

### Decisions made during the build

-   **Home page URL.** The home page lives at /offerings and / redirects to it.
-   **Astro 5.** Pinned to Astro 5 as the PRD specifies, though newer major versions exist. Revisit when Phase 4 starts.
-   **Adventris memo compared with the page (Dec 16).** The memo ("Adventris (YC W23): Designing a Cancer-Free Future", Nov 23, 2026) was checked against the page. Where they differ, Spyre chose to keep the page: the prior-investor logos (the memo lists Felicis, Khosla Ventures, Blackbird, Refactor and YC), the KRAS shares (the page uses Adventris' own presentation), the first close (Jan 2027 on the page, Q4 2026 in the memo), and the wording of a few titles and headlines. Terms changed by Spyre after the memo are recorded below. Adventris stays a draft: A2, B3, B6, C6, H1 and the broker-dealer and manager names are still missing.
-   **Adventris terms from Spyre (Dec 16).** Headquarters Baltimore, MD (C1); the terms' Vehicle row reads "An SPV co-managed by Pacific Bridge NY and Spyre Vantage Club…" (no legal name yet); fees "5% management fee; 20% carry with a 10% hurdle" (B10), with no administrative fee and no SPV-expenses line; the calculator takes the 5% once, from the commitment up front (`oneTimeFee: 0.05`; the memo had 1% a year for up to 5 years); the minimum is $250K everywhere (B11, home card, hero strip, ownership chain, terms, the calculator's starting amount), and the interest amounts are $250K – $500K, $501K – $5M, $5M – $10M and $10M + (H2). The calculator example is now $250K for 4 years at 30% dilution and $2.1B: $2,031,000, 8.12× and 69% IRR. Also on Dec 16: a Deal summary before The problem (the memo's Investment Summary, with its return footnote as the caption; new `summary` section type), The deal section removed (its one unique sentence moved to the Vehicle row), Market moved before Returns, new Market, Valuation and Evidence headlines, a fee figure "5% / 20%" in the hero strip, and the calculator note no longer says the terms need confirming or that SPV expenses and taxes are excluded.
-   **Read more panels from approved copy (Dec 17).** Spyre and Cowork wrote the Adventris Read more panels, the six risks and the market lead in one approved file; the page copies it verbatim (only "~30x" becomes "~30×"). Every section with a Read more now has one panel: company, team, evidence, valuation, market, returns, terms. A team section's `more` can now carry `paragraphs` and `parts` like any Read more; it then shows that text instead of cards for the rest of C8 (Etched still shows cards). G1 is tagged provided, with the approved file as its ref. Changes made in PR "Adventris: Read more panels, risk wording, market lead (Dec 17 copy)"; ten points from the copy file still need confirming with the company (listed in the PR).
-   **Black and tan sections (Dec 16).** Offer page sections no longer use white. A section's `band: black` switches it to `color-scheme: dark`, so every `light-dark()` token inside takes its dark value and the copy, cards, lines and charts are reversed (text stays at 4.5:1 or more). Adventris and Etched alternate black and tan down the page: charts and big gold figures on black; the calculator and the Adventris terms table on tan. Where a black section sits above the black interest band, a faint line separates them.
-   **Moonshot AI** was removed from the site at Spyre's request (Dec 16, 2026). Its card content is kept in `content/offers/_moonshot-ai.yaml`, which the build skips; rename it back to `moonshot-ai.yaml` to restore the card.
-   **Etched page draft (Dec 8).** The full Etched page was migrated from the prototype (reference/etched.html) with the prototype's figures, which have **not** been checked against the sponsor's deal memo (Nov 2026) or note (Dec 2026). A new `pageDraft: true` setting keeps the page staff-only while members keep seeing the published card ("Offer page coming soon"); the publishing checks then cover only the card. New content features built for it: a `deal` section (access paragraphs, the B8 ownership chain and fee-option cards), a wide layout for `factsGrid` (traction and market), and a returns calculator that compares two fee options net of fees and carry (`feeOptions`). **Before members can see the page:** check every figure against the sponsor's materials and fill B3, B9, B11, B12, B16, E2, F1, F2, G2, G4 and H1 (`npm run report etched`), replace the `[TBD]` and `[Sponsor name]` terms rows, confirm Option 1's carry, then remove `pageDraft`. The disclaimer slots came from the prototype and need counsel's review.
-   **Etched figures confirmed; Competition section (Dec 8).** Spyre (Ben) confirmed the Etched page's figures on Dec 8, so the "not checked" caveat above no longer applies. A Competition section now follows Market, summarising Spyre's research note "Etched Competitive Landscape - Dec 2026" (v5, Rebecca Zhang): four headline figures and four key points on the page, with three Read more panels (how the valuation compares, with bars for eight inference-chip startups and the incumbents' market values; what supports the premium; how far along Etched is). Performance claims are labelled as company-reported, since no independent benchmarks are public. The note also fills E2 (comparables) and updates E3, sourced as s16. Section bands were re-alternated. **Still blocking members from seeing the page:** B3 (security), B9 (sponsor name, also the `[Sponsor name]` terms row), F1 (exit paths), F2 (milestones), G2 (regulatory), G4 (sponsor, broker-dealer and manager names) and H1 (investor-relations email); then remove `pageDraft`. The note's "value per dollar raised" figure for Etched (11.7×) does not match the ~$1.9B raised shown on the page and was left out until Spyre reconciles it.
-   **thespyre.com finishes on the landing page (Dec 15).** `/offerings` now uses the main site's look: the welcome and reports bands are a warm textured paper (`.paper`: cream #f8f2e9 with SVG noise, no image file), buttons are metallic gold (`.btn-gold`; the gradient from thespyre.com with dark text, a light top edge, a soft shadow, a lift on hover and a dark ring with a gold halo for focus), the headline words in `home.headlineAccent` are gold gradient text, and offer cards are white to cream with 11px corners. thespyre.com's own gold text gradient runs to #e6c47b (1.5:1 on cream), so the headline uses a darker gold gradient (#6c4118 to #a3732f, at least 3.6:1, for large text only). The gold interest buttons on offer pages (`.cta.gold`, `.cta.done`: mobile bar, interest band, drawer) take the same metallic style, since they share the class. Dec 16: the Express soft interest button in the sticky section bar (desktop, 900px and wider) is now gold too; it was black.
-   **Etched hero quote (Dec 8).** A recommendation quote from Sonya Huang, Partner at Sequoia Capital, now sits under the hero intro where the wire-deadline notice was, with the disclosure "Sequoia is an Etched investor" (source s17, supplied by Spyre). The wire deadline and fee-options notice moved to a box under the Deal terms table (`notice` on the terms section). Spyre should confirm the quote is public or that Sequoia has agreed to its use, and that the portrait (public/people/sonya-huang.jpg, supplied by Spyre) may be used. Hero layout with a video (Etched): headline beside the video, then the intro across the page in two columns (a blank line in the lede starts the second), then the quote with the portrait beside the button. Heroes without a video (Adventris) keep the original layout.
-   **Valuation timeline (Dec 8).** The Etched valuation chart now plots each round at its date (`chart: timeline`; D3 rounds carry a YYYY-MM `date`), with brackets under the axis giving the time between rounds: 18 months, 6 months, 1 month, then 5 months to the next round, placed at the Dec 24 wire deadline. Values double from $5B to $21B in seven months. The bar chart stays the default for other offers. The caption names each round's lead (Stripes, Sequoia, Jane Street) and Khosla Ventures' preemption of the next round.
-   **Fees and returns calculator (Dec 8).** Spyre confirmed Option 1 has no carry; the terms table, deal cards, risks and B10 now say so, and the `[Sponsor name]` placeholder is gone from the Vehicle row (B9 is still missing). The Returns section is headed "Two investment options". In the calculator the investment amount comes first and is entered as dollars ($1,000,000, minimum enforced on leaving the field); the scenarios are Baseline $40B, Doubles $80B (preselected) and $150B, with the down-50% preset removed; each option box leads with the dollar value after fees and carry, then the net multiple, then a summary of that option's terms (`feeOptions.options[].summary`).
-   **Etched copy review (Dec 8).** Rebecca Zhang's comments on the page copy (Etched_Offer_Page_Copy.docx) are applied: new headline, intro, label and hero notice; wire deadline Dec 24, 2026 (not a commitment window); about $500M total round; allocation above the sponsor's pro-rata; $1M minimum, so the amount bands start at $1M; no Spyre vehicle; inference explained before the company; section order Deal terms, The deal, The company, Team, Market, Traction, Valuation, Returns, Risks. Site-wide: every button now reads **Express soft interest**, the hero's back link is gone, and Reports and Account are hidden from the menu. **Still open from the review:** an investment highlights section, a Product section and the risks (from the investment memo, which we do not have); a market section on the size and growth of AI inference compute (needs sourced figures); the Cerebral Valley video in the hero; and due-diligence focus checkboxes on the interest form (a database change).
-   **Adventris page updated to the approved claude.ai version (Dec 14).** `content/offers/adventris.yaml` now carries the copy, figures, dates and sources of the page Spyre approved on claude.ai ("Adventris Series A SPV", https://claude.ai/artifact/JUKgiysGn2PUcekRzV52zY), which keeps the Nov 23 page's plain-language framing. New on the page: key dates (soft commitment Jan 12, firm Jan 22, wire Jan 29, so B13 is now provided: 39 provided / 0 researched / 5 drafted / 8 missing / 3 n/a); five investor logos (public/investors); the hero video as a still (public/media/adventris-video.jpg) that links to YouTube in a new tab, with no player embedded (`video.embed: false`; set it to true to use the click-to-play youtube-nocookie player the CSP already allows for Etched); a Problem section; "The company" with KRAS donut charts, a "ready before surgery" timeline and the three steps; founders first and the other leaders and advisors under Read more; the milestones inside Evidence; a comparables bar chart in Valuation (from E2); a co-managed SPV Deal section (Pacific Bridge NY and Spyre Vantage Club); a Market journey grid; seven risks; 18 sources. The returns calculator now shows only the value after fees and carry (1% a year for up to 5 years, 20% carry above a 10% hurdle compounding yearly, full catch-up): scenarios Sale $1B, Orbital $1.5B, Capstan $2.1B (default) and Mirati $5.8B, with no IPO scenario; $500K for 4 years at 30% dilution and $2.1B gives $4,103,000, 8.21× and 69% IRR. New content options built for it: `hero.layout: side`, `video.poster` and `video.embed`, section `flush`, Read more `parts`, `howItWorks` donuts and feature, `evidence.milestones`, valuation `chart: comparables`, `factsGrid.journey`, and single-option `feeOptions` with a `hurdle`. Kept from the site rather than the approved page: the **Express soft interest** button text, no back link in the hero, the site.yaml disclaimer template (filled with slots matched to the approved wording; counsel to approve), and staff-only placeholder highlights. Adventris stays a draft: A2, B3, B6, C6, H1 and the broker-dealer and manager names are still missing. *Superseded on Dec 16 (see Adventris terms from Spyre above): the fee is now 5% taken once, the minimum $250K, and the [Headquarters], [SPV legal name] and [TBD] placeholders are gone.*
-   **Project Lights and Vertical Semiconductor** are drafts because their "last updated" date (A8) is not known.
-   **Calculator example.** The PRD's example said \$500K → \$4.9M gross. The prototype and calc.ts show \$5M (9.93× rounded). The prototype is the reference.
-   **Accessibility changes from the prototype.** The body gold was darkened from #9a6b2c to #8a5f24, and the grey journey bars from #8a8278 to #6f685f, so that text meets 4.5:1 contrast. The interest-amount options are single choice, so they now show round indicators instead of check boxes.
-   **Palette and fonts matched to thespyre.com (Dec 8).** Near-black #030201, charcoal #0d0d0d, cream #fff9f1, Spyre gold #be9550 and light gold #d7ba87 (tokens and cover illustrations). Spyre's golds measure 2.6 to 3.7:1 as text on light backgrounds, below the 4.5:1 rule, so they are used for fills, borders, buttons with dark text and text on black; gold text on light backgrounds stays #8a5f24. Fonts: Helvetica Neue, as on thespyre.com, where the device has it (Macs, iPhones, iPads), otherwise Inter Tight (free, OFL), self-hosted, which replaces Inter. Helvetica Neue is a commercial font; thespyre.com serves Spyre's licensed copy through Framer. If Spyre's licence covers web use on this site, its font files can be self-hosted so every device sees Helvetica Neue.
-   **Legal text.** The offer disclaimer is one template in site.yaml filled per offer. The wording, and the broker-dealer, manager and investor-relations placeholders, need counsel's sign-off.
-   **Prototype access.** Rebecca and Ben can both see all prototypes for now.
-   **Where the work lives.** GitHub, `licbenbilbro/spyre-vantage` (Ben's personal account; may move to a Spyre organization later). Ben pushed the first history from his Windows computer on Dec 8. Claude Code sessions cannot push yet because Ben's GitHub account is not linked to Claude Code; until it is, Claude sends changes as pull requests through the GitHub plugin, which cannot carry binary files such as `PRD.docx`.
-   **Hosting stack (decided Dec 8).** Vercel + Supabase + Resend, because Spyre expects well over 50 members and wants control of the branding, which rules out Cloudflare Access. This replaces the PRD's earlier recommendations of Clerk for sign-in and Neon for the database: Supabase provides both, with invite-only email-link sign-in.
    -   **Vercel:** team "Spyre Vantage" on the Pro plan (the free plan is for non-commercial use only). Signed in with GitHub as licbenbilbro. Import the repo only once the sign-in check exists, so the first deploy is already members-only.
    -   **Supabase:** project `spyre-vantage` in Ben's existing paid Supabase organization, which also holds an unrelated project. East US (North Virginia) region. Nobody else is added to that organization; move the project to a Spyre organization before Spyre staff need access.
    -   **Resend:** not set up yet; it needs the sending domain.
    -   **Accounts and billing:** Ben pays personally for now. Rough cost: about \$20 a month while building, about \$45 at launch, plus the domain.
-   **Phase 4 architecture (Dec 8).**
    -   Every page now renders on request rather than at build time, so one deployment serves members and staff and each sees only what they may. Locally and in CI the site runs as a Node server; on Vercel the Vercel adapter is used.
    -   **Fails closed.** Without Supabase settings, a deployment answers every request with "Sign-in is not configured". The stand-in can never run on Vercel.
    -   **No service-role key on the server.** The site queries the database as the signed-in member, so row-level security limits every request. All writes go through database functions that also keep history rows, summaries and the audit log. Members are created with `npm run invite` on a staff computer.
    -   **Email links work across devices.** Sign-in links carry a one-time token rather than relying on the browser that asked for them, so a member can request a link on a laptop and open it on a phone. This needs the two Supabase email templates changed (setup guide).
    -   **Session cookies are httpOnly**, because the browser never talks to Supabase directly.
    -   **Confirmation email goes to the member's account email**, not the address typed in the form, so the form cannot be used to send email to others. The address typed is in the staff notification. The confirmation wording is a draft for Spyre to review.
    -   **Security headers** on every response: strict content security policy (same-origin scripts only), HSTS, no framing, noindex, and `no-store` caching so per-member pages are never cached by Vercel's CDN or shown after sign-out.
    -   **Not built yet:** restricted deals with an approved list (H3 `invited`, CS-3; until it is built such offers stay hidden from members), the Spyre dashboard, and a retention job (waits for counsel).
-   **Open sign-in (decided by Ben, Dec 8).** For this stage anyone who enters an email address and confirms it can enter the site; the site is no longer invite-only. This replaces the PRD's invite-only rule (CS-1, CS-2) until Spyre decides otherwise.
    -   **Check with Spyre and counsel before going live:** offer pages show deal terms (valuation, round size, fees, wire deadline) to anyone who confirms an email. If Spyre relies on Rule 506(b), showing terms to people it has not vetted may count as general solicitation. One option is an accredited-investor confirmation in the Terms step, with wording from counsel.
    -   **Confirm sign-in button.** The emailed link opens a page with a Confirm sign-in button; opening the link alone signs nobody in, so email security scanners at investors' firms cannot use up the one-time link.
    -   **Every address is saved.** Each address typed on the sign-in form is recorded with what happened (not a valid address, link sent, rate-limited, send failed), and confirmed addresses become members. Staff see them all at /admin/visitors, with a CSV download that is logged. Addresses are kept in a cookie for the "Check your email" screen, never in the URL.
    -   **Rate limits.** 5 links an hour to one address and 20 an hour from one network address (stored only as a salted hash); Supabase also allows one link a minute per address, which the Resend button counts down.
    -   **Terms step.** After confirming, a first-time visitor must tick "I have read and agree to the Terms of use and the Privacy notice" before any other page or API works. The version accepted (site.yaml `legalVersion`) and the time are recorded, and the step comes back whenever `legalVersion` changes. The checkbox wording, the Terms of use and the Privacy notice (which should say unconfirmed addresses are kept) need counsel.
    -   **Session length.** Members are signed out 30 days after they last used an email link, staff after 12 hours, because staff can download investor data. Enforced by the site from Supabase's last sign-in time, so it does not depend on a paid Supabase setting.
    -   **Team photos (Dec 17).** Adventris team cards and the team Read more show headshots from the company's corporate overview (slides 3 and 18, matched to names by their position on the slide, not by face), in `public/people/adventris-*.jpg` at 192 px. A C8 member can take `photo`; a Read more part can take `people` (a line of text with up to three photos beside it). Without a photo, the initials circle stays.
    -   **Reviewers (Dec 17, built).** People outside Spyre who need an early look at one offer (Pacific Bridge NY, Tangent Capital, N2 Comms and Impact Partners for Adventris) are listed in `public.offer_reviewers` against that offer, added in the Supabase SQL Editor (addresses never go in the code). They see that offer's card ("Preview — not yet released to members") and full page even while it is a draft, and nothing else staff see: no admin pages, no member data, no other drafts. Making them staff was rejected because staff see every member's address and interest. Rules in `src/lib/visibility.ts`; the viewer's list comes from `my_review_offers()`.
    -   **Restricted deals (decided by Ben, Dec 8; not built).** Anyone who signs in can see the site, but a deal the sponsor restricts needs a second level of permission: the viewer must be on that offer's approved list. Spec: CS-3 below. The Etched sponsor has lifted its restrictions, so Etched is open to every member (H3 `members`); its page is still a page draft only because its figures have not been checked against the sponsor's materials.
    -   **Invitations.** For now Spyre just sends people the site's address. A branded welcome email sent from a staff page can come later; `npm run invite` still creates staff.
-   **Astro 5 kept.** Phase 4 stays on Astro 5.18 with `@astrojs/vercel` 9 and `@astrojs/node` 9, the last versions for Astro 5. Moving to a newer Astro is a separate change.
-   **Investor data policy.** Drafted in `docs/data-policy.md` (Dec 8): what is collected and never collected, where it is stored, who can see it, security, and the retention and legal questions for counsel and the broker-dealer. Not approved.

### Next steps

**Ben (to connect Phase 4; steps in `docs/phase-4-setup.md`):**

1.  Supabase: run both migrations, keep sign-ups on (open sign-in), set the URLs and the two email templates (Magic link and Confirm signup), turn on two-factor sign-in.
2.  Invite Ben and Rebecca as staff with `npm run invite`.
3.  Vercel: add the environment variables, then import the repo. Members-only from the first deploy.
4.  Resend, once the domain exists; then Supabase's SMTP settings so sign-in emails come from the Spyre domain.

**Claude (after the first deploy):**

1.  Check the live sign-in, interest, email and export flows end to end and record the results here.
2.  Restricted deals with an approved list (CS-3) before the first restricted deal is published. Not needed for Etched.
3.  Re-export `docs/PRD.docx` (pandoc was not available on Ben's Windows machine on Dec 8).

**When Adventris is released to members (Ben to decide; Claude to remind Ben):**

1.  **The eight Adventris reviewers** (four from Pacific Bridge NY, one from Tangent Capital, two from N2 Comms and one from Impact Partners, listed in `public.offer_reviewers` on Dec 18, 2026, when the reviewer migration was run in Supabase): decide whether to remove them from the reviewer list. Once the offer is released their rows stop mattering for Adventris, but they would still be members of the site and still listed. To remove them: `delete from public.offer_reviewers where offer_slug = 'adventris';` in the Supabase SQL editor.

**Needed from Spyre:**

1.  **Open sign-in check:** Spyre and counsel to confirm that showing offer pages to anyone who confirms an email is acceptable, and to approve the Terms checkbox wording, the Terms of use and the Privacy notice.
2.  **Domain** for the site and for sending email (Resend needs it).
3.  **Rebecca's and Ben's notification email addresses**, set as environment settings, not in code.
4.  **Broker-dealer and manager entity names, and the investor-relations email.**
5.  **Counsel and the broker-dealer** to answer the questions in `docs/data-policy.md`, chiefly the retention periods, and to sign off all legal text.
6.  **The Adventris SPV memo**, to verify the page and fill its missing facts.
7.  **Logo master files** (SVG) for the stacked and horizontal lockups.
8.  Optional: link Ben's GitHub account to Claude Code (`/web-setup` in the Claude Code app) so sessions can push directly. Phase 4 touches many files.

## Overview

The Vantage Club offer site is a members-only website where Spyre
presents each private investment offer to family-office investors as a
short, visual, interactive long-read, with a home page that previews
every open offer. It exists today as five Claude artifacts; this PRD
specifies the production build in Claude Code so the site can run on
Spyre\'s own domain, with real sign-in, real lead capture and a
repeatable way to publish a new offer from a single data file.

**Audience.** Accredited family-office principals and their investment
staff. Many are not sector specialists, so every page explains the
company and the deal in plain words, shows figures graphically, and
offers depth on request rather than up front.

**Goals**

1.  A member can understand an offer, its terms and its main risks in
    under five minutes, and go deeper in place with \"Read more\"
    panels.

2.  A member can express non-binding interest from anywhere on an offer
    page in under a minute, and Rebecca and Ben receive it by email
    within one minute.

3.  Spyre can publish a new offer by adding one validated data file and
    a cover illustration, with no hand-edited HTML.

4.  Every figure on a page can be traced to a source, and every missing
    required fact is visible before publication.

5.  Pages are only visible to signed-in, invited members, and every page
    carries the correct legal disclaimer.

6.  Each member\'s behaviour on each offer (time on page, sections read,
    \"Read more\" panels opened, returns-calculator use, interest
    submitted) is captured in a customer record in Spyre\'s own
    database. Over time this shows which types of offers to share with
    each member, and it feeds a future Spyre dashboard.

**Non-goals for v1**

-   Subscription, e-signature, KYC/AML or payments; these stay in the
    SPV\'s offering platform.

-   The My investments and Reports areas behind the nav links
    (placeholders in v1).

-   A visual CMS. Offers are edited as data files in the repo; a CMS can
    follow.

-   Public, SEO-indexed pages.

**Success measures**

  -----------------------------------------------------------------------
  Measure                                       Target
  --------------------------------------------- -------------------------
  Interest submissions stored and emailed to    100%, under 60 seconds
  Rebecca and Ben                               

  Time to publish a new offer from complete     Under 1 working day
  facts                                         

  Offer pages with every Required fact filled   100% before go-live
  or explicitly flagged                         

  Lighthouse accessibility and performance on   95+ and 90+
  an offer page (mobile)                        

  Offer-page visits with a complete engagement  99%+ of signed-in visits
  record (time, sections, tools) in the         
  customer record                               
  -----------------------------------------------------------------------

## Current state

The prototype is five Claude artifacts, each a single self-contained
HTML file with inline CSS and JavaScript. They are the design reference
for the build: the production site should look and behave the same
unless this PRD says otherwise.

  ------------------------------------------------------------------------------------------------------------------------------
  Artifact                                                         What it is                   Shared with Use in the build
  ---------------------------------------------------------------- ---------------------------- ----------- --------------------
  [Home page](https://claude.ai/artifact/WTjRW34Suu8CFc6FdNH8LZ)   Welcome band, Vantage Point  Spyre org   Port as the / route;
                                                                   benefits, 2-up offer cards,              offers array becomes
                                                                   Already invested band,                   data
                                                                   footer                                   

  [Adventris](https://claude.ai/artifact/JUKgiysGn2PUcekRzV52zY)   Series A SPV, biotech. The   Spyre org   Primary template for
                                                                   most complete page:                      the offer page
                                                                   calculator, journey chart,               component set
                                                                   interest form                            

  [Moonshot AI](https://claude.ai/artifact/XTxeeWigex37pQcJoECWjm) Pre-IPO secondary, status    Owner only  Template for
                                                                   Pending legal review, adds               secondary deals and
                                                                   Eligibility and                          the eligibility
                                                                   vehicle-layer content                    section

  [Etched](https://claude.ai/artifact/9CtHsyAmMrqBYVJJbUYYes)      Pro-rata allocation in a     Owner only  Template for
                                                                   \$40B pre-money round,                   allocation deals
                                                                   closing soon                             with a hard window

  [Offer Publishing                                                The 55-fact Standard form    Owner       Becomes the data
  Form](https://claude.ai/artifact/TnXAJT49bDHqBRymeBRKWB)         plus one source report per               schema and the
                                                                   offer                                    publish-readiness
                                                                                                            check
  ------------------------------------------------------------------------------------------------------------------------------

Project Lights and Vertical Semiconductor appear as home cards with no
offer page (\"Offer page coming soon\").

**Known limits of the prototype that the build must fix**

-   Interest submissions only save for signed-in Claude users; outside
    investors fall back to copying their details into an email to an
    \[Investor relations email\] placeholder.

-   Offer content is hard-coded in each page\'s script, so the header,
    footer, styles and components are duplicated across four files.

-   Links between pages are claude.ai artifact URLs.

-   The SPYRE logo is a hand-drawn approximation; the real logo file is
    needed.

-   Placeholders remain: \[Member name\], \[date\], \[Broker-dealer\],
    \[Manager entity\], \[Investor relations email\], and several
    \[TBD\] deal terms.

-   No sign-in, analytics, or audit trail of who viewed or expressed
    interest.

## Information architecture and user flows

The site has two page types, a home page and one page per offer, behind
an invite-only sign-in; the only write action a member takes is
expressing interest.

![member flow and lead capture · 5 steps, 3
destinations](media/image1.png){width="6.0in"
height="3.214284776902887in"}

member flow and lead capture · 5 steps, 3 destinations

After a successful submit, every Express interest button on that offer
reads \"Interest shared ✓\", and reopening the form shows the saved
response with an Update option.

**Other flows**

-   **Returning member:** session persists 30 days; deep links to an
    offer page survive sign-in via a return URL.

-   **Staff preview:** staff see draft and Pending legal review offers
    with a \"Draft --- not visible to members\" banner.

-   **Publishing:** pull request → preview deploy → Spyre approval →
    merge → live (see Publishing workflow).

-   **Nav placeholders:** My investments, Reports and Account open
    simple \"Coming soon\" pages in v1.

## Home page

The home page (/offerings) greets the member, explains why Vantage Club
deals are different, and lists every live offer as a card that leads to
its page. Requirements, top to bottom:

  ------------------------------------------------------------------------
  \#     Element                Requirement
  ------ ---------------------- ------------------------------------------
  HP-1   Header bar             Black bar, horizontal SPYRE lockup (gold
                                spire mark, SPYRE in white, divider,
                                VANTAGE CLUB in gold). Nav: Offerings
                                (current, gold underline), My investments,
                                Reports, Account. Below 720 px only the
                                current item shows.

  HP-2   Welcome band           Cream band. Gold eyebrow \"Welcome back,
                                {first name}\" from the signed-in profile.
                                Headline \"Vetted investment opportunities
                                in groundbreaking companies, sourced from
                                verified partners.\" Subhead: one line on
                                member access (Dec 20, 2026; the Your
                                Vantage Point toggle was removed).

  HP-3   Vantage Point benefits Removed Dec 20, 2026 (Spyre). Was: collapsed by default. The toggle expanded
                                four numbered benefits (01 Independently
                                vetted, 02 Direct from the source, 03 A
                                seat you can count on, 04 Quarterly
                                reporting) with aria-expanded; 4 columns,
                                2 below 900 px, 1 below 520 px. Copy lives
                                in a site-content file.

  HP-4   Offerings header       \"Current offerings\", a live count (\"3
                                open opportunities · 1 in review · Updated
                                {date}\") computed from offer data, and
                                the status key.

  HP-5   Offer cards            2-up grid (1-up below 720 px). Each card:
                                cover illustration (links to the offer),
                                optional \"New\" badge, sector eyebrow,
                                status pill, name, one- or two-sentence
                                pitch, three key figures, \"View offer →\"
                                link. Cards without a page show \"Offer
                                page coming soon\" and no links.

  HP-6   Card order             Manual sortOrder in offer data, then
                                status (Closing soon, Open, Pending legal
                                review, Oversubscribed). Closed or
                                archived offers are hidden.

  HP-7   Already invested?      Cream band with a \"View reports\" button
                                (links to the Reports placeholder in v1).

  HP-8   Footer                 Black footer, SPYRE lockup, the site-wide
                                disclaimer with real broker-dealer and
                                manager entity names, © year, Privacy and
                                Terms links.
  ------------------------------------------------------------------------

**Status pills** --- one style per status, defined once:

  -----------------------------------------------------------------------
  Status                      Pill
  --------------------------- -------------------------------------------
  Open                        Black outline, black dot

  Closing soon                Peach fill, amber outline, gold dot

  Pending legal review        Cream fill, grey text and dot

  Oversubscribed              Grey outline, muted text
  -----------------------------------------------------------------------

A \"New\" badge shows for 21 days after publishedAt unless badge is set
to none in the offer data.

## Offer page

Each offer page (/offerings/{slug}) reads like a magazine feature: every
section makes one point with one graphic, and detail opens in place.
Sections are components rendered from the offer\'s data file; a section
is omitted when its data is absent and it is not Required, and the
chapter bar drops its link.

**Page chrome (every offer page)**

-   OP-1 Header bar identical to the home page, plus an \"← All
    offerings\" crumb.

-   OP-2 Hero on the cream band: eyebrow (deal type · sector · \"Updated
    {date}\"), headline, lede, Express interest button with
    \"Non-binding · Request more information\", and a cover illustration
    on a charcoal panel. Below it, a 4-figure term strip (e.g. round,
    valuation, allocation, minimum); 2 columns below 600 px.

-   OP-3 Chapter bar: pill links to each section, current section
    highlighted while scrolling, and an Express interest button at the
    right. Sticky at the top from 900 px up; scrolls horizontally when
    it overflows.

-   OP-4 Mobile bottom bar below 900 px: fixed, black, offer name and
    \"{minimum} minimum · Non-binding\", gold Express interest button;
    respects the safe-area inset and adds bottom padding to the page.

-   OP-5 Interest band near the end: black band, \"Interested in
    {company}?\", short next-step text, Express interest button.

-   OP-6 Sources (collapsed) and Important information (open) at the
    end, then the footer with \"← Back to all offerings\".

**Content sections** --- in this order; the form-fact IDs map each to
the content model:

  -----------------------------------------------------------------------------
  \#      Section         Must show                           Facts
  ------- --------------- ----------------------------------- -----------------
  OP-7    The problem     One big statistic with a simple     C4, E3
                          pictogram, two short paragraphs,    
                          one \"Read more\"; optional         
                          comparison chart (e.g. Adventris\'  
                          where-each-treatment-acts grid)     

  OP-8    How it works /  3 illustrated steps, an optional    C2, C3, C5, C6
          The company     side-by-side contrast (\"\~64       
                          days\" vs \"On demand\"), one       
                          \"Read more\"                       

  OP-9    Evidence or     3 proof cards, each with a number   D1, D2, D4, D5,
          traction        and a mini-graphic (dots, bars),    C7
                          plus \"what this does and doesn\'t  
                          show\"                              

  OP-10   Valuation       Entry price vs reference rounds as  B5, B6, D3
          (secondaries)   a chart, discount stated            

  OP-11   Team and        Lede naming the round\'s leads and  C8, C9
          backers         prior investors; up to 6 cards with 
                          monogram, name, role, one line      

  OP-12   Potential       Returns calculator (see below) and  E2, F1, F3, F4,
          returns         a comparables table                 F5

  OP-13   Milestones      Horizontal timeline of 4 to 6 dated F2
                          catalysts, value inflection points  
                          highlighted; vertical below 900 px  

  OP-14   Eligibility     Shown when status is Pending legal  B15, G2
                          review or eligibility rules apply:  
                          who can and cannot invest, and why  

  OP-15   Key risks       One-line warning lede, then 5 to 7  G1, B14
                          expandable risks, each with a       
                          labelled Mitigant                   

  OP-16   Deal terms      Term/detail table, stacking on      B1--B16
                          mobile; vehicle layers shown as a   
                          small ownership diagram when there  
                          are two or more                     
  -----------------------------------------------------------------------------

**Returns calculator (OP-12)**

-   Inputs: scenario presets (3 or 4 from data, including a downside),
    an exit-value slider on a log scale, a dilution slider (0--60% in 5%
    steps, default from data), and an investment amount (min = offer
    minimum).

-   Output: illustrative gross multiple, the investment and its gross
    value (\$500K → \$5M gross; the PRD originally said \$4.9M, but the prototype and calc.ts round to \$5M), two comparison bars, and the
    arithmetic in words (\$2B exit ÷ \$141M post-money = 14.2× · after
    30% dilution = 9.9×).

-   Shows a fixed note: illustrative only, before fees, carry and
    expenses, with the offer\'s own fee terms inserted.

-   For secondaries the entry valuation is the block price, not the last
    round. A net-of-fees toggle is a v1.1 option (open question).

**\"Read more\" panels** use native \<details\>/\<summary\> with a +/--
marker, work without JavaScript, and are closed by default. **Content
rules** for all copy are in the Content model section.

## Interest form and lead capture

Every Express interest button opens the same non-binding form, and each
submission is stored in the member\'s customer record and emailed to
Rebecca and Ben. This replaces the prototype\'s copy-and-email fallback.

**Form (IF-1 to IF-6)**

  -----------------------------------------------------------------------
  \#     Field or behaviour  Requirement
  ------ ------------------- --------------------------------------------
  IF-1   Container           Right-side drawer, 460 px wide, on desktop;
                             bottom sheet (max 92% height) below 600 px.
                             Cream header with offer name, \"Express
                             interest\", one-line explainer and a close
                             button. Esc and backdrop click close it;
                             focus is trapped and returns to the trigger.

  IF-2   Full name           Required, max 120 characters, prefilled from
                             the member profile.

  IF-3   Email               Required, valid format, max 160, prefilled
                             from the member profile.

  IF-4   Potential amount    Required, single choice, styled as 4
                             checkbox tiles (2 per row, 1 on phones).
                             Bands come from offer data, default: Under
                             \$500K, \$501K -- \$5M, \$5M -- \$10M, \$10M
                             +.

  IF-5   Questions           Optional textarea, max 600, live counter.

  IF-6   Submit              \"Submit interest\", disabled with
                             \"Sending...\" while in flight. Inline error
                             message above it on validation or network
                             failure. Non-binding notice under the
                             button.
  -----------------------------------------------------------------------

**After submit (IF-7 to IF-10)**

-   IF-7 Thank-you state with a gold tick, the date and band received,
    and an \"Update my response\" button that reopens the prefilled
    form.

-   IF-8 Every Express interest button on that page then reads
    \"Interest shared ✓\" in gold, including after reload and on other
    devices.

-   IF-9 One submission per member per offer. An update overwrites the
    record and keeps a history row.

-   IF-10 If the API fails after one retry, the form shows the details
    as copyable text and the real investor-relations email, and logs the
    failure.

**Delivery (IF-11 to IF-14)**

-   IF-11 The server validates input, stores the interest record (member
    ID, offer slug, name, email, band, questions, submitted and updated
    timestamps, user agent) in the customer-record database, and logs an
    interest_submitted event.

-   IF-12 No CRM integration in v1. The database is the system of record
    and the source for the future Spyre dashboard; a CRM sync can be
    added later.

-   IF-13 Sends a notification email to Rebecca and Ben (addresses held
    in an environment setting, so recipients can change without a code
    change) and a confirmation email to the member.

-   IF-14 Admins can export all interest for an offer as CSV from a
    protected admin route.

Spam and abuse controls: sign-in is already required; add rate limiting
(5 submissions per member per hour) and server-side length checks. Do
not add a CAPTCHA for signed-in members.

## Member engagement tracking

Every signed-in visit to an offer page writes events to the member\'s
customer record, so Spyre can later see which kinds of offers each
member engages with and decide what to share with them. The data lives
in Spyre\'s own Postgres database (not a CRM) and is shaped for a future
Spyre dashboard; the dashboard itself is not in v1.

**Events to capture (ET-1)**

  -------------------------------------------------------------------------
  Event                Captured when          Properties
  -------------------- ---------------------- -----------------------------
  offer_view_start     Offer page loads       offer slug, referrer (home
                                              card, direct link, email),
                                              device type

  offer_view_end       Page hidden or left    active time on page (seconds
                                              the tab was visible and the
                                              member interacted in the last
                                              30 s), max scroll depth %

  section_view         A section is at least  section id, cumulative
                       50% visible for 3 s    seconds visible

  read_more_open       A \"Read more\" panel  panel id, section id
                       or risk item is opened 

  calculator_use       Calculator input       preset chosen, exit value,
                       changes (debounced 1   dilution, investment amount,
                       s)                     resulting multiple

  chart_interaction    Hover or tap on an     chart id
                       interactive chart or   
                       timeline               

  source_open          Sources list opened or source id
                       a source link clicked  

  cta_click            Any Express interest   button location (hero,
                       button                 chapter bar, mobile bar,
                                              interest band)

  interest_submitted / Form saved             amount band, has questions
  interest_updated                            (yes/no)

  document_open        A deal document link   document label
                       is clicked             
  -------------------------------------------------------------------------

**Customer record (ET-2)** --- three tables:

-   members: member ID, name, email, firm, invited by, invite date,
    accreditation status.

-   events: one row per event above, with member ID, offer slug, session
    ID, timestamp and a JSON properties column.

-   member_offer_summary: one row per member and offer, refreshed on
    each event: visits, total active time, sections viewed, Read-more
    opens, calculator sessions and the largest amount tried, interest
    band, last visit. This is what the dashboard reads.

Each offer\'s data file also carries tags for matching (sector, stage,
deal type, ticket size, geography, risk level), so the dashboard can
roll a member\'s engagement up to offer types.

**Rules (ET-3)**

-   Track signed-in members only; no third-party trackers. Staff visits
    are flagged and excluded from summaries.

-   Events are sent in batches and with sendBeacon on page exit, so
    tracking never slows the page or blocks the reader.

-   The privacy notice tells members that their activity on offer pages
    is recorded and used to tailor which offers Spyre shares with them
    (counsel to confirm wording †).

-   Raw events are kept for the retention period counsel sets; summaries
    are kept for the life of the membership.

## Design system

The look is Spyre\'s member mockup: black bars, warm cream bands, white
body, gold for labels and accents, Inter bold headlines, square edges.
Voice is quiet, confident, plain, figures first. All values below come
from the current prototype CSS and become design tokens (CSS custom
properties) in one file.

**Colour tokens** (light / dark, via light-dark() and a data-theme
override)

  ----------------------------------------------------------------------------
  Token           Light     Dark      Use
  --------------- --------- --------- ----------------------------------------
  \--bg           #ffffff   #141210   Page body

  \--ink          #0d0d0d   #f4ede4   Text

  \--mute         #5b5650   #b8ada0   Secondary text, captions

  \--cream        #fdf6ee   #1c1814   Hero, alternating bands, form header

  \--line         #e9dfd1   #332c25   Borders, rules, empty bars

  \--card         #ffffff   #181512   Cards

  \--gold         #9a6b2c   #d9b47a   Labels, accents, link underlines

  \--gold-light   #d9b47a   #d9b47a   Gold on black (logo, nav underline, CTAs
                                      on dark)

  \--gold-deep    #b8894a   #b8894a   Chart highlights, logo shade

  \--black        #0a0a0a   #0a0a0a   Header, footer, primary buttons,
                                      interest band

  \--peach        #f7e6d0   #3a2c1c   Closing soon pill

  \--charcoal     #151310   #151310   Illustration panels
  ----------------------------------------------------------------------------

**Type:** Inter 400/500/600/700, self-hosted. Body 16/1.6. H1 34--52 px
fluid, H2 30--44 px, H3 22 px, all 700 with −0.02em tracking and
balanced wrapping. Eyebrows 12.5 px, 0.14em tracking, uppercase, gold.
Big statistics 64--112 px, gold. Tabular figures for all numbers.

**Shape and spacing:** corners 2--3 px (pills fully round), 1 px
borders, content max 1120--1180 px, side padding max(5vw, 16px), band
padding 40--88 px fluid.

**Components to build once:** Header, Footer, Hero, TermStrip,
ChapterBar, Band (white/cream/black), SectionHeading (eyebrow + H2 +
lede), ReadMore, BigStat, Pictogram, StepCard, ContrastPair, ProofCard,
HBar, TeamCard, Calculator, ComparablesTable, Timeline, RiskItem,
TermsTable, OwnershipDiagram, OfferCard, StatusPill, CTAButton,
InterestDrawer, MobileBar, SourcesList, Disclaimer.

**Illustrations:** each offer has one SVG cover in charcoal, cream and
gold, used at 2.4:1 on the card and roughly 1.1:1 on the hero. They ship
as SVG files or components per offer, not generated at runtime. Gentle
motion (e.g. a pulse) is allowed and must stop under
prefers-reduced-motion.

**Responsive breakpoints:** 900 px (sticky chapter bar on / mobile bar
off), 760 px (two-column spreads stack), 720 px (home grid 1-up), 600 px
(tables stack into label/value rows, form becomes a bottom sheet), 520
px (hide VANTAGE CLUB wordmark).

**Accessibility (WCAG 2.2 AA):** 44 px minimum touch targets; visible
focus ring (3 px gold); every illustration has a text alternative or
aria-hidden with the same fact in text; charts expose their numbers as
text; the calculator announces results via aria-live; colour is never
the only signal; contrast checked for gold text on cream and white.

## Content model

Each offer is one YAML (or MDX-frontmatter) file in
content/offers/{slug}.yaml, validated at build time against a schema
derived from the 55-fact Standard form in the [Offer Publishing
Form](https://claude.ai/artifact/TnXAJT49bDHqBRymeBRKWB). A build fails
if a Required fact is empty and the offer is not marked draft. Every
fact carries its value, its source tag and, for researched facts, a
source reference.

**Form groups and where they land**

  ------------------------------------------------------------------------
  Group          Facts                                 Feeds
  -------------- ------------------------------------- -------------------
  A. Listing and A1--A8: name, website, sector,        Home card, hero
  home card      status, card pitch, card figures,     label
                 cover, last updated                   

  B. Deal terms  B1--B17: deal type, round, security,  Hero, term strip,
  and structure  price, valuation, reference           terms table,
                 valuation, allocation, vehicle        calculator,
                 layers, sponsor, fees, minimum,       ownership diagram
                 capital call, deadline, transfer      
                 approvals, eligibility, Spyre         
                 vehicle, documents                    

  C. The company C1--C9: founded/HQ, what it does,     Problem, How it
                 product, problem, how it works,       works, Team
                 business model, customers, team,      
                 backers                               

  D. Evidence    D1--D5: traction metrics, proof       Evidence, Valuation
  and traction   points, funding history, financials,  chart
                 growth targets                        

  E. Market and  E1--E3: market context, comparables,  Problem, Returns
  comparables    competitors                           table, Risks

  F. Liquidity   F1--F5: exit paths, milestones,       Returns, Milestones
  and returns    return scenarios, dilution, lock-up   

  G. Risks and   G1--G5: risks and mitigants,          Risks, Eligibility,
  compliance     regulatory issues, publishing         Disclaimer, Sources
                 constraints, disclaimer entities,     
                 sources                               

  H. Page        H1--H3: interest routing, amount      Interest form,
  operations     bands, sharing                        access control
  ------------------------------------------------------------------------

**Schema sketch** (TypeScript with Zod; the full schema is the first
build task)

const Source =
z.enum(\[\'provided\',\'researched\',\'drafted\',\'missing\',\'na\'\]);\
const Fact = \<T extends z.ZodTypeAny\>(v: T) =\> z.object({\
value: v.optional(), source: Source, ref: z.string().optional() //
source id for researched facts\
});\
\
export const Offer = z.object({\
slug: z.string(), draft: z.boolean().default(true), sortOrder:
z.number().optional(),\
publishedAt: z.string().date().optional(), lastUpdated:
z.string().date(),\
listing: z.object({ name: Fact(z.string()), website:
Fact(z.string().url()), sector: Fact(z.string()),\
status:
z.enum(\[\'open\',\'closing_soon\',\'pending_legal_review\',\'oversubscribed\',\'closed\'\]),\
cardPitch: Fact(z.string().max(320)), cardFigures:
z.array(z.object({label:z.string(), value:z.string()})).min(3).max(4), // four standard figures from Dec 20, 2026\
cover: z.string() /\* path to SVG component \*/ }),\
hero: z.object({ eyebrow: z.string(), headline: z.string(), lede:
z.string(),\
termStrip: z.array(z.object({label:z.string(),
value:z.string()})).length(4) }),\
terms: z.object({ dealType: Fact(z.string()), round: Fact(z.string()),
security: Fact(z.string()),\
pricePerShare: Fact(z.number()), entryValuationUsd: Fact(z.number()),
referenceValuation: Fact(z.string()),\
allocationUsd: Fact(z.number()), vehicleLayers: z.array(z.object({ name:
z.string(), jurisdiction: z.string(), manager: z.string() })),\
sponsor: Fact(z.string()), fees: Fact(z.string()), minimumUsd:
Fact(z.number()), capitalCall: Fact(z.string()),\
deadline: Fact(z.string().date()), transferApprovals: Fact(z.string()),
eligibility: Fact(z.string()),\
spyreVehicle: Fact(z.string()), documents: z.array(z.object({ label:
z.string(), url: z.string() })).optional() }),\
sections: z.object({ problem, howItWorks, evidence, valuation, team,
returns, milestones, eligibility, risks }),\
calculator: z.object({ presets: z.array(z.object({ label: z.string(),
exitUsd: z.number() })).min(3).max(4),\
defaultDilution: z.number().min(0).max(0.6) }),\
interest: z.object({ bands: z.array(z.string()).default(DEFAULT_BANDS),
routeTo: z.string().email() }),\
compliance: z.object({ publishingConstraints: Fact(z.string()),
regulatory: Fact(z.string()),\
disclaimerEntities: z.object({ sponsor: z.string(), brokerDealer:
z.string(), manager: z.string() }) }),\
sources: z.array(z.object({ id: z.string(), text: z.string(), url:
z.string().url().optional() }))\
});

**Content rules** (enforced in review; some by lint):

1.  Never invent figures, names or terms. Unknown values render as
    \[TBD\] and the build lists them; a non-draft offer may not contain
    \[TBD\] in a Required fact.

2.  Label sponsor and management claims as theirs (\"per the sponsor\",
    \"management\'s base case\"); company targets are called targets.

3.  Write in Spyre\'s voice, never first person; no hype (\"next
    Nvidia\", \"Black Friday deal\").

4.  Every number on the page is dated or attributable, and every
    researched fact has an entry in sources.

5.  Returns are shown gross with fees named beside them; illustrative
    returns are never called forecasts.

6.  Short sentences, plain words, explain every technical term once in a
    \"Read more\".

**Publish-readiness report.** A script (npm run report {slug}) prints
the counts of Provided, Researched, Drafted, Missing and Not applicable
facts, lists Required facts still missing, and outputs the All-facts
table in the same shape as the Reports tab, so the existing form and
reports stay the source of truth for the team.

## Technical architecture

Recommended build: an Astro + TypeScript site that renders offer pages
statically from data files, with a few server endpoints for sign-in,
interest capture and admin export, deployed on Vercel. The choices below
are recommendations for Claude Code to start from; the ones marked †
need Spyre\'s confirmation (see Open questions).

  ------------------------------------------------------------------------
  Layer              Choice                   Why
  ------------------ ------------------------ ----------------------------
  Framework          Astro 5, TypeScript      Static-first pages, typed
                     strict, content          content with Zod, small JS
                     collections              islands for the calculator
                                              and form

  Interactivity      Vanilla TS islands (no   Prototype logic ports
                     React needed)            directly; keeps pages light

  Styling            Plain CSS with tokens    Matches the prototype; no
                     file + component-scoped  utility framework to learn
                     styles                   

  Hosting †          Vercel, hybrid output    Preview deploys per pull
                     (static pages +          request for review
                     serverless routes)       

  Auth †             Clerk, invite-only,      Members-only site, no
                     email magic link; Spyre  passwords to manage
                     staff role               

  Database †         Postgres (Neon or        Customer records: members,
                     Supabase) via Drizzle    interest, engagement events
                     ORM                      and per-offer summaries for
                                              the future dashboard

  Email †            Postmark or Resend       Interest notifications to
                                              Rebecca and Ben, and member
                                              confirmation

  CRM                None in v1; the database A CRM sync can be added
                     is the system of record  later from the same tables

  Engagement         First-party event        Engagement must land in each
  tracking           tracking written to      member\'s customer record,
                     Postgres via /api/events which a third-party
                                              analytics tool would not do

  Tests              Vitest (schema,          Protects layout and legal
                     calculator math),        text
                     Playwright (flows),      
                     axe-core (a11y), visual  
                     snapshots                

  CI                 GitHub Actions:          Blocks a broken or
                     typecheck, lint, schema  incomplete offer from
                     validation, tests,       shipping
                     Lighthouse CI            
  ------------------------------------------------------------------------

**Routes**

  -------------------------------------------------------------------------
  Route                          Type                  Access
  ------------------------------ --------------------- --------------------
  /sign-in                       Page                  Public

  /offerings                     Static page           Member

  /offerings/\[slug\]            Static page per       Member; drafts
                                 non-draft offer       visible to staff
                                                       only

  /api/interest (POST, GET own)  Server                Member

  /admin/interest/\[slug\].csv   Server                Staff

  /investments, /reports,        Placeholder pages     Member
  /account                                             
  -------------------------------------------------------------------------

Middleware checks the session on every route except /sign-in and static
assets; unauthenticated requests redirect to sign-in with a return URL.

**Repository layout**

spyre-vantage/\
├─ CLAUDE.md \# build rules, content rules, publish steps\
├─ content/\
│ ├─ site.yaml \# benefits copy, disclaimer entities, IR email\
│ └─ offers/ \# adventris.yaml, moonshot-ai.yaml, etched.yaml, \...\
├─ src/\
│ ├─ content.config.ts \# Zod schema (Offer)\
│ ├─ styles/tokens.css\
│ ├─ components/ \# Header, Hero, Calculator, InterestDrawer, \...\
│ ├─ covers/ \# one SVG cover component per offer\
│ ├─ layouts/Base.astro\
│ ├─ pages/ \# offerings/index.astro, offerings/\[slug\].astro, api/\
│ ├─ lib/ \# calc.ts, track.ts, email.ts, db.ts\
│ └─ middleware.ts \# auth gate\
├─ scripts/report.ts \# publish-readiness report\
├─ reference/ \# the five prototype HTML files, read-only\
└─ tests/

**Performance budget:** offer page under 150 KB of JS+CSS gzipped
excluding fonts, LCP under 2.5 s on mid-range mobile, no layout shift
from the sticky bars or drawer.

## Compliance, security and legal

The site markets private securities, so access control, disclaimers and
records are product requirements, not polish. Counsel must approve the
items marked † before launch.

**Access and solicitation**

-   CS-1 No offer content is reachable without sign-in: no public pages,
    noindex, nofollow on every route, no Open Graph previews of offer
    content.

-   CS-2 Members are invited by Spyre staff; an invite records that
    Spyre has a reasonable belief the member is an accredited investor
    (and, if required, the verification date) †.

-   CS-3 Per-offer visibility (fact H3): all members, an invited list,
    or staff only. Pending legal review offers are staff-only by default
    †.

    **Restricted deals (approved list), decided Dec 8, 2026.** With open
    sign-in, anyone who confirms an email can see the site. A deal whose
    sponsor restricts who may see it uses H3 `invited` and needs a
    second level of permission:

    -   Spyre staff keep an approved list per restricted offer (email
        addresses). Adding someone who has not signed in yet is allowed;
        the approval applies once they confirm that address.
    -   Approved viewers see the full card and page as normal.
    -   Everyone else sees a restricted card on the home page (company
        name, sector and a "Restricted: request access" label, with no
        terms or figures) and, at the page URL, a short page with a
        "Request access" button instead of the offer. The text on both
        is for Spyre and the sponsor to approve. Option for the sponsor:
        hide the card entirely from people not on the list.
    -   A request records the member, the offer and the time, emails
        Spyre staff, and appears on a staff page where staff approve or
        decline. Approving adds the member to the list and emails them a
        link to the offer.
    -   Staff can remove someone from the list at any time; access ends
        on their next page load. Every addition, removal, request and
        decision is kept in the audit log.
    -   The rule is enforced on the server and in the database (row-level
        security), never only by hiding things on the page: a member not
        on the list cannot load the page, its interest form, its events
        or its exports.
    -   Engagement tracking and interest work as for any other offer, for
        approved viewers only.
    -   Not built yet; needed before the first restricted deal is
        published. Etched's sponsor lifted its restrictions (Dec 8), so
        Etched is visible to all members.

-   CS-4 Eligibility gates (fact B15/G2): when an offer has jurisdiction
    or person-type restrictions (e.g. US outbound-investment rules for a
    Chinese AI company), the page shows the Eligibility section and the
    interest form asks the member to confirm eligibility before
    submitting †.

**Disclaimers**

-   CS-5 The Important information block renders on every offer page
    from a template with the sponsor, broker-dealer and manager entity
    names filled in (fact G4); the build fails while any name is a
    placeholder.

-   CS-6 The home footer carries the site-wide disclaimer; the interest
    form carries the non-binding notice.

-   CS-7 Legal text is versioned in content/site.yaml; each interest
    record stores the disclaimer version shown.

**Data protection and security**

-   CS-8 HTTPS only, HSTS, strict CSP (self-hosted fonts and scripts),
    secure same-site cookies.

-   CS-9 Interest data is visible only to the submitting member and
    Spyre staff. Admin export is staff-only and logged.

-   CS-10 Secrets (CRM, email, DB, auth keys) live in the host\'s
    environment settings, never in the repo.

-   CS-11 Keep an audit log of page views per member and offer, interest
    submissions and updates, and admin exports; retention period set by
    counsel †.

-   CS-12 Privacy notice and terms pages exist before launch †, and the
    privacy notice discloses engagement tracking (see Member engagement
    tracking).

**Content compliance**

-   CS-13 Do not publish an offer whose publishing constraints (fact G3)
    bar it; the schema requires G3 to be answered.

-   CS-14 Forward-looking figures are labelled as targets or
    illustrative; illustrative returns state that fees, carry and
    expenses are excluded.

-   CS-15 Any change to terms, status or risks on a live offer updates
    lastUpdated and is reviewed by Spyre before deploy (pull-request
    approval).

## Publishing workflow and Claude Code handoff

A new offer goes live through a pull request: Claude Code writes the
data file and cover from the deal materials, the readiness report shows
what is missing, and a Spyre reviewer approves the preview before merge.
This ports the current spyre-offer-page skill into the repo.

1.  **Check before building.** Read every material. Stop and flag if an
    NDA bars showing the deal (G3), investment rules may restrict who
    can invest (G2; search current rules), or the materials say the deal
    is not ready. If Spyre still wants a page, set status
    pending_legal_review and fill the Eligibility section.

2.  **Map the facts.** Fill all 55 facts in content/offers/{slug}.yaml,
    tagging each Provided, Researched, Drafted, Missing or Not
    applicable.

3.  **Research the gaps.** Company background, team, funding history,
    traction, comparables, competitors, market context, exit timing.
    Cite every researched fact in sources; flag figures that conflict
    with Spyre\'s materials.

4.  **Draft copy and cover.** Write headlines, lede, card pitch,
    Read-more text and risks under the content rules; add an SVG cover
    in src/covers/.

5.  **Run checks.** npm run report {slug} plus the CI suite. Open a pull
    request whose description is the readiness report: counts, missing
    Required facts, conflicts and legal flags.

6.  **Review.** Spyre checks the preview deploy and the report, resolves
    \[TBD\]s, and approves. Merge sets draft: false and publishedAt,
    which adds the home card and \"New\" badge automatically.

7.  **Update the form.** Add the offer\'s report to the Offer Publishing
    Form until the repo report fully replaces it.

**CLAUDE.md for the repo must contain:** the content rules above; the
55-fact list with Required flags; the section-to-fact map; the design
tokens and the rule to reuse components rather than write page-specific
CSS; the instruction never to invent figures; the commands for dev,
test, report and preview; and the rule that legal text changes need
counsel sign-off.

**Migration of existing offers**

  -----------------------------------------------------------------------
  Offer                Source for          Notes
                       migration           
  -------------------- ------------------- ------------------------------
  Adventris            Prototype page +    First to port; becomes the
                       Adventris report    reference test fixture
                       tab + SPV memo in   
                       this Project        

  Moonshot AI          Prototype page +    Stays pending_legal_review,
                       report tab          staff-only, until counsel
                                           clears eligibility

  Etched               Prototype page +    Hard window; needs sponsor
                       report tab          name, minimum and wire date

  Project Lights       Home card only      Card only (page: false) until
                                           materials arrive

  Vertical             Home card only      Card only (page: false) until
  Semiconductor                            materials arrive
  -----------------------------------------------------------------------

The prototype HTML files go into reference/ so Claude Code can compare
layout and behaviour side by side; visual snapshot tests of the ported
Adventris page should match the prototype at 1280 px and 390 px within
tolerance.

**Prototype pages to copy into reference/:**

-   Home: <https://claude.ai/artifact/WTjRW34Suu8CFc6FdNH8LZ>

-   Adventris: <https://claude.ai/artifact/JUKgiysGn2PUcekRzV52zY>

-   Moonshot AI: <https://claude.ai/artifact/XTxeeWigex37pQcJoECWjm>

-   Etched: <https://claude.ai/artifact/9CtHsyAmMrqBYVJJbUYYes>

-   Offer Publishing Form (55 facts and per-offer reports):
    <https://claude.ai/artifact/TnXAJT49bDHqBRymeBRKWB>

These pages need a signed-in claude.ai account to open. If Claude Code
can\'t read them, save each page\'s HTML into reference/ by hand.

## Milestones, acceptance criteria and open questions

The build runs in five phases, each ending in a reviewable preview
deploy; dates are set once the open questions below are answered.

1.  **Foundation.** Repo, CLAUDE.md, tokens, Base layout, Header,
    Footer, CI. Exit: empty pages deploy to preview with the correct
    chrome in light and dark.

2.  **Content model and home.** Zod schema for all 55 facts, site.yaml,
    home page with cards from data, readiness report script. Exit: build
    fails on a missing Required fact; home matches the prototype.

3.  **Offer page.** All section components, calculator, chapter bar,
    mobile bar; Adventris migrated. Exit: Adventris matches the
    prototype at 1280 px and 390 px and passes axe with no serious
    issues.

4.  **Sign-in and interest.** Auth gate, interest API, customer-record
    database, engagement tracking, emails, admin CSV. Exit: an invited
    test member can sign in, submit, update, and see \"Interest shared
    ✓\" on a second device; Rebecca and Ben receive the email within 60
    seconds, and the visit\'s events and summary row appear in the
    database.

5.  **Migrate and launch.** Moonshot AI and Etched migrated, Lights and
    Vertical cards, legal text approved, real logo, domain. Exit: every
    acceptance criterion below passes.

**Acceptance criteria for launch**

-   [ ] No route except sign-in is reachable without a session; all
    routes are noindex.

-   [ ] Each migrated offer renders every section the prototype has,
    with identical figures.

-   [ ] Every Express interest button (hero, chapter bar, mobile bar,
    interest band) opens the same form, which stays reachable at every
    scroll position on desktop and mobile.

-   [ ] A submission reaches the database, Rebecca\'s and Ben\'s inboxes
    and the member\'s confirmation; failure shows the copyable fallback
    with a real contact email.

-   [ ] Calculator results match calc.ts unit tests for each offer\'s
    presets.

-   [ ] No placeholder (\[TBD\], \[Broker-dealer\], \[Manager entity\],
    \[Investor relations email\], \[date\]) appears on a non-draft page.

-   [ ] Lighthouse mobile: accessibility 95+, performance 90+, on home
    and each offer page.

-   [ ] Adding a new offer needs only a YAML file and a cover SVG,
    proven by a dry run with a dummy offer.

-   [ ] A test member\'s visit produces the expected events (view,
    sections, Read-more opens, calculator use, CTA click) and an updated
    member-offer summary row; staff visits are excluded.

**Open questions for Spyre**

-   [ ] Domain: to be determined. Not a blocker for the build; Claude
    Code builds and reviews on preview URLs, and the domain is attached
    before launch.

-   [ ] Rebecca\'s and Ben\'s email addresses for interest notifications
    (set as an environment setting, not in the code).

-   [ ] Auth provider and how members are invited; is accreditation
    verification stored here or elsewhere?

-   [ ] Broker-dealer and manager entity names for the disclaimers, and
    counsel\'s sign-off on all legal text, including the privacy wording
    for engagement tracking.

-   [ ] Should the calculator offer a net-of-fees view in v1?

-   [ ] Data-retention period for interest records and engagement
    events.

-   [ ] Who on the Spyre team approves offer pull requests, and do they
    want a CMS later instead of editing YAML?

-   [ ] Scope and timing for My investments, Reports and the Spyre
    engagement dashboard.

**Decided:** no CRM in v1 (the customer-record database is the system of
record); interest emails go to Rebecca and Ben; the real SPYRE logo
files will be added to the repo in Claude Code.
