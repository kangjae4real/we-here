"use client";

import { AnimatePresence, motion } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useState } from "react";
import { other, type Who } from "@/features/room/model";
import { RoomLoading } from "@/features/room/RoomLoading";
import { Button, TextField } from "@/features/ui/controls";
import { Toast } from "@/features/ui/feedback";
import { GhostMark, initial, Mark } from "@/features/ui/marks";
import { rise } from "@/features/ui/motion";
import { ApiError, api, type InvitePreview as Preview } from "@/lib/api";
import { getToken, isRoomId, saveToken } from "@/lib/session";
import { cn } from "@/lib/utils";
import { type GoneKind, GoneScreen } from "./GoneScreen";
import { Onboard } from "./Onboard";

type State =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "ready"; preview: Preview; secret: string }
  | { kind: "gone"; why: GoneKind };

/** Which screen a failed invite or join call ends on. */
function goneOf(e: unknown): GoneKind | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === "room_full") return "full";
  if (e.code === "invite_invalid") return "invite-invalid";
  if (e.status === 404) return "expired";
  return null;
}

type Notice = { text: string; n: number };

/** The toast for a call that failed for a reason other than a gone screen. A new `n` re-shows
 * it (and restarts its timer) when the same failure happens twice. */
const failed =
  (e: unknown) =>
  (prev: Notice | null): Notice => ({
    text:
      e instanceof ApiError && e.code === "rate_limited"
        ? "잠깐 너무 많이 시도했어요. 조금 뒤에 다시 해 주세요"
        : "들어가지 못했어요. 잠시 뒤에 다시 해 주세요",
    n: (prev?.n ?? 0) + 1,
  });

/** 04: the invited person (`/r/{id}/join#i={inviteSecret}`) picks a nickname and enters. */
export function JoinScreen() {
  const { roomId } = useParams<{ roomId: string }>();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [toast, setToast] = useState<Notice | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // cacheComponents keeps this page (hidden) after joining; if it's shown again, start over
  // instead of showing a busy form or an old toast.
  useLayoutEffect(
    () => () => {
      setState({ kind: "loading" });
      setToast(null);
    },
    [],
  );

  useEffect(() => {
    if (!isRoomId(roomId)) {
      setState({ kind: "gone", why: "expired" });
      return;
    }
    // Already in this room on this device: skip joining, so nobody takes the partner's seat by
    // mistake. The invite goes along: if that token turns out dead, the room sends us back here.
    if (getToken(roomId)) {
      router.replace(`/r/${roomId}${location.hash}`);
      return;
    }
    const secret = new URLSearchParams(location.hash.slice(1)).get("i");
    if (!secret) {
      setState({ kind: "gone", why: "no-access" });
      return;
    }
    const ctrl = new AbortController();
    api.rooms
      .getInvitePreview(roomId, {
        headers: { "X-Invite-Secret": secret },
        signal: ctrl.signal,
      })
      .then(({ data: preview }) =>
        setState(
          preview.status === "full"
            ? { kind: "gone", why: "full" }
            : { kind: "ready", preview, secret },
        ),
      )
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        const why = goneOf(e);
        if (why) return setState({ kind: "gone", why });
        // No automatic retry: say why, and the person reloads when they want to.
        setState({ kind: "failed" });
        setToast(failed(e));
      });
    return () => ctrl.abort();
  }, [roomId, router]);

  if (state.kind === "gone") return <GoneScreen kind={state.why} />;
  return (
    <>
      {state.kind === "loading" ? (
        <RoomLoading />
      ) : state.kind === "failed" ? (
        <div className="flex h-dvh items-center justify-center bg-land text-[14px] font-medium text-sub">
          초대 정보를 불러오지 못했어요
        </div>
      ) : (
        <JoinForm
          roomId={roomId}
          preview={state.preview}
          secret={state.secret}
          onGone={(why) => setState({ kind: "gone", why })}
          onFail={(e) => setToast(failed(e))}
        />
      )}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-5 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-50 md:right-[60px] md:left-auto md:w-[400px]"
      >
        <AnimatePresence>
          {toast && <Toast key={toast.n}>{toast.text}</Toast>}
        </AnimatePresence>
      </div>
    </>
  );
}

function JoinForm({
  roomId,
  preview,
  secret,
  onGone,
  onFail,
}: {
  roomId: string;
  preview: Preview;
  secret: string;
  onGone: (why: GoneKind) => void;
  onFail: (e: unknown) => void;
}) {
  const router = useRouter();
  const [nick, setNick] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useId();
  // The seat I'd take; the inviter holds the other one.
  const me: Who = preview.vacantSlot === "A" ? "a" : "b";
  const host = other(me);
  const inviter = preview.inviterNickname;

  async function join() {
    setBusy(true);
    try {
      const { data: res } = await api.rooms.joinRoom(roomId, {
        nickname: nick.trim(),
        inviteSecret: secret,
      });
      saveToken(roomId, res.token);
      router.replace(`/r/${roomId}`);
    } catch (e) {
      const why = goneOf(e);
      if (why) return onGone(why);
      setBusy(false);
      // Closes the mobile keyboard, which would cover the toast.
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      onFail(e);
    }
  }

  return (
    <Onboard>
      <motion.form
        variants={rise}
        className="flex flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (nick.trim() && !busy) join();
        }}
      >
        <div className="flex flex-col items-center text-center">
          <span
            aria-hidden
            className="relative mb-6 flex h-16 w-[120px] items-center justify-center"
          >
            <span
              className={cn(
                "absolute left-2 grid size-14 place-items-center rounded-full border-4 border-bg text-[18px] font-bold text-white",
                host === "a" ? "bg-a" : "bg-b",
              )}
            >
              {initial(inviter)}
            </span>
            <span className="absolute right-2 grid size-14 place-items-center">
              <GhostMark className="size-10 rounded-[11px]" />
            </span>
          </span>
          <p className="text-[16px] font-semibold text-sub">
            <span className={host === "a" ? "text-a" : "text-b"}>
              {inviter}
            </span>
            님이 초대했어요
          </p>
          <h1 className="mt-1 text-[32px] leading-[1.3] font-extrabold">
            {preview.name}
          </h1>
        </div>
        <div className="mt-12">
          <label
            htmlFor={`${id}-nick`}
            className="mb-2 block text-[14px] font-semibold"
          >
            뭐라고 불러 드릴까요?
          </label>
          <TextField
            id={`${id}-nick`}
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            placeholder="도윤"
            maxLength={10}
            autoComplete="nickname"
            readOnly={busy}
            aria-describedby={`${id}-hint`}
            icon={<Mark who={me} size={14} />}
          />
          <p
            id={`${id}-hint`}
            className="mt-2 text-[13px] font-medium text-sub"
          >
            {me === "a" ? "초록 동그라미" : "주황 마름모"}로 표시돼요
          </p>
        </div>
        <div className="mt-auto pt-8">
          <p className="mb-3 text-center text-[13px] font-medium text-sub">
            이미 들어간 적 있다면 내 개인 링크로 열어 주세요
          </p>
          <Button type="submit" disabled={!nick.trim() || busy}>
            {busy ? "들어가는 중…" : "입장하기"}
          </Button>
        </div>
      </motion.form>
    </Onboard>
  );
}
