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

/**
 * Reads `#t=` (my personal link) and `#i=` (invite link) and clears the fragment,
 * so copying the address bar never leaks the token.
 */
export function takeFragment(): { t?: string; i?: string } {
  const params = new URLSearchParams(location.hash.slice(1));
  if (location.hash)
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
  return { t: params.get("t") ?? undefined, i: params.get("i") ?? undefined };
}

export const inviteLink = (roomId: string, secret: string) =>
  `${location.origin}/r/${roomId}#i=${secret}`;

export const personalLink = (roomId: string, token: string) =>
  `${location.origin}/r/${roomId}#t=${token}`;
