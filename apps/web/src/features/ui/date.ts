/** Earliest first-met date the API takes (MetOn in apps/api/src/contract/components.ts). */
export const MIN_MET_ON = "1990-01-01";

/** Today as the API counts it (KST), "YYYY-MM-DD". */
export const todayKst = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

/**
 * Typed text → "YYYY.MM.DD" as far as it goes (dots fill in), and `caret`: after the same
 * digits the cursor was after. With all 8 digits, `iso` ("YYYY-MM-DD") if it is a real day
 * from MIN_MET_ON to `max`, else the `problem`.
 */
export function readDate(input: string, max: string, cursor = input.length) {
  const all = input.replace(/\D/g, "");
  const before = input.slice(0, cursor).replace(/\D/g, "");
  // Typing into a full date overwrites the digits after the caret instead of dropping the last one.
  const over = Math.max(0, all.length - 8);
  const d = (before + all.slice(before.length + over)).slice(0, 8);
  const text = [d.slice(0, 4), d.slice(4, 6), d.slice(6)]
    .filter(Boolean)
    .join(".");
  const n = Math.min(before.length, d.length);
  const caret = n + (n > 6 ? 2 : n > 4 ? 1 : 0);
  if (d.length < 8) return { text, caret, iso: "", problem: "" };
  const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
  // Date rolls 02-30 over to 03-01 (and 13-01 is NaN), so a real day round-trips.
  const day = new Date(`${iso}T00:00:00Z`);
  const real =
    !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
  const problem = !real
    ? "invalid"
    : iso < MIN_MET_ON
      ? "early"
      : iso > max
        ? "late"
        : "";
  return { text, caret, iso: problem ? "" : iso, problem };
}
