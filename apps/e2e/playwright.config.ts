import { defineConfig, devices } from '@playwright/test';

// Browser e2e: the built api (fake LLM, fake geocoder) and the built web (`next start`) against a
// real Postgres. Build both first (`pnpm --filter e2e test:local` does), with the web's API_URL
// pointing at API_PORT. Two people means two browser contexts per test.
const API_PORT = 4100;
const WEB_PORT = 3100;
export const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;

const databaseUrl =
  process.env.E2E_DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/wehere';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: WEB_URL,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // Most people open the invite from KakaoTalk on a phone: iPhone Safari first.
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: '../api',
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: !process.env.CI,
      env: {
        PORT: String(API_PORT),
        DATABASE_URL: databaseUrl,
        THUMB_SIGNING_SECRET: 'e2e-thumb-signing-secret-at-least-32-characters',
        NODE_ENV: 'production',
        API_DOCS: 'off',
        GEOCODER: 'fake',
        LLM_PROVIDER: 'fake',
        ROOM_CREATE_LIMIT_PER_HOUR: '100000',
        INVITE_PREVIEW_LIMIT_PER_HOUR: '100000',
        CLIENT_ERROR_LIMIT_PER_HOUR: '100000',
        CHAT_ROOM_HOURLY_LIMIT: '1000',
        CHAT_DAILY_LIMIT: '100000',
      },
    },
    {
      command: `pnpm exec next start --port ${WEB_PORT} --hostname 127.0.0.1`,
      cwd: '../web',
      url: WEB_URL,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
