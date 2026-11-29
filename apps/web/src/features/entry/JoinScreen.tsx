"use client";

import { motion } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { other, type Who } from "@/features/room/model";
import { RoomLoading } from "@/features/room/RoomLoading";
import { Button, TextField } from "@/features/ui/controls";
import { josa } from "@/features/ui/josa";
import { GhostMark, initial, Mark } from "@/features/ui/marks";
import { rise } from "@/features/ui/motion";
import { ApiError, call, type Schemas } from "@/lib/api";
import { getToken, isRoomId, saveToken } from "@/lib/session";
import { cn } from "@/lib/utils";
import { type GoneKind, GoneScreen } from "./GoneScreen";
import { Onboard } from "./Onboard";

type Preview = Schemas["InvitePreview"];
type State =
  | { kind: "loading"; failing?: boolean }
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

/** 04: the invited person (`/r/{id}/join#i={inviteSecret}`) picks a nickname and enters. */
export function JoinScreen() {
  const { roomId } = useParams<{ roomId: string }>();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  // Bumped to try the preview again after a network error, 5xx or 429.
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` reruns the preview after a transient failure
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
    let timer: ReturnType<typeof setTimeout> | undefined;
    call<Preview>(`/rooms/${roomId}/invite`, {
      headers: { "X-Invite-Secret": secret },
      signal: ctrl.signal,
    })
      .then((preview) =>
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
        // The link may be fine: the API is unreachable, failing or rate-limiting. Try again.
        setState({ kind: "loading", failing: true });
        const limited = e instanceof ApiError && e.status === 429;
        timer = setTimeout(
          () => setAttempt((n) => n + 1),
          limited ? 30_000 : 5_000,
        );
      });
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [roomId, router, attempt]);

  if (state.kind === "gone") return <GoneScreen kind={state.why} />;
  if (state.kind === "loading") return <RoomLoading failing={state.failing} />;
  return (
    <JoinForm
      roomId={roomId}
      preview={state.preview}
      secret={state.secret}
      onGone={(why) => setState({ kind: "gone", why })}
    />
  );
}

function JoinForm({
  roomId,
  preview,
  secret,
  onGone,
}: {
  roomId: string;
  preview: Preview;
  secret: string;
  onGone: (why: GoneKind) => void;
}) {
  const router = useRouter();
  const [nick, setNick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  // The seat I'd take; the inviter holds the other one.
  const me: Who = preview.vacantSlot === "A" ? "a" : "b";
  const host = other(me);
  const inviter = preview.inviterNickname;

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const res = await call<Schemas["JoinRoomResponse"]>(
        `/rooms/${roomId}/participants`,
        {
          method: "POST",
          json: { nickname: nick.trim(), inviteSecret: secret },
        },
      );
      saveToken(roomId, res.token);
      router.replace(`/r/${roomId}`);
    } catch (e) {
      const why = goneOf(e);
      if (why) return onGone(why);
      setBusy(false);
      setError(
        e instanceof ApiError && e.code === "rate_limited"
          ? "잠깐 너무 많이 시도했어. 조금 뒤에 다시 해줘"
          : "들어가지 못했어. 다시 해볼래?",
      );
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
            {josa(inviter, "이", "가")} 너를 초대했어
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
            너는 뭐라고 부를까?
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
            너는 {me === "a" ? "초록 동그라미" : "주황 마름모"}로 표시돼
          </p>
          {error && (
            <p
              role="alert"
              className="mt-2 text-[13px] font-semibold text-error"
            >
              {error}
            </p>
          )}
        </div>
        <div className="mt-auto pt-8">
          <p className="mb-3 text-center text-[13px] font-medium text-sub">
            이미 들어간 적 있다면 내 개인 링크로 열어줘
          </p>
          <Button type="submit" disabled={!nick.trim() || busy}>
            {busy ? "들어가는 중…" : "입장하기"}
          </Button>
        </div>
      </motion.form>
    </Onboard>
  );
}
