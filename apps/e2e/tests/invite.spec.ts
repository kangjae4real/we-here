import { call, expect, inviteAndJoin, test } from './helpers.ts';

test('make a room, send the invite, and both land in the room once the partner joins', async ({ newPerson }) => {
  const a = await newPerson();
  const b = await newPerson();
  await inviteAndJoin(a, b);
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
