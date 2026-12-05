import type { ChatFrame, ChatMessage } from "@/lib/api";

// Pure chat plumbing, kept free of React and runtime imports so a plain Node script can check it.

export type Frame = ChatFrame;

/**
 * A stored message, plus what only this tab knows about it.
 * `local`: not from a history fetch (my live or just-finished turn, or a refused question).
 * `stored`: the server has its own copy, so the next fetch replaces it.
 * `key`: the id it first rendered under, kept when the server id replaces a local one.
 */
export type Msg = ChatMessage & {
  local?: boolean;
  stored?: boolean;
  key?: string;
  note?: string;
  retry?: false;
};

/** Reads an NDJSON body frame by frame. A line split across chunks is joined before parsing. */
export async function* readFrames(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<Frame> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    rest += decoder.decode(value, { stream: !done });
    const lines = rest.split("\n");
    rest = done ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        yield JSON.parse(line) as Frame;
      } catch {
        // A line cut off mid-JSON: the stream broke there, which the caller sees as no `done`.
      }
    }
    if (done) return;
  }
}

// A cited id, or a DATA key the model sometimes cites by name ("[sameDays]", "[E-k3x9a2, sameDays]").
const CITE = String.raw`(?:[EP]-[a-z0-9]+|people|encounters|closest|samePlaces|sameDays|favoritesBeforeMet|months|afterMet|places|photos|metOn)`;
const MARKER = new RegExp(
  String.raw`\s*\[\s*${CITE}(?:\s*,\s*${CITE})*\s*\]`,
  "g",
);
// The start of a marker still streaming in at the very end ("… [E-k3", "… [same").
const OPEN_MARKER =
  /\s*\[\s*(?:[EP]-[a-z0-9]*|[A-Za-z][A-Za-z0-9-]*)?(?:\s*,\s*(?:[EP]-[a-z0-9]*|[A-Za-z][A-Za-z0-9-]*)?)*$/;

/** Removes `[E-…]` / `[P-…]` citations (and DATA key names cited the same way); the evidence chip stands in for them. */
export const stripMarkers = (text: string) =>
  text.replace(MARKER, "").replace(OPEN_MARKER, "");

/** The first id cited in `content` that the server allowed and the replay can show. */
export const firstEvidence = (
  content: string,
  allowed: readonly string[],
  replayable: ReadonlySet<string>,
) =>
  content
    .match(/[EP]-[a-z0-9]+/g)
    ?.find((id) => allowed.includes(id) && replayable.has(id));

/**
 * Where the next history fetch starts (`after=`): the last fetched message before the first
 * one still streaming, so that answer comes back too. null = load the latest page.
 */
export function anchorOf(list: readonly Msg[]): string | null {
  const fetched = list.filter((m) => !m.local);
  const streaming = fetched.findIndex((m) => m.status === "streaming");
  const end = streaming < 0 ? fetched.length : streaming;
  return end > 0 ? fetched[end - 1].id : null;
}

/**
 * Puts a fetched page after `anchor` (null: the page is the whole history). Everything after the
 * anchor comes from the page; local messages stay at the end unless the page has them now.
 */
export function merge(
  list: readonly Msg[],
  anchor: string | null,
  page: readonly ChatMessage[],
): Msg[] {
  const fetched = list.filter((m) => !m.local);
  const kept =
    anchor === null
      ? []
      : fetched.slice(0, fetched.findIndex((m) => m.id === anchor) + 1);
  const keys = new Map(list.flatMap((m) => (m.key ? [[m.id, m.key]] : [])));
  const ids = new Set(page.map((m) => m.id));
  return [
    ...kept,
    ...page.map((m) => (keys.has(m.id) ? { ...m, key: keys.get(m.id) } : m)),
    ...list.filter((m) => m.local && !m.stored && !ids.has(m.id)),
  ];
}
