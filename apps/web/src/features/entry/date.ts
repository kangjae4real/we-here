/** Earliest first-met date the API takes (MetOn in apps/api/src/contract/components.ts). */
export const MIN_MET_ON = "1990-01-01";

/**
 * Typed text → "YYYY.MM.DD" as far as it goes (dots fill in), and `iso` ("YYYY-MM-DD")
 * once it is a real day between MIN_MET_ON and `max`, else "".
 */
export function readDate(input: string, max: string) {
  const d = input.replace(/\D/g, "").slice(0, 8);
  const text = [d.slice(0, 4), d.slice(4, 6), d.slice(6)]
    .filter(Boolean)
    .join(".");
  if (d.length < 8) return { text, iso: "" };
  const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
  // Date rolls 02-30 over to 03-01 (and 13-01 is NaN), so a real day round-trips.
  const day = new Date(`${iso}T00:00:00Z`);
  const real =
    !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
  return { text, iso: real && iso >= MIN_MET_ON && iso <= max ? iso : "" };
}
