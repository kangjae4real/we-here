import { expect, inviteAndJoin, test, tokenOf } from '../tests/helpers.ts';

// Runs against production right after a deploy (SMOKE_URL). A failure rolls the deploy back.
// It makes a real room, so it always leaves it again: the last one out deletes the room.
test('production: two phones make a room, join it, and leave it', async ({ newPerson, request }) => {
  const health = await request.get('/api/v1/health');
  expect(await health.json()).toEqual({ status: 'ok', checks: { db: 'ok' } });

  const a = await newPerson();
  const b = await newPerson();
  let roomId: string | undefined;
  try {
    roomId = await inviteAndJoin(a, b, { room: '배포 확인', a: '확인A', b: '확인B' });
    await expect(a.getByRole('tab', { name: '리플레이' })).toBeVisible();
    await expect(b.getByRole('tab', { name: '채팅' })).toBeVisible();
  } finally {
    for (const page of [a, b]) {
      const token = roomId && (await tokenOf(page, roomId).catch(() => null));
      if (token) {
        await page.request.delete(`/api/v1/rooms/${roomId}/participants/me`, {
          headers: { 'X-Participant-Token': token },
        });
      }
    }
  }
  const gone = await request.get(`/api/v1/rooms/${roomId}/invite`);
  expect([404, 410]).toContain(gone.status());
});
