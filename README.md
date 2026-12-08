# Spyre Vantage Club offer site

Members-only offer site for Spyre Vantage Club. Astro 5, rendered per request behind invite-only sign-in (Supabase), deployed on Vercel. Content lives in YAML under `content/`.

```bash
npm ci
npm run dev            # http://localhost:4321/offerings (stand-in sign-in, no accounts needed)
npm run report         # what each offer still needs
npm test && npm run build && npm run test:e2e
```

- Specification, status and next steps: [docs/PRD.md](docs/PRD.md) (Word copy: docs/PRD.docx)
- Working rules for Claude Code and contributors: [CLAUDE.md](CLAUDE.md)
- Adding an offer: copy an existing file in `content/offers/`, keep `draft: true`, fill the facts, run `npm run report <slug>`, then add a cover with `npm run covers` or an SVG in `src/covers/`.

Connecting the real services (Supabase, Vercel, Resend): [docs/phase-4-setup.md](docs/phase-4-setup.md). Without them, development and tests use a local stand-in: a fictional member and in-memory data.
