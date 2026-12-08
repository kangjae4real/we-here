import { call, expect, test } from './helpers.ts';

test('make a room, send the invite, and both land in the room once the partner joins', async ({ newPerson }) => {
  const a = await newPerson();
  await a.goto('/new');
  await a.getByRole('textbox', { name: '방 이름을 지어 주세요' }).fill('우리 둘의 지도');
  await a.getByRole('button', { name: '다음' }).click();
  await a.getByRole('textbox', { name: '뭐라고 불러 드릴까요?' }).fill('서연');
  await a.getByRole('button', { name: '다음' }).click();
  await a.getByRole('textbox', { name: '우리가 처음 만난 날은 언제예요?' }).pressSequentially('20240901');
  await a.getByRole('button', { name: '방 만들기' }).click();

  await expect(a.getByRole('heading', { name: '이제 상대를 불러 주세요' })).toBeVisible();
  const link = await a.getByText(/\/r\/[\w-]+#i=/).innerText();
  const roomPath = new URL(`http://${link}`).pathname;

  const b = await newPerson();
  await b.goto(`http://${link}`);
  await expect(b.getByText('서연님이 초대했어요')).toBeVisible();
  await b.getByPlaceholder('도윤').fill('도윤');
  await b.getByRole('button', { name: '입장하기' }).click();

  // B lands in the room; A's invite step notices the join and moves in by itself.
  await expect(b).toHaveURL(new RegExp(`${roomPath}$`));
  await expect(a).toHaveURL(new RegExp(`${roomPath}$`), { timeout: 20_000 });
  for (const page of [a, b]) {
    await expect(page.getByText('서연', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('도윤', { exact: true }).first()).toBeVisible();
  }
});

test('an invite link opened again after the room is full says so', async ({ newPerson }) => {
  const a = await newPerson();
  const b = await newPerson();
  const c = await newPerson();
  const made = await call(a, 'POST', '/rooms', { json: { name: '꽉 찬 방', nickname: '서연', metOn: '2024-09-01' } });
  await call(b, 'POST', `/rooms/${made.roomId}/participants`, {
    json: { nickname: '도윤', inviteSecret: made.inviteSecret },
  });
  await c.goto(`/r/${made.roomId}#i=${made.inviteSecret}`);
  await expect(c.getByText('이 방은 이미 두 명이 꽉 찼어요')).toBeVisible();
});
