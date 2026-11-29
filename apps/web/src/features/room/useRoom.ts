import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type ApiRoom, call, type Snapshot } from "@/lib/api";
import { dropToken, getToken, saveToken, takeFragment } from "@/lib/session";
import { type Room, toView } from "./model";

export type RoomState =
  | { kind: "loading"; failing: boolean }
  | { kind: "ready"; room: Room; token: string }
  /** No token on this device: `invite` when the link carried `#i=`, `removed` after a 401. */
  | { kind: "no-access"; invite?: string; removed?: boolean }
  | { kind: "gone" };

const POLL_MS = 10_000;
const MAX_BACKOFF_MS = 60_000;

/**
 * Loads the room and its snapshot, then polls `GET /rooms/{id}` 10s after each response ends
 * (O6): a higher `revision` refetches the snapshot. Paused while the tab is hidden; network
 * and 5xx errors back off ×2 up to 60s. `refresh()` polls right away (after our own changes).
 */
export function useRoom(roomId: string) {
  const [state, setState] = useState<RoomState>({
    kind: "loading",
    failing: false,
  });
  const [token, setToken] = useState<string | null>(null);
  const kick = useRef<() => void>(() => {});

  // Fragment and storage only exist in the browser, so read them after mount.
  useEffect(() => {
    const { t, i } = takeFragment();
    if (t) saveToken(roomId, t);
    const stored = getToken(roomId);
    if (stored) setToken(stored);
    else setState({ kind: "no-access", invite: i });
  }, [roomId]);

  useEffect(() => {
    if (!token) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    // A refresh() during a request runs once more right after it, so it sees our own change.
    let again = false;
    let delay = POLL_MS;
    let snap: Snapshot | null = null;
    let seen = "";

    async function tick() {
      clearTimeout(timer);
      timer = undefined;
      if (ctrl.signal.aborted) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        const room = await call<ApiRoom>(`/rooms/${roomId}`, {
          token: token as string,
          signal: ctrl.signal,
        });
        if (!snap || room.revision > snap.revision)
          snap = await call<Snapshot>(`/rooms/${roomId}/snapshot`, {
            token: token as string,
            signal: ctrl.signal,
          });
        // Rebuild only on change: a fresh object every 10s would re-frame the map.
        const now = JSON.stringify(room) + snap.revision;
        if (now !== seen) {
          seen = now;
          setState({
            kind: "ready",
            room: toView(room, snap),
            token: token as string,
          });
        }
        delay = POLL_MS;
      } catch (e) {
        if (ctrl.signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) {
          dropToken(roomId, token as string);
          setState({ kind: "no-access", removed: true });
          return;
        }
        if (e instanceof ApiError && e.status === 404) {
          dropToken(roomId, token as string);
          setState({ kind: "gone" });
          return;
        }
        delay = Math.min(delay * 2, MAX_BACKOFF_MS);
        setState((s) =>
          s.kind === "loading" ? { kind: "loading", failing: true } : s,
        );
      } finally {
        running = false;
      }
      if (again) {
        again = false;
        return tick();
      }
      if (!document.hidden && !ctrl.signal.aborted)
        timer = setTimeout(tick, delay);
    }

    const onVisible = () => {
      if (!document.hidden && !timer) tick();
    };
    kick.current = tick;
    document.addEventListener("visibilitychange", onVisible);
    tick();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [roomId, token]);

  const refresh = useCallback(() => kick.current(), []);
  return { state, refresh };
}
