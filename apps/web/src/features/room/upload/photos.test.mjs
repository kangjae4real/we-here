// Upload helpers that must match the API's parser (apps/api/src/photos/upload-input.ts).
// `pnpm --filter web test` (Node strips the TS types).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { batches, dedupeKey, parts, THUMB_MAX_BYTES } from "./photos.ts";

// dedupeKey: SHA-256 hex of the contract string, missing fields as "".
const fields = [
  "2022:04:09 15:12:00",
  undefined,
  "37.52790",
  "126.93350",
  "Apple",
  "iPhone 15",
];
assert.equal(
  await dedupeKey(fields),
  createHash("sha256")
    .update("2022:04:09 15:12:00||37.52790|126.93350|Apple|iPhone 15")
    .digest("hex"),
);

const meta = (i) => ({
  dedupeKey: String(i).padStart(64, "0"),
  lat: 37.5,
  lng: 127,
  dateTimeOriginal: "2022:04:09 15:12:00",
});
const photo = (i, bytes) => ({
  meta: meta(i),
  thumb: bytes ? new Blob([new Uint8Array(bytes)]) : null,
});
const sizes = (list) => batches(list).map((b) => b.length);

// 50 photos per request at most.
assert.deepEqual(
  sizes(Array.from({ length: 120 }, (_, i) => photo(i, 0))),
  [50, 50, 20],
);
// Full-size thumbnails close a batch before 1.9 MiB (the API allows 2 MiB including meta).
assert.deepEqual(
  sizes(Array.from({ length: 100 }, (_, i) => photo(i, THUMB_MAX_BYTES))),
  [48, 48, 4],
);
assert.deepEqual(sizes([]), []);

// Multipart parts: `meta` (clientIndex = position in the batch), then thumb_{clientIndex} only for photos that have one.
const body = parts([photo(0, 10), photo(1, 0), photo(2, 10)]);
assert.deepEqual(Object.keys(body), ["meta", "thumb_0", "thumb_2"]);
assert.deepEqual(
  body.meta.map((m) => m.clientIndex),
  [0, 1, 2],
);
assert.equal(body.meta[1].dedupeKey, meta(1).dedupeKey);
assert.ok(body.thumb_0 instanceof Blob);
