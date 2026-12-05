// Pure helpers behind the chat stream and history merge. `pnpm --filter web test` (Node strips the TS types).
import assert from "node:assert/strict";
import {
  anchorOf,
  firstEvidence,
  merge,
  readFrames,
  stripMarkers,
} from "./thread.ts";

const enc = new TextEncoder();
const streamOf = (chunks) =>
  new ReadableStream({
    start(c) {
      for (const ch of chunks)
        c.enqueue(typeof ch === "string" ? enc.encode(ch) : ch);
      c.close();
    },
  });
const collect = async (chunks) => {
  const out = [];
  for await (const f of readFrames(streamOf(chunks))) out.push(f);
  return out;
};

// One frame split across two chunks, plus a Korean char split mid-UTF-8.
const meta =
  '{"type":"meta","revision":4,"userMessageId":"u1","assistantMessageId":"a1","evidenceIds":["E-k3x9a2"],"quota":{"used":1,"limit":30,"resetAt":"2026-11-29T15:00:00Z"}}\n';
const text = enc.encode('{"type":"text","delta":"여의도"}\n');
const cut = 25; // inside the 3-byte "여"
const frames = await collect([
  meta.slice(0, 40),
  meta.slice(40),
  text.slice(0, cut),
  text.slice(cut),
  '{"type":"done","finishReason":"length"}\n',
]);
assert.deepEqual(
  frames.map((f) => f.type),
  ["meta", "text", "done"],
);
assert.equal(frames[0].assistantMessageId, "a1");
assert.equal(frames[1].delta, "여의도");
assert.equal(frames[2].finishReason, "length");

// Several frames in one chunk; blank lines ignored; last line without "\n" still parsed.
assert.deepEqual(
  (
    await collect([
      '{"type":"text","delta":"a"}\n\n{"type":"text","delta":"b"}\n{"type":"done","finishReason":"stop"}',
    ])
  ).map((f) => f.delta ?? f.type),
  ["a", "b", "done"],
);
// Stream cut mid-JSON: the broken tail is dropped, no "done" comes out.
assert.deepEqual(
  (await collect(['{"type":"text","delta":"a"}\n{"type":"te'])).map(
    (f) => f.type,
  ),
  ["text"],
);

// Markers
assert.equal(
  stripMarkers("고작 210m, 8분 차이로! [E-k3x9a2]"),
  "고작 210m, 8분 차이로!",
);
assert.equal(
  stripMarkers("여의도 [E-k3x9a2, P-wydm9q]에서 봤어"),
  "여의도에서 봤어",
);
assert.equal(
  stripMarkers("성수 [P-wydm9q]. 그리고 [E-abc123]"),
  "성수. 그리고",
);
assert.equal(
  stripMarkers("스쳤던 것 같아. [E-k3"),
  "스쳤던 것 같아.",
  "unfinished marker while streaming",
);
assert.equal(stripMarkers("스쳤던 것 같아. ["), "스쳤던 것 같아.");
assert.equal(
  stripMarkers("성수동1가였던 것 같아요. [E-gds933, sameDays]"),
  "성수동1가였던 것 같아요.",
  "a DATA key cited next to an id",
);
assert.equal(
  stripMarkers("망원동이 있어요! [favoritesBeforeMet]"),
  "망원동이 있어요!",
  "a DATA key cited alone",
);
assert.equal(
  stripMarkers("있었어요 [same"),
  "있었어요",
  "unfinished key while streaming",
);
assert.equal(
  stripMarkers("[note] 참고"),
  "[note] 참고",
  "an unknown word is not a marker",
);
assert.equal(
  stripMarkers("사진 [3]장이 있어"),
  "사진 [3]장이 있어",
  "not a marker",
);
assert.equal(stripMarkers("아직 근거가 부족해."), "아직 근거가 부족해.");

// Evidence: first cited id that is allowed AND replayable
const moments = new Set(["E-k3x9a2", "E-zz0000"]);
assert.equal(
  firstEvidence("a [P-wydm9q] b [E-k3x9a2]", ["P-wydm9q", "E-k3x9a2"], moments),
  "E-k3x9a2",
);
assert.equal(
  firstEvidence("a [E-zz0000]", ["E-k3x9a2"], moments),
  undefined,
  "not allowed",
);
assert.equal(
  firstEvidence("a [E-k3", ["E-k3x9a2"], moments),
  undefined,
  "partial id",
);
assert.equal(firstEvidence("no markers", ["E-k3x9a2"], moments), undefined);

// Merge
const m = (id, extra = {}) => ({
  id,
  role: "assistant",
  authorId: null,
  content: id,
  evidenceIds: [],
  status: "complete",
  createdAt: "",
  ...extra,
});
assert.equal(anchorOf([]), null);
assert.equal(anchorOf([m("1"), m("2")]), "2");
assert.equal(
  anchorOf([m("1"), m("2", { status: "streaming" }), m("3")]),
  "1",
  "refetch from before the streaming one",
);
assert.equal(anchorOf([m("1", { status: "streaming" })]), null);
assert.equal(
  anchorOf([m("1"), m("x", { local: true })]),
  "1",
  "locals never anchor",
);

// Partner activity: new ones appended after the anchor.
assert.deepEqual(
  merge([m("1"), m("2")], "2", [m("3"), m("4")]).map((x) => x.id),
  ["1", "2", "3", "4"],
);
// Streaming refresh: the streaming one is replaced in place, not duplicated.
const refreshed = merge(
  [m("1"), m("2", { status: "streaming", content: "부분" })],
  "1",
  [m("2", { content: "전체" })],
);
assert.deepEqual(
  refreshed.map((x) => [x.id, x.status, x.content]),
  [
    ["1", "complete", "1"],
    ["2", "complete", "전체"],
  ],
);
// My finished turn (stored locals with server ids) is replaced by the fetch; a partner message
// that slipped in before mine lands in server order; the render key survives the swap.
const after = merge(
  [
    m("1"),
    m("q", { local: true, stored: true, key: "local-q0" }),
    m("a", { local: true, stored: true, key: "local-a0" }),
  ],
  "1",
  [m("p"), m("pa"), m("q"), m("a")],
);
assert.deepEqual(
  after.map((x) => x.id),
  ["1", "p", "pa", "q", "a"],
);
assert.equal(after[3].key, "local-q0");
assert.equal(after[3].local, undefined);
// A refused question (not stored) stays at the end across fetches.
assert.deepEqual(
  merge(
    [m("1"), m("local-q1", { local: true }), m("local-a1", { local: true })],
    "1",
    [m("2")],
  ).map((x) => x.id),
  ["1", "2", "local-q1", "local-a1"],
);
// Stored locals the server no longer has (a cut turn before meta) are dropped.
assert.deepEqual(
  merge([m("1"), m("local-q2", { local: true, stored: true })], "1", []).map(
    (x) => x.id,
  ),
  ["1"],
);
// Full reload (history wiped after someone left): old fetched messages go.
assert.deepEqual(
  merge([m("1"), m("2")], null, []).map((x) => x.id),
  [],
);
