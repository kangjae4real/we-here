import { defineConfig, devices } from '@playwright/test';

// Post-deploy check against a live site: `SMOKE_URL=https://… pnpm --filter e2e smoke`.
const baseURL = process.env.SMOKE_URL;
if (!baseURL) throw new Error('SMOKE_URL is not set');

export default defineConfig({
  testDir: 'smoke',
  retries: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'iphone', use: { ...devices['iPhone 15'] } }],
});
