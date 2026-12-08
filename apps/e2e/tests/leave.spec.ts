import { expect, pairedRoom, test } from './helpers.ts';

test('clearing the partner seat sends them to the removed screen and reopens the invite', async ({ newPerson }) => {
  const a = await newPerson();
  const b = await newPerson();
  const room = await pairedRoom(a, b);
  await b.goto(`/r/${room.id}`);
  await expect(b.getByText('서연', { exact: true }).first()).toBeVisible();

  await a.goto(`/r/${room.id}`);
  await a.getByRole('button', { name: '방 설정' }).click();
  await a.getByRole('button', { name: '도윤 자리 비우기' }).click();
  await a.getByRole('button', { name: '비우기' }).click();
  await expect(a.getByText('자리를 비웠어요. 새 초대 링크로 다시 부를 수 있어요')).toBeVisible();

  await expect(b.getByText('이 방에서 내 자리가 비워졌어요')).toBeVisible({ timeout: 20_000 });
});
