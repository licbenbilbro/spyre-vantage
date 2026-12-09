// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';

// Local development reads .env (never committed). On Vercel the settings come from the
// project's environment variables instead.
try {
  process.loadEnvFile();
} catch {
  /* no .env file */
}

// Phase 4: every page is rendered per request behind the sign-in gate (src/middleware.ts).
// On Vercel (which sets VERCEL=1 during its build) the Vercel adapter is used; everywhere
// else, including CI and the end-to-end tests, a standalone Node server in dist/server.
const onVercel = !!process.env.VERCEL;

// Hosts whose Host / X-Forwarded-* headers Astro may trust. Without this, Astro sees every
// request as http://localhost and its cross-site POST check (checkOrigin) refuses real forms.
/** @type {{ protocol?: string; hostname?: string; port?: string }[]} */
const allowedDomains = onVercel
  ? [
      ...(process.env.SITE_URL ? [{ protocol: 'https', hostname: new URL(process.env.SITE_URL).hostname }] : []),
      { protocol: 'https', hostname: '*.vercel.app' },
      // Share domains (SHARE_HOSTS, "host=slug" pairs).
      ...(process.env.SHARE_HOSTS ?? '').split(',').map((p) => p.split('=')[0]?.trim()).filter(Boolean).map((hostname) => ({ protocol: 'https', hostname })),
    ]
  : [{ hostname: 'localhost' }, { hostname: '127.0.0.1' }];

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://vantage.example.invalid',
  output: 'server',
  adapter: onVercel ? vercel() : node({ mode: 'standalone' }),
  trailingSlash: 'ignore',
  // No static redirect for "/": Vercel would apply it before the middleware, and a share domain
  // (SHARE_HOSTS) must serve its offer at "/". src/pages/index.astro redirects instead.
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'auto' },
  server: { host: true },
  security: { checkOrigin: true, allowedDomains },
  // CS-8: the content security policy allows only same-origin script files, so never inline small scripts.
  vite: { build: { assetsInlineLimit: 0 } },
});
