import { call, expect, pairedRoom, test } from './helpers.ts';

const key = (n: number) => n.toString(16).padStart(64, '0');
const photos = (taken: string[], lat: number, base: number) => {
  const form = new FormData();
  form.set(
    'meta',
    JSON.stringify(
      taken.map((t, i) => ({ clientIndex: i, dedupeKey: key(base + i), lat: lat + i * 0.01, lng: 127.0559, dateTimeOriginal: t })),
    ),
  );
  return form;
};

test('tapping a photo dot highlights it and shows when and where it was taken', async ({ newPerson }) => {
  const a = await newPerson();
  const b = await newPerson();
  const room = await pairedRoom(a, b);
  // Two of A's photos about 1 km apart: two separate dots.
  await call(a, 'POST', `/rooms/${room.id}/photos`, {
    token: room.aToken,
    form: photos(['2022:04:09 15:12:00', '2022:05:01 09:30:00'], 37.5446, 1),
  });
  await a.goto(`/r/${room.id}`);

  const dots = a.locator('[data-photo]');
  await expect(dots).toHaveCount(2);
  const card = a.getByRole('region', { name: '고른 사진' });
  await expect(card).toBeHidden();

  // Pick the dot of the April photo. It is highlighted and its card names it.
  const snapshot = await call(a, 'GET', `/rooms/${room.id}/snapshot`, { token: room.aToken });
  const april = snapshot.photos.find((p: { takenLocal: string }) => p.takenLocal.startsWith('2022-04-09')).id;
  const dot = a.locator(`[data-photo="${april}"]`);
  await dot.click();
  await expect(dot).toHaveAttribute('data-picked', 'true');
  await expect(card).toContainText('서연');
  await expect(card).toContainText('2022.04.09 (토) 15:12');

  // Tapping it again lets go; so does the card's close button.
  await dot.click();
  await expect(card).toBeHidden();
  await expect(dot).toHaveAttribute('data-picked', 'false');
  await dot.click();
  await card.getByRole('button', { name: '사진 닫기' }).click();
  await expect(card).toBeHidden();

  // The other tabs move the map on: switching drops the pick.
  await dot.click();
  await expect(card).toBeVisible();
  await a.getByRole('tab', { name: '히트맵' }).click();
  await expect(card).toBeHidden();
});

test('tapping a cluster zooms in until its photos come apart', async ({ newPerson }) => {
  const a = await newPerson();
  const b = await newPerson();
  const room = await pairedRoom(a, b);
  // Six photos about 20 m apart in one neighborhood, and one 7 km away: at the overview
  // the six pile up into one cluster.
  const form = new FormData();
  form.set(
    'meta',
    JSON.stringify([
      ...Array.from({ length: 6 }, (_, i) => ({
        clientIndex: i,
        dedupeKey: key(100 + i),
        lat: 37.5446 + i * 0.0002,
        lng: 127.0559,
        dateTimeOriginal: `2022:04:0${i + 1} 12:00:00`,
      })),
      { clientIndex: 6, dedupeKey: key(106), lat: 37.5665, lng: 126.978, dateTimeOriginal: '2022:04:09 12:00:00' },
    ]),
  );
  await call(a, 'POST', `/rooms/${room.id}/photos`, { token: room.aToken, form });
  await a.goto(`/r/${room.id}`);

  const cluster = a.locator('[data-cluster]');
  await expect(cluster).toHaveAttribute('data-cluster', '6');
  await expect(a.locator('[data-photo]')).toHaveCount(1);

  await cluster.click();
  await expect(cluster).toHaveCount(0);
  await expect(a.locator('[data-photo]')).toHaveCount(7);

  // Each of the six is its own dot now, and can be picked.
  const snapshot = await call(a, 'GET', `/rooms/${room.id}/snapshot`, { token: room.aToken });
  const third = snapshot.photos.find((p: { takenLocal: string }) => p.takenLocal.startsWith('2022-04-03')).id;
  await a.locator(`[data-photo="${third}"]`).click();
  await expect(a.getByRole('region', { name: '고른 사진' })).toContainText('2022.04.03 (일) 12:00');

  // Another tab goes back to the whole picture.
  await a.getByRole('tab', { name: '히트맵' }).click();
  await a.getByRole('tab', { name: '기록' }).click();
  await expect(cluster).toHaveAttribute('data-cluster', '6');
});
