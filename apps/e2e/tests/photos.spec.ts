import { expect, pairedRoom, test, upload } from './helpers.ts';

test('both upload, the shared photo is called out, and the near-miss shows up in the replay', async ({ newPerson }) => {
  const a = await newPerson();
  const b = await newPerson();
  const room = await pairedRoom(a, b);

  await a.goto(`/r/${room.id}`);
  await upload(a, ['a-seongsu', 'shared']);
  await expect(a.getByText(/님도 올린 사진이/)).toHaveCount(0);

  await b.goto(`/r/${room.id}`);
  await upload(b, ['b-seongsu', 'shared']);
  await expect(b.getByText('서연님도 올린 사진이 1장 있어요')).toBeVisible();
  await b.getByRole('button', { name: '지도에서 보기' }).click();

  await b.getByRole('tab', { name: '리플레이' }).click();
  const chapter = b.getByRole('button', { name: /마주칠 뻔한 순간\s*1번/ });
  await expect(chapter).toBeVisible();
  await chapter.click();
  // 성수동, 35 minutes apart: the card states the gap the API measured.
  await expect(b.getByText('시간 차이')).toBeVisible();
  await expect(b.getByText('35', { exact: true })).toBeVisible();
});
