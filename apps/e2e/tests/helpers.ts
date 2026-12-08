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
  page.on('pageerror', (e) => {
    // The Naver map SDK throws from its own teardown when the domain isn't registered; the page
    // has already swapped in the placeholder map, so that one is Naver's, not ours.
    if (e.stack?.includes('oapi.map.naver.com')) return;
    problems.push(`pageerror: ${e.message}`);
  });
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

/**
 * The real invite flow: A makes a room in the wizard, B opens the invite link and enters, and both
 * end up in the room. Returns the room id.
 */
export async function inviteAndJoin(a: Page, b: Page, names = { room: '우리 둘의 지도', a: '서연', b: '도윤' }) {
  await a.goto('/new');
  await a.getByRole('textbox', { name: '방 이름을 지어 주세요' }).fill(names.room);
  await a.getByRole('button', { name: '다음' }).click();
  await a.getByRole('textbox', { name: '뭐라고 불러 드릴까요?' }).fill(names.a);
  await a.getByRole('button', { name: '다음' }).click();
  await a.getByRole('textbox', { name: '우리가 처음 만난 날은 언제예요?' }).pressSequentially('20240901');
  await a.getByRole('button', { name: '방 만들기' }).click();

  await expect(a.getByRole('heading', { name: '이제 상대를 불러 주세요' })).toBeVisible();
  const shown = await a.getByText(/\/r\/[\w-]+#i=/).innerText();
  const link = new URL(`${new URL(a.url()).protocol}//${shown}`);

  await b.goto(link.href);
  await expect(b.getByText(`${names.a}님이 초대했어요`)).toBeVisible();
  await b.getByPlaceholder('도윤').fill(names.b);
  await b.getByRole('button', { name: '입장하기' }).click();

  // B lands in the room; A's invite step notices the join and moves in by itself.
  const roomPath = link.pathname;
  await expect(b).toHaveURL(new RegExp(`${roomPath}$`));
  await expect(a).toHaveURL(new RegExp(`${roomPath}$`), { timeout: 20_000 });
  return roomPath.split('/').pop() as string;
}

/** The token this browser keeps for the room. */
export const tokenOf = (page: Page, roomId: string) =>
  page.evaluate((id) => localStorage.getItem(`we-here:token:${id}`), roomId);
