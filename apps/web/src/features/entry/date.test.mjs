// First-met date typing. `pnpm --filter web test` (Node strips the TS types).
import assert from "node:assert/strict";
import { readDate } from "./date.ts";

const max = "2026-12-05";

// Dots fill in as digits arrive; anything else typed or pasted is dropped.
assert.deepEqual(readDate("2", max), { text: "2", iso: "" });
assert.deepEqual(readDate("2024", max), { text: "2024", iso: "" });
assert.deepEqual(readDate("20240", max), { text: "2024.0", iso: "" });
assert.deepEqual(readDate("2024.", max), { text: "2024", iso: "" });
assert.deepEqual(readDate("2024.03.02", max), {
  text: "2024.03.02",
  iso: "2024-03-02",
});
assert.deepEqual(readDate("2024-03-02", max).iso, "2024-03-02");
assert.deepEqual(readDate("20240302999", max).text, "2024.03.02");

// Not a real day, before the API's floor, or after today: shown, but no value.
for (const bad of ["2024.02.30", "2023.02.29", "2024.13.01", "2024.00.10"])
  assert.equal(readDate(bad, max).iso, "", bad);
assert.equal(readDate("2024.02.29", max).iso, "2024-02-29");
assert.equal(readDate("1989.12.31", max).iso, "");
assert.equal(readDate("1990.01.01", max).iso, "1990-01-01");
assert.equal(readDate("2026.12.06", max).iso, "");
assert.equal(readDate("2026.12.05", max).iso, "2026-12-05");
