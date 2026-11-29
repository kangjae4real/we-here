import type { Schemas } from "@/lib/api";

// Upload pipeline pieces for `POST /rooms/{id}/photos` (contract: apps/api/src/photos/photos.controller.ts).
// Everything but `makeThumb` also runs in Node, so the EXIF → meta → batch steps can be checked outside a browser.

export type Meta = Omit<Schemas["PhotoMeta"], "clientIndex">;
/** One photo ready to send: what the API stores, plus its thumbnail when one could be made. */
export type Photo = { meta: Meta; thumb: Blob | null };
/** Why a picked file isn't sent. No `DateTimeOriginal` wins over no location: screenshots have neither. */
export type Skip = "noTime" | "noLocation" | "unreadable";

/** apps/api/src/core/photo.ts THUMB_MAX_BYTES */
export const THUMB_MAX_BYTES = 40_960;
/** apps/api/src/photos/upload-input.ts MAX_ITEMS */
const MAX_ITEMS = 50;
/** Under the API's 2 MiB (thumbs + meta JSON), leaving room for ~50 meta entries. */
const MAX_THUMB_BYTES = 1.9 * 1024 * 1024;

const PICK = [
  "DateTimeOriginal",
  "SubSecTimeOriginal",
  "OffsetTimeOriginal",
  "GPSLatitude",
  "GPSLatitudeRef",
  "GPSLongitude",
  "GPSLongitudeRef",
  "GPSDateStamp",
  "GPSTimeStamp",
  "Make",
  "Model",
  "Orientation",
];

const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");

/** Reads the EXIF fields the API needs. `orientation` is only for rotating an embedded thumbnail. */
export async function readMeta(
  file: Blob,
): Promise<{ meta: Meta; orientation?: number } | Skip> {
  // Raw strings (reviveValues: false) so dates aren't shifted into this browser's time zone.
  const exifr = await loadExifr();
  const tags = await exifr
    .parse(file, { pick: PICK, reviveValues: false, translateValues: false })
    .catch(() => null);
  if (tags === null) return "unreadable";
  const dateTimeOriginal = text(tags?.DateTimeOriginal);
  if (
    !dateTimeOriginal ||
    !/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(dateTimeOriginal)
  )
    return "noTime";
  const lat = tags.latitude;
  const lng = tags.longitude;
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180 ||
    (lat === 0 && lng === 0)
  )
    return "noLocation";

  const subSecTimeOriginal = text(tags.SubSecTimeOriginal);
  const make = text(tags.Make);
  const model = text(tags.Model);
  const offset = text(tags.OffsetTimeOriginal);
  const t = tags.GPSTimeStamp;
  const gpsTimeStamp =
    Array.isArray(t) && t.length === 3 && t.every(Number.isFinite)
      ? t.map(pad).join(":")
      : undefined;
  const meta: Meta = {
    dedupeKey: await dedupeKey([
      dateTimeOriginal,
      subSecTimeOriginal,
      lat.toFixed(5),
      lng.toFixed(5),
      make,
      model,
    ]),
    lat,
    lng,
    dateTimeOriginal,
    subSecTimeOriginal,
    // A malformed offset would fail the API's pattern; without it the API infers the zone instead.
    offsetTimeOriginal:
      offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : undefined,
    gpsDateStamp: text(tags.GPSDateStamp),
    gpsTimeStamp,
    make,
    model,
  };
  return { meta, orientation: tags.Orientation };
}

/** Loaded on the first upload, not with the room page (it also probes Node-only modules at import). */
const loadExifr = () => import("exifr").then((m) => m.default);

/** SHA-256 needs a secure context: https, or localhost. Plain-http LAN testing has no crypto.subtle. */
export const canHash = () => typeof crypto !== "undefined" && !!crypto.subtle;

/** PhotoMeta.dedupeKey: SHA-256 hex of `DateTimeOriginal|SubSecTimeOriginal|lat(5)|lng(5)|Make|Model`, missing fields empty. */
export async function dedupeKey(parts: (string | undefined)[]) {
  const bytes = new TextEncoder().encode(parts.map((p) => p ?? "").join("|"));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Splits into requests of at most 50 photos or ~1.9 MB of thumbnails, whichever comes first. */
export function batches(photos: Photo[]): Photo[][] {
  const out: Photo[][] = [];
  let bytes = 0;
  for (const p of photos) {
    const size = p.thumb?.size ?? 0;
    const last = out.at(-1);
    if (!last || last.length === MAX_ITEMS || bytes + size > MAX_THUMB_BYTES) {
      out.push([p]);
      bytes = size;
    } else {
      last.push(p);
      bytes += size;
    }
  }
  return out;
}

/** The multipart body: part `meta` (JSON array, `clientIndex` = position) and `thumb_{clientIndex}` per thumbnail. */
export function form(batch: Photo[]): FormData {
  const body = new FormData();
  const meta = batch.map((p, clientIndex) => ({ ...p.meta, clientIndex }));
  body.append(
    "meta",
    new Blob([JSON.stringify(meta)], { type: "application/json" }),
  );
  batch.forEach((p, i) => {
    if (p.thumb) body.append(`thumb_${i}`, p.thumb, `${i}.jpg`);
  });
  return body;
}

/**
 * Long side 320px JPEG under THUMB_MAX_BYTES. Decodes the file itself (the browser applies EXIF rotation);
 * when it can't (e.g. HEIC on Chrome), the EXIF embedded thumbnail, turned by `orientation`. null when neither works.
 */
export async function makeThumb(file: File, orientation = 1) {
  try {
    return await encode(
      await createImageBitmap(file, { imageOrientation: "from-image" }),
      1,
    );
  } catch {}
  try {
    const embedded = await (await loadExifr()).thumbnail(file);
    if (embedded)
      return await encode(
        await createImageBitmap(new Blob([new Uint8Array(embedded)])),
        orientation,
      );
  } catch {}
  return null;
}

const TRIES = [
  [320, 0.7],
  [320, 0.5],
  [240, 0.5],
  [160, 0.4],
] as const;

async function encode(img: ImageBitmap, orientation: number) {
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    for (const [side, quality] of TRIES) {
      const k = Math.min(1, side / Math.max(img.width, img.height));
      const w = Math.round(img.width * k);
      const h = Math.round(img.height * k);
      const turned = orientation >= 5;
      canvas.width = turned ? h : w;
      canvas.height = turned ? w : h;
      // EXIF Orientation 2–8 as canvas transforms (1 and anything unknown: as is).
      const turns: Record<number, number[]> = {
        2: [-1, 0, 0, 1, w, 0],
        3: [-1, 0, 0, -1, w, h],
        4: [1, 0, 0, -1, 0, h],
        5: [0, 1, 1, 0, 0, 0],
        6: [0, 1, -1, 0, h, 0],
        7: [0, -1, -1, 0, h, w],
        8: [0, -1, 1, 0, 0, w],
      };
      const [a, b, c, d, e, f] = turns[orientation] ?? [1, 0, 0, 1, 0, 0];
      ctx.setTransform(a, b, c, d, e, f);
      ctx.drawImage(img, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, "image/jpeg", quality),
      );
      if (blob && blob.size <= THUMB_MAX_BYTES) return blob;
    }
    return null;
  } finally {
    img.close();
  }
}
