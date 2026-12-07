# Hand-off: Spyre Vantage Club offer site

*Written Dec 7, 2026 at the end of the first build session, to carry the work into a new Claude Code session attached to `licbenbilbro/spyre-vantage`.*

## For the new session: start here

1. Restore the history from the bundle (uploaded with this note) into the repo and push it:

   ```bash
   git fetch /path/to/spyre-vantage.bundle main:main
   git checkout main
   git push -u origin main
   ```

   If the repo already has a commit (for example a README GitHub created), fetch the bundle into a branch such as `import` and merge it, rather than force-pushing over someone's work. Ask Ben first.

2. Install and check that everything still passes:

   ```bash
   npm ci
   npm run report -- --strict && npm test && npm run build && npm run test:e2e
   ```

   Chromium and Playwright come preinstalled in cloud sessions. Don't run `playwright install` there. CI (`.github/workflows/ci.yml`) installs its own copy.

3. Read `CLAUDE.md` (working rules) and the **Build status, decisions and next steps** section at the top of `docs/PRD.md`. That section is the living record: update it at the end of each working session and re-export `docs/PRD.docx` with `pandoc docs/PRD.md -o docs/PRD.docx --resource-path=docs`.

## What the project is

A members-only website where Spyre presents private investment offers to family-office investors: a home page previewing every offer (`/offerings`), and one interactive long-read page per offer. The full specification is `docs/PRD.md`, converted from Ben's PRD (Dec 6, 2026). The original prototypes are in `reference/` and are the visual reference.

People: **Ben** (product owner, working with Claude) and **Rebecca**. Both can see all prototypes for now, and both will receive interest notification emails in Phase 4.

## What Ben asked for and decided (first session)

- Build the site and move toward publishing. Phases 1–3 first, then review.
- **Logo:** supplied as a stacked lockup (`brand/spyre-vantage-club-stacked-source.png`). It can also be arranged horizontally with the icon on the left. Use a stand-in until the master files arrive. The stand-in is `src/components/Logo.astro`.
- **Hosting, sign-in, database and email:** use stand-ins for now and talk the choices through.
- **Adventris:** "No logo yet for the Adventris PRD — just mock something but capture in the PRD that we need to revisit." Claude read "logo" as **memo**: the Adventris SPV memo hasn't arrived, so the page uses the prototype's figures, unverified. This is flagged in the PRD, and Ben has not corrected the reading.
- **The PRD is a living document:** keep recording the latest work and next steps in it.
- **Defaults Claude proposed, with no objection from Ben:**
  - The home page is at `/offerings` and `/` redirects there.
  - Stand-ins stay until Phase 4.
  - Notification emails and the broker-dealer, manager and IR names stay as placeholders.

## Where the build is

| Phase | Status |
| --- | --- |
| 1. Foundation | Done: Astro 5.18 (pinned per PRD), TypeScript strict, tokens, layout, header, footer, noindex, CLAUDE.md, CI file |
| 2. Content model and home | Done: zod schema for the 55 facts (A1–H3), `content/site.yaml`, one YAML per offer, home cards, `npm run report` readiness report; the build fails on a published offer with missing Required facts or placeholders |
| 3. Offer page | Done: every section component, returns calculator, sticky chapter bar, mobile interest bar, interest drawer, Sources and disclaimer; Adventris migrated |
| 4. Sign-in and interest | Not started: needs hosting and accounts |
| 5. Migrate and launch | Not started: Moonshot AI and Etched full pages, Lights and Vertical, legal text, real logo, domain |

Tests:
- 12 unit tests: schema, readiness counts (Adventris 38 / 0 / 5 / 9 / 3, matching the Publishing Form), and calculator maths ($2B at 30% dilution gives 9.9×; $500K → $5M gross).
- 20 Playwright end-to-end tests at desktop and Pixel 7 sizes: home cards, calculator presets, interest submit, thanks, "Interest shared ✓" on every button, persistence after reload, the failure fallback with `?interestFail=1`, the sticky chapter bar, the mobile bar, Read more without JavaScript, and axe (no serious issues).

All of them pass.

Comparison with the prototype (`npm run compare adventris`, with `npm run preview` running): 6.9% of pixels differ at 1280 px and 13.4% at 390 px. Most of that is font fallback in the offline prototype.

### Offers

| Offer | State |
| --- | --- |
| Adventris | Full page, **draft** (staff only). Missing A2, B3, B6, B13, C6, H1, plus the broker-dealer and manager names. Figures come from the prototype and are not yet checked against the memo. |
| Etched | Published, home card only ("Offer page coming soon"); its full page migrates in Phase 5. |
| Moonshot AI | Published card, **staff-only** (H3) while pending legal review. |
| Project Lights, Vertical Semiconductor | Card-only **drafts**: their last-updated date (A8) is unknown. |

### Stand-ins, all marked STAND-IN in the code

- **Sign-in:** `src/lib/session.ts`. `STUB_ROLE=staff` (the default) shows drafts with a banner; `npm run build:member` builds the member view. The fictional member is "Alex Morgan".
- **Interest submissions:** `src/scripts/interest-client.ts` saves them to localStorage only.
- **Tracking:** `src/scripts/track.ts` sends events to `window.__vcEvents`.
- **Logo:** `src/components/Logo.astro`.
- **Hosting:** none yet. Local preview only, with robots.txt disallowing everything.

### Changes from the prototype (recorded in the PRD)

- Light-mode `--gold` darkened from #9a6b2c to #8a5f24, and the grey journey bars from #8a8278 to #6f685f, so text meets 4.5:1 contrast.
- Interest-amount options use round indicators because they are single choice.
- Section headings scroll clear of the sticky chapter bar.
- The PRD's calculator example was corrected from \$4.9M to \$5M, the prototype's figure.

## Next steps

1. **GitHub:** push this history to `licbenbilbro/spyre-vantage` and confirm CI passes. The first session could not attach the repo because Ben's GitHub account was not linked to Claude Code (the GitHub plugin alone does not do it).
2. **Hosting** (to talk through with Ben): the site is members-only, so Phase 4 needs a host that checks sign-in before serving pages, plus server functions for the interest API.
   - Claude's default recommendation: **Vercel**, with Supabase (invite-only magic-link sign-in and Postgres) and Resend (email).
   - Alternative: **Cloudflare**, using Cloudflare Access to gate the whole site with email one-time codes. Simpler, less branded.
   - Open questions for Ben:
     - Does Spyre already use a cloud provider?
     - Who owns and pays for the accounts?
     - Any compliance rules on where investor data lives or how long it is kept?
3. **Phase 4 build:**
   - switch Astro from static output to server output with an adapter;
   - auth middleware;
   - interest API and database;
   - notification emails to Rebecca and Ben (addresses in environment settings, never in code);
   - tracking endpoint;
   - admin CSV.
4. **Still needed from Spyre:**
   - Rebecca's and Ben's notification emails;
   - broker-dealer and manager entity names, and the investor-relations email;
   - the Adventris SPV memo;
   - logo master SVGs (stacked and horizontal);
   - counsel's sign-off on all legal text.

## Notes

- **Commit author:** the first three commits are authored as "Spyre Vantage build <build@example.invalid>". Ben may want them re-authored before they're shared widely, but that is optional.
- **Generated folders:** `compare-output/`, `dist/`, `dist-member/` and `test-results/` are git-ignored and can be regenerated.
