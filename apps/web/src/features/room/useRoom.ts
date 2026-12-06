import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ApiError,
  type Room as ApiRoom,
  api,
  auth,
  type Snapshot,
} from "@/lib/api";
import {
  clearFragment,
  dropToken,
  getToken,
  isRoomId,
  readFragment,
  saveToken,
} from "@/lib/session";
import { type Room, toView } from "./model";

export type RoomState =
  | { kind: "loading"; failing: boolean }
  | { kind: "ready"; room: Room; token: string }
  /** No token on this device: `invite` when the link carried `#i=`, `removed` after a 401. */
  | { kind: "no-access"; invite?: string; removed?: boolean }
  | { kind: "gone" };

const POLL_MS = 10_000;
const MAX_BACKOFF_MS = 60_000;
/** Thumbnail URLs are signed for at most 24h; refetch well before a left-open tab breaks them. */
const SNAPSHOT_MAX_AGE_MS = 6 * 60 * 60_000;
/** The API fills missing place names on the next snapshot request; ask a few times, not forever. */
const LABEL_RETRIES = 3;

/** A name the screens show is still missing (the geocoder ran out of time on the last request). */
const missingLabel = (s: Snapshot) =>
  s.encounters.some((e) => !e.placeLabel) ||
  s.heatmap.top.some((t) => !t.placeLabel) ||
  [s.stats.oldest, s.stats.newest].some((b) => b && !b.placeLabel);

/** The room JSON minus what changes without meaning anything: with no chat this hour, the API stamps `resetAt` with now. */
const roomKey = (room: ApiRoom) =>
  JSON.stringify(
    room.chat.used ? room : { ...room, chat: { ...room.chat, resetAt: "" } },
  );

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
  // An invite link opened with a dead token: after the 401, go join with it.
  const invite = useRef<string | undefined>(undefined);

  // cacheComponents keeps this screen (hidden) while the join page is up. Shown again after
  // joining, a kept no-access would send us back to join, which sends us here: a loop.
  useLayoutEffect(
    () => () =>
      setState((s) =>
        s.kind === "no-access" ? { kind: "loading", failing: false } : s,
      ),
    [],
  );

  // Fragment and storage only exist in the browser, so read them after mount.
  useEffect(() => {
    if (!isRoomId(roomId)) {
      setState({ kind: "gone" });
      return;
    }
    const { t, i: fromUrl } = readFragment();
    // Kept in a ref: the fragment is cleared below, and dev mode runs this effect twice.
    const i = fromUrl ?? invite.current;
    invite.current = i;
    const stored = getToken(roomId);
    // A personal link may only replace a saved token once the API accepts it, so an old or
    // planted `#t=` link can't wipe a seat that works (E25).
    if (t && stored && t !== stored) {
      let live = true;
      // Only a 401/404 proves the link dead; on a network error or 5xx keep it in the
      // address bar, so a reload tries it again.
      let unsure = false;
      api.rooms
        .getRoom(roomId, auth(t))
        .then(
          () => saveToken(roomId, t),
          (e) => {
            unsure = !(
              e instanceof ApiError &&
              (e.status === 401 || e.status === 404)
            );
          },
        )
        .finally(() => {
          if (!live) return;
          if (!unsure) clearFragment();
          setToken(getToken(roomId));
        });
      return () => {
        live = false;
      };
    }
    if (t) saveToken(roomId, t);
    // The invite (if any) travels on in state; a member doesn't need it in the URL.
    clearFragment();
    const now = getToken(roomId);
    if (now) setToken(now);
    else setState({ kind: "no-access", invite: i });
  }, [roomId]);

  useEffect(() => {
    // Shown again after a join, `token` can still be the dead one until the first effect
    // reads the new one: don't poll with it.
    if (!token || getToken(roomId) !== token) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    // A refresh() during a request runs once more right after it, so it sees our own change.
    let again = false;
    let delay = POLL_MS;
    let snap: Snapshot | null = null;
    let snapAt = 0;
    let snapKey = "";
    let labelTries = 0;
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
        const { data: room } = await api.rooms.getRoom(
          roomId,
          auth(token as string, ctrl.signal),
        );
        const changed = !snap || room.revision > snap.revision;
        if (changed) labelTries = 0;
        if (
          changed ||
          Date.now() - snapAt > SNAPSHOT_MAX_AGE_MS ||
          (snap && missingLabel(snap) && labelTries++ < LABEL_RETRIES)
        ) {
          ({ data: snap } = await api.analysis.getSnapshot(
            roomId,
            auth(token as string, ctrl.signal),
          ));
          snapAt = Date.now();
          snapKey = JSON.stringify(snap);
        }
        // Rebuild only on change: a fresh view every 10s re-renders the whole room.
        const now = roomKey(room) + snapKey;
        if (now !== seen) {
          seen = now;
          setState({
            kind: "ready",
            room: toView(room, snap as Snapshot),
            token: token as string,
          });
        }
        delay = POLL_MS;
      } catch (e) {
        if (ctrl.signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) {
          dropToken(roomId, token as string);
          setState({
            kind: "no-access",
            removed: true,
            invite: invite.current,
          });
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
