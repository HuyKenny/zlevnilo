import { defineConfig } from '@playwright/test';
const chromium = { executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] };
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 1,
  retries: 0,
  use: { baseURL: process.env.BASE ?? 'http://localhost:8787', locale: 'cs-CZ', timezoneId: 'Europe/Prague' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1363, height: 936 }, launchOptions: chromium } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, launchOptions: chromium } },
    // WebKit needs GStreamer/GTK4 system libraries: run in CI (`npx playwright install --with-deps webkit`, WEBKIT=1), not on the Pi
    ...(process.env.WEBKIT ? [{ name: 'webkit-mobile', use: { browserName: 'webkit' as const, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }] : []),
  ],
});
