// Participant tokens live in localStorage, one per room. Storage can be missing or throw
// (private mode, blocked site data), so every access is guarded.

const key = (roomId: string) => `we-here:token:${roomId}`;

export function getToken(roomId: string): string | null {
  try {
    return localStorage.getItem(key(roomId));
  } catch {
    return null;
  }
}

export function saveToken(roomId: string, token: string) {
  try {
    localStorage.setItem(key(roomId), token);
  } catch {}
}

/** Forgets the token, but only if it is still the one that failed: a late 401 must not erase a newer token. */
export function dropToken(roomId: string, failed: string) {
  try {
    if (localStorage.getItem(key(roomId)) === failed)
      localStorage.removeItem(key(roomId));
  } catch {}
}

/** Room ids are 22 base64url characters; anything else never reaches an API path. */
export const isRoomId = (id: string) => /^[A-Za-z0-9_-]{22}$/.test(id);

/** `#t=` (my personal link) and `#i=` (invite link) from the address bar. */
export function readFragment(): { t?: string; i?: string } {
  const params = new URLSearchParams(location.hash.slice(1));
  return { t: params.get("t") ?? undefined, i: params.get("i") ?? undefined };
}

/**
 * Removes a `#t=` token from the address bar once it's handled, so copying the URL never
 * leaks it. `#i=` stays: the invite is handed on to the join page. Not done while reading,
 * because React's dev mode runs effects twice and the second run must still see it.
 */
export function clearTokenFromUrl() {
  if (new URLSearchParams(location.hash.slice(1)).has("t"))
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
}

export const inviteLink = (roomId: string, secret: string) =>
  `${location.origin}/r/${roomId}#i=${secret}`;

export const personalLink = (roomId: string, token: string) =>
  `${location.origin}/r/${roomId}#t=${token}`;
