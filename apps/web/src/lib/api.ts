// The API's own generated contract types: a type-only import, erased at build time.
import type { components } from "../../../api/src/contract/types.gen";

export type Schemas = components["schemas"];
export type ApiRoom = Schemas["Room"];
export type Snapshot = Schemas["Snapshot"];
export type ErrorCode = Schemas["ErrorCode"];

/** Same-origin prefix; next.config.ts rewrites it to API_URL. */
export const API_BASE = "/api/v1";

/** A failed call. `code` is the API's problem `code`, or "network" when no response came back. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "network",
    readonly requestId?: string,
  ) {
    super(`${status} ${code}`);
    this.name = "ApiError";
  }
}

/** Turns a non-2xx response into an ApiError, reading its problem+json body when there is one. */
export async function toApiError(res: Response): Promise<ApiError> {
  const body = await res.json().catch(() => null);
  return new ApiError(
    res.status,
    body?.code ?? "internal_error",
    body?.requestId ?? res.headers.get("x-request-id") ?? undefined,
  );
}

type CallInit = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  token?: string;
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

/** `fetch` against the API: sends the participant token, throws ApiError on failure, parses JSON. */
export async function call<T>(path: string, init: CallInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.token) headers.set("X-Participant-Token", init.token);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.json);
  }
  let res: Response;
  try {
    res = await fetch(API_BASE + path, {
      method: init.method ?? "GET",
      headers,
      body,
      signal: init.signal,
      cache: "no-store",
    });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new ApiError(0, "network");
  }
  if (!res.ok) throw await toApiError(res);
  return res.json() as Promise<T>;
}

/** Signed thumbnail paths come back relative to the API; the browser reaches them through the proxy. */
export const thumbSrc = (url: string | null) => (url ? API_BASE + url : null);
