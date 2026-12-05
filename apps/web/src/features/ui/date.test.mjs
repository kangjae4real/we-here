// First-met date typing. `pnpm --filter web test` (Node strips the TS types).
import assert from "node:assert/strict";
import { readDate } from "./date.ts";

const max = "2026-12-05";
const read = (input, cursor) => {
  const { text, iso } = readDate(input, max, cursor);
  return { text, iso };
};

// Dots fill in as digits arrive; anything else typed or pasted is dropped.
assert.deepEqual(read("2"), { text: "2", iso: "" });
assert.deepEqual(read("2024"), { text: "2024", iso: "" });
assert.deepEqual(read("20240"), { text: "2024.0", iso: "" });
assert.deepEqual(read("2024."), { text: "2024", iso: "" });
assert.deepEqual(read("2024.03.02"), { text: "2024.03.02", iso: "2024-03-02" });
assert.equal(read("2024-03-02").iso, "2024-03-02");
assert.equal(read("20240302999").text, "2024.03.02");

// Not a real day, before the API's floor, or after today: shown, no value, and why.
const problem = (input) => readDate(input, max).problem;
for (const bad of ["2024.02.30", "2023.02.29", "2024.13.01", "2024.00.10"]) {
  assert.equal(read(bad).iso, "", bad);
  assert.equal(problem(bad), "invalid", bad);
}
// Checked as a day first, so a bad month or day near the limits is not called early or late.
assert.equal(problem("1990.01.00"), "invalid");
assert.equal(problem("2026.13.01"), "invalid");
assert.equal(problem("1989.12.31"), "early");
assert.equal(problem("2026.12.06"), "late");
assert.equal(problem("2024.03"), "");
assert.equal(read("2024.02.29").iso, "2024-02-29");
assert.equal(read("1990.01.01").iso, "1990-01-01");
assert.equal(read("2026.12.05").iso, "2026-12-05");

// The caret stays after the same digits, so a mid-text fix doesn't jump to the end.
// "2024.03.12": Backspace after the 3, then type 4.
let r = readDate("2024.0.12", max, 6);
assert.deepEqual([r.text, r.caret], ["2024.01.2", 6]);
r = readDate("2024.041.2", max, 7);
assert.deepEqual([r.text, r.caret, r.iso], ["2024.04.12", 7, "2024-04-12"]);
// Typing into a full date overwrites the next digit: "2024.03.12", type 0 before the 1.
r = readDate("2024.03.012", max, 9);
assert.deepEqual([r.text, r.caret, r.iso], ["2024.03.02", 9, "2024-03-02"]);
r = readDate("2024.103.12", max, 6);
assert.deepEqual([r.text, r.problem], ["2024.13.12", "invalid"]);
// Backspace right after a dot moves the caret before it.
r = readDate("202403", max, 4);
assert.deepEqual([r.text, r.caret], ["2024.03", 4]);
// Typing at the end keeps the caret at the end, past the new dot.
assert.equal(readDate("20240", max).caret, 6);
assert.equal(readDate("2024031", max).caret, 9);
