// The API client and types are generated from contract/openapi.json (`pnpm --filter web api:gen`),
// which the API emits from its own code. This file only wires that client to the browser.
import { Api, type ErrorCode } from "./api.gen";
import { reportError } from "./report";

export type * from "./api.gen";

/** Same-origin prefix; next.config.ts rewrites it to API_URL. */
export const API_BASE = "/api/v1";

/** A failed call. `code` is the API's problem `code`, or "network" when no response came back. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "network",
    readonly requestId?: string,
    /** Quota problems say when the quota frees up. */
    readonly resetAt?: string,
  ) {
    super(`${status} ${code}`);
    this.name = "ApiError";
  }
}

/** Turns a non-2xx response into an ApiError, reading its problem+json body when there is one. */
async function toApiError(res: Response): Promise<ApiError> {
  const body = await res.json().catch(() => null);
  return new ApiError(
    res.status,
    body?.code ?? "internal_error",
    body?.requestId ?? res.headers.get("x-request-id") ?? undefined,
    body?.resetAt,
  );
}

/**
 * Every call throws ApiError on a network failure or a non-2xx answer, so screens branch on
 * `code`. Methods resolve to the Response with `.data` parsed; the chat stream's body is left unread.
 */
export const api = new Api({
  baseUrl: API_BASE,
  customFetch: async (input, init) => {
    let res: Response;
    const route = `${init?.method ?? "GET"} ${new URL(String(input), "http://x").pathname}`;
    try {
      res = await fetch(input, { ...init, cache: "no-store" });
    } catch (e) {
      if (init?.signal?.aborted) throw e;
      if (navigator.onLine !== false)
        reportError({
          kind: "api",
          message: `${route} network error`,
          status: 0,
          code: "network",
        });
      throw new ApiError(0, "network");
    }
    if (!res.ok) {
      const error = await toApiError(res);
      // Our bugs, not the user's situation: a server failure, or a request the API calls malformed.
      if (res.status >= 500 || error.code === "validation_failed")
        reportError({
          kind: "api",
          message: `${route} ${error.status} ${error.code}`,
          requestId: error.requestId,
          status: error.status,
          code: error.code,
        });
      throw error;
    }
    return res;
  },
});

/** Request params for the participant token (`X-Participant-Token`). */
export const auth = (token: string, signal?: AbortSignal) => ({
  headers: { "X-Participant-Token": token },
  signal,
});

/** Signed thumbnail paths come back relative to the API; the browser reaches them through the proxy. */
export const thumbSrc = (url: string | null) => (url ? API_BASE + url : null);
