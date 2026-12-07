// @ts-check
import { defineConfig } from 'astro/config';

// Phase 1–3 build: fully static, with stand-ins for sign-in, database and email.
// Phase 4 adds the host adapter (Vercel is the PRD's recommendation) and server routes.
export default defineConfig({
  site: 'https://vantage.example.invalid',
  output: 'static',
  trailingSlash: 'ignore',
  redirects: { '/': '/offerings' },
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'auto' },
  server: { host: true },
});
