import { defineConfig, devices } from '@playwright/test';
// Runs against the built staff preview (npm run build first; CI does).
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4329', trace: 'off' },
  webServer: { command: 'npx astro preview --port 4329', url: 'http://localhost:4329/offerings/', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
