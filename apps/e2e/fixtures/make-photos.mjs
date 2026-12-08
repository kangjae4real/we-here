// Regenerates the test photos: small JPEGs with the EXIF the web reads (capture time, GPS,
// camera). Run from the repo root: `node apps/e2e/fixtures/make-photos.mjs`. Uses the sharp that
// Next installs, so the e2e package needs no native dependency of its own.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const web = createRequire(new URL('../../web/package.json', import.meta.url));
const sharp = createRequire(web.resolve('next/package.json'))('sharp');

const dms = (v) => {
  const d = Math.floor(v);
  const m = Math.floor((v - d) * 60);
  const s = Math.round(((v - d) * 60 - m) * 60 * 1000);
  return `${d}/1 ${m}/1 ${s}/1000`;
};

// Before the rooms' first-met day (2024-09-01): A and B 35 minutes and ~150 m apart in 성수동,
// so the API finds one 마주칠 뻔한 순간. `shared` is the same photo in both people's hands.
const PHOTOS = {
  'a-seongsu': ['2024:05:11 14:10:00', 37.5446, 127.0557, '#7fb3ff'],
  'b-seongsu': ['2024:05:11 14:45:00', 37.5455, 127.057, '#ffb36b'],
  shared: ['2024:06:08 19:00:00', 37.5572, 126.9245, '#9be3b5'],
};

for (const [name, [time, lat, lng, color]] of Object.entries(PHOTOS)) {
  await sharp({ create: { width: 320, height: 240, channels: 3, background: color } })
    .withExif({
      IFD0: { Make: 'Apple', Model: 'iPhone 15' },
      IFD2: { DateTimeOriginal: time },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: dms(lat), GPSLongitudeRef: 'E', GPSLongitude: dms(lng) },
    })
    .jpeg({ quality: 70 })
    .toFile(`${here}${name}.jpg`);
}
