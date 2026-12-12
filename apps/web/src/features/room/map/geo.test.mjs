// Map overlay layout. `pnpm --filter web test` (Node strips the TS types).
import assert from "node:assert/strict";
import { test } from "node:test";
import { apart, FIT_MAX_K, fanOut, frame, toWorld } from "./geo.ts";

const dot = (id, who, x, y) => ({ id, who, x, y });
const gap = (p, q) => Math.hypot(p.dx - q.dx, p.dy - q.dy);

test("dots far apart stay where they are", () => {
  const out = fanOut([dot("1", "a", 0, 0), dot("2", "b", 100, 0)], 1);
  assert.deepEqual(
    out.map((d) => [d.id, d.x, d.y, d.dx, d.dy]),
    [
      ["1", 0, 0, 0, 0],
      ["2", 100, 0, 0, 0],
    ],
  );
});

test("A and B at the same spot sit side by side, A on the left", () => {
  const [a, b] = fanOut([dot("b1", "b", 5, 5), dot("a1", "a", 5, 5)], 1);
  assert.equal(a.id, "a1");
  assert.ok(a.dx < 0 && b.dx > 0);
  assert.ok(gap(a, b) >= 16 - 1e-9);
  assert.deepEqual([a.x, a.y, b.x, b.y], [5, 5, 5, 5]);
});

test("a pile spreads on a ring with every dot a mark's width apart", () => {
  // Four photos within a few world units: one spot at this zoom.
  const pile = [
    dot("1", "a", 0, 0),
    dot("2", "a", 2, 0),
    dot("3", "b", 0, 2),
    dot("4", "b", 2, 2),
  ];
  const out = fanOut(pile, 2);
  assert.equal(new Set(out.map((d) => `${d.x},${d.y}`)).size, 1);
  for (const p of out)
    for (const q of out) if (p !== q) assert.ok(gap(p, q) >= 16 - 1e-9);
});

test("zooming in far enough leaves close dots alone", () => {
  // 10 world units apart: overlapping at k=1 (10px), clear at k=2 (20px).
  const pair = [dot("1", "a", 0, 0), dot("2", "a", 10, 0)];
  assert.ok(fanOut(pair, 1).every((d) => d.x === 5));
  assert.deepEqual(
    fanOut(pair, 2).map((d) => [d.x, d.dx]),
    [
      [0, 0],
      [10, 0],
    ],
  );
});

test("a moment whose shots arrive as one point is drawn apart, A to the west", () => {
  const spot = { lat: 37.5446, lng: 127.0559 };
  const [a, b] = apart(spot, { ...spot }, 7);
  assert.ok(a.lng < spot.lng && b.lng > spot.lng);
  assert.equal(a.lat, spot.lat);
  const m = 111_320 * Math.cos((spot.lat * Math.PI) / 180);
  assert.ok(Math.abs((b.lng - a.lng) * m - 7) < 1e-6);
  // Too close to see apart: at least a few meters.
  const [c, d] = apart(spot, spot, 0);
  assert.ok((d.lng - c.lng) * m >= 4 - 1e-6);
});

test("a moment whose shots are already apart stays put", () => {
  const a = { lat: 37.5446, lng: 127.0559 };
  const b = { lat: 37.5447, lng: 127.056 };
  assert.deepEqual(apart(a, b, 14), [a, b]);
});

const scene = (over = {}) => ({
  dots: "all",
  heat: false,
  ghostB: false,
  focus: null,
  moment: null,
  hold: false,
  until: null,
  follow: null,
  picked: null,
  fit: null,
  ...over,
});
const inset = { top: 0, right: 0, bottom: 0, left: 0 };
const pt = (id, lat, lng) => ({ id, who: "a", lat, lng, month: "2022-04" });

test("a tapped cluster's fit zooms in on just its photos", () => {
  const room = {
    moments: [],
    points: [
      pt("near1", 37.5446, 127.0559),
      pt("near2", 37.5448, 127.0561),
      pt("far", 37.6, 127.2),
    ],
  };
  const all = frame(room, scene(), inset, 400, 800);
  const fit = frame(room, scene({ fit: ["near1", "near2"] }), inset, 400, 800);
  assert.ok(fit.k > all.k * 8, `${fit.k} vs ${all.k}`);
  // Centered between the two near photos, not the whole room.
  const mid = toWorld({ lat: 37.5447, lng: 127.056 });
  assert.ok(Math.abs(fit.c.x - mid.x) < 1 && Math.abs(fit.c.y - mid.y) < 1);
});

test("photos stored at one point zoom only as far as FIT_MAX_K", () => {
  const room = {
    moments: [],
    points: [pt("1", 37.5446, 127.0559), pt("2", 37.5446, 127.0559)],
  };
  assert.equal(
    frame(room, scene({ fit: ["1", "2"] }), inset, 400, 800).k,
    FIT_MAX_K,
  );
});
