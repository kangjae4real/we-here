import { createHash } from 'node:crypto';
import { call, expect, pairedRoom, test } from './helpers.ts';

test('chat opens only after both allow AI, and both see the same answer', async ({ newPerson }) => {
  const a = await newPerson();
  const b = await newPerson();
  const room = await pairedRoom(a, b);
  // Photos through the API: the upload screen has its own test.
  for (const [token, time, lat, lng] of [
    [room.aToken, '2024:05:11 14:10:00', 37.5446, 127.0557],
    [room.bToken, '2024:05:11 14:45:00', 37.5455, 127.057],
  ] as const) {
    const form = new FormData();
    form.set('meta', JSON.stringify([{ clientIndex: 0, dedupeKey: createHash('sha256').update(token + time).digest('hex'), lat, lng, dateTimeOriginal: time }]));
    await call(a, 'POST', `/rooms/${room.id}/photos`, { token, form });
  }

  await a.goto(`/r/${room.id}`);
  await a.getByRole('tab', { name: '채팅' }).click();
  await a.getByRole('button', { name: 'AI에게 묻기 켜기' }).click();
  await expect(a.getByText('상대의 동의를 기다리는 중')).toBeVisible();

  await b.goto(`/r/${room.id}`);
  await b.getByRole('tab', { name: '채팅' }).click();
  await b.getByRole('button', { name: 'AI에게 묻기 켜기' }).click();

  const box = a.getByRole('textbox', { name: '우리 기록에 대해 물어볼 내용' });
  await expect(box).toBeEnabled({ timeout: 20_000 });
  await box.fill('성수동에서 언제 마주칠 뻔했어?');
  await a.getByRole('button', { name: '보내기' }).click();

  for (const page of [a, b]) {
    await expect(page.getByText('성수동에서 언제 마주칠 뻔했어?')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/둘이 마주칠 뻔했던 것 같아/)).toBeVisible({ timeout: 20_000 });
  }
  // The answer cited the encounter: its chip opens it in the replay.
  await a.getByRole('button', { name: /리플레이에서 보기/ }).click();
  await expect(a.getByText('시간 차이')).toBeVisible();
});
