import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, expect, type Page, test as base } from '@playwright/test';

export const photo = (name: 'a-seongsu' | 'b-seongsu' | 'shared') =>
  fileURLToPath(new URL(`../fixtures/${name}.jpg`, import.meta.url));

/**
 * Every page fails the test on an uncaught error or a browser error report (POST /client-errors):
 * either means the user would have hit something we didn't plan for.
 */
export async function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('request', (r) => {
    if (r.url().endsWith('/api/v1/client-errors')) problems.push(`client-error: ${r.postData()}`);
  });
  return problems;
}

export const test = base.extend<{ problems: string[][]; newPerson: () => Promise<Page> }>({
  problems: async ({}, use) => {
    const all: string[][] = [];
    await use(all);
    expect(all.flat()).toEqual([]);
  },
  newPerson: async ({ browser, problems }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async () => {
      const context = await newContext(browser);
      contexts.push(context);
      const page = await context.newPage();
      problems.push(await watch(page));
      return page;
    });
    for (const c of contexts) await c.close();
  },
});
export { expect };

/** A fresh browser profile with the project's device (a second phone for the second person). */
async function newContext(browser: Browser) {
  const u = test.info().project.use;
  return browser.newContext({
    baseURL: u.baseURL,
    viewport: u.viewport,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
    locale: u.locale,
    timezoneId: u.timezoneId,
  });
}

/** The API, through the web's /api/v1 proxy as the browser reaches it. */
export async function call(page: Page, method: string, path: string, init: { token?: string; json?: unknown; form?: FormData } = {}) {
  const res = await page.request.fetch(`/api/v1${path}`, {
    method,
    headers: init.token ? { 'X-Participant-Token': init.token } : {},
    ...(init.json !== undefined && { data: init.json }),
    ...(init.form && { multipart: init.form }),
  });
  expect(res.ok(), `${method} ${path} → ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

/** A room both people are already in, made through the API: tests that start past the invite. */
export async function pairedRoom(a: Page, b: Page, metOn = '2024-09-01') {
  const made = await call(a, 'POST', '/rooms', { json: { name: '테스트 방', nickname: '서연', metOn } });
  const joined = await call(b, 'POST', `/rooms/${made.roomId}/participants`, {
    json: { nickname: '도윤', inviteSecret: made.inviteSecret },
  });
  await signIn(a, made.roomId, made.token);
  await signIn(b, made.roomId, joined.token);
  return { id: made.roomId as string, aToken: made.token as string, bToken: joined.token as string };
}

/** What the browser keeps after creating or joining a room (src/lib/session.ts). */
async function signIn(page: Page, roomId: string, token: string) {
  await page.addInitScript(([id, t]) => localStorage.setItem(`we-here:token:${id}`, t), [roomId, token]);
}

/** Opens the upload flow from the records tab, picks the photos, and waits for the result. */
export async function upload(page: Page, names: Parameters<typeof photo>[0][]) {
  await page.getByRole('button', { name: /사진 (고르기|더 올리기)/ }).first().click();
  await page.locator('input[type=file]').setInputFiles(names.map(photo));
  await expect(page.getByText('올라간 사진')).toBeVisible({ timeout: 30_000 });
}
