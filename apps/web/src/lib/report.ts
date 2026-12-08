// Sends browser errors to the API (`POST /client-errors`), which keeps them for 14 days, so a
// "the page won't load" report can be read back without reproducing it. Never sends tokens,
// the invite secret (it lives in `#`), queries or photos: only the pathname and the error.

type Kind = "error" | "unhandledrejection" | "render" | "api";
export type ClientError = {
  kind: Kind;
  message: string;
  stack?: string;
  requestId?: string;
  status?: number;
  code?: string;
};

const ENDPOINT = "/api/v1/client-errors";
/** Per page load: a loop that throws every frame must not flood the API. */
const MAX_PER_PAGE = 10;
const sent = new Set<string>();

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

export function reportError(e: ClientError) {
  if (typeof window === "undefined" || sent.size >= MAX_PER_PAGE) return;
  const path = clip(location.pathname, 200);
  const key = `${e.kind} ${path} ${e.message}`;
  if (sent.has(key)) return;
  sent.add(key);
  const release = process.env.NEXT_PUBLIC_RELEASE;
  const body = JSON.stringify({
    kind: e.kind,
    message: clip(e.message || "(no message)", 500),
    path,
    ...(e.stack && { stack: clip(e.stack, 4000) }),
    ...(e.requestId && { requestId: clip(e.requestId, 64) }),
    ...(e.status !== undefined && { status: e.status }),
    ...(e.code && { code: clip(e.code, 64) }),
    ...(release && { release: clip(release, 40) }),
  });
  try {
    // keepalive: still delivered when the error is followed by a navigation or reload.
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Reporting must never throw into the page.
  }
}

/** A thrown value (often not an Error) as a report. */
export function reportThrown(kind: Kind, thrown: unknown) {
  if (thrown instanceof Error) {
    const digest = (thrown as Error & { digest?: string }).digest;
    reportError({
      kind,
      message: digest ? `${thrown.message} (digest ${digest})` : thrown.message,
      stack: thrown.stack,
    });
  } else {
    reportError({ kind, message: String(thrown) });
  }
}

/** window.onerror and unhandled rejections, once per page. Returns the cleanup. */
export function listenForErrors() {
  const onError = (e: ErrorEvent) => {
    if (e.error) return reportThrown("error", e.error);
    // Cross-origin scripts (the Naver map SDK) only ever say "Script error.": nothing to act on.
    if (e.message && e.message !== "Script error.")
      reportError({ kind: "error", message: e.message });
  };
  const onRejection = (e: PromiseRejectionEvent) =>
    reportThrown("unhandledrejection", e.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
