import { defineConfig, devices } from '@playwright/test';
// Runs against the built Node server (npm run build first; CI does) with the local stand-in
// back end: a fictional member and in-memory data. Supabase settings are blanked so a local
// .env can never point the tests at a real database.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4329', trace: 'off' },
  webServer: {
    command: 'node dist/server/entry.mjs',
    url: 'http://localhost:4329/sign-in',
    reuseExistingServer: !process.env.CI,
    env: { HOST: '127.0.0.1', PORT: '4329', VANTAGE_STANDIN: '1', SUPABASE_URL: '', SUPABASE_ANON_KEY: '', RESEND_API_KEY: '', SHARE_LINKS: 'etched:e2e-share-token-0123456789', SHARE_HOSTS: 'share.localhost=etched' },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
