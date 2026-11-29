"use client";

import {
  CalendarHeartIcon,
  ClockIcon,
  ImageMinusIcon,
  LinkIcon,
  LogOutIcon,
  PencilIcon,
  SparklesIcon,
  UserMinusIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { IconButton } from "@/features/ui/controls";
import { ConfirmDialog } from "@/features/ui/feedback";
import { josa } from "@/features/ui/josa";
import { GhostMark, Name } from "@/features/ui/marks";
import { call } from "@/lib/api";
import { dropToken, personalLink } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { Session } from "../contract";
import { mine, other, partner, type Room } from "../model";
import { FloatingToast, type Notice, Row } from "../shell/chrome";

const FAILED: Notice = { text: "못 바꿨어. 다시 해볼래?" };

/** 10 방 설정, with the 10a 자리 비우기 / 10b 방 나가기 confirms. */
export function SettingsPanel({
  room,
  session,
}: {
  room: Room;
  session: Session;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<"clear" | "photos" | "leave" | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // The picked date shows at once, until the poll brings it back saved (or a newer one).
  const [metOn, setMetOn] = useState<string | null>(null);
  const [seenMetOn, setSeenMetOn] = useState(room.metOn);
  if (room.metOn !== seenMetOn) {
    setSeenMetOn(room.metOn);
    setMetOn(null);
  }
  const dateInput = useRef<HTMLInputElement>(null);
  const me = mine(room);
  const them = partner(room);
  const b = them?.nickname;
  const base = `/rooms/${room.id}`;

  /** Runs one change against the API, then polls so every tab sees it. */
  async function change(run: () => Promise<unknown>, done?: Notice) {
    setBusy(true);
    try {
      await run();
      session.refresh();
      if (done) setNotice(done);
      return true;
    } catch {
      setNotice(FAILED);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function pickDate(value: string) {
    if (!value || value === room.metOn) return;
    setMetOn(value);
    const ok = await change(() =>
      call(base, {
        method: "PATCH",
        token: session.token,
        json: { metOn: value },
      }),
    );
    if (!ok) setMetOn(null);
  }

  async function copyPersonalLink() {
    try {
      await navigator.clipboard.writeText(personalLink(room.id, session.token));
      setNotice({
        text: "내 링크를 복사했어. 다른 기기에서 열면 이어서 할 수 있어",
      });
    } catch {
      setNotice({ text: "복사가 안 됐어. 다시 해볼래?" });
    }
  }

  const shown = (metOn ?? room.metOn).replaceAll("-", ".");

  return (
    <>
      <div className="rounded-[20px] bg-butter-soft p-5">
        <p className="flex items-center gap-1.5 text-[14px] font-semibold text-sub">
          <CalendarHeartIcon size={18} strokeWidth={2} /> 처음 만난 날
        </p>
        <div className="mt-1 flex items-end justify-between">
          <p className="tnum text-[40px] leading-tight font-extrabold tracking-[-0.03em]">
            {shown}
          </p>
          <IconButton
            label="처음 만난 날 수정"
            onClick={() => dateInput.current?.showPicker?.()}
            className="mb-1 bg-white"
          >
            <PencilIcon size={18} strokeWidth={2} />
          </IconButton>
          <input
            ref={dateInput}
            type="date"
            tabIndex={-1}
            aria-hidden
            className="sr-only"
            max={new Date().toLocaleDateString("sv-SE")}
            value={metOn ?? room.metOn}
            onChange={(e) => pickDate(e.target.value)}
          />
        </div>
        <p className="mt-1 text-[13px] font-medium text-sub">
          이날 전은 '스친 순간', 후는 '만난 뒤 우리 기록'이야
        </p>
      </div>

      <h3 className="mt-6 mb-1 text-[14px] font-semibold text-sub">우리 둘</h3>
      <div className="flex gap-2">
        <span
          className={cn(
            "flex h-11 flex-1 items-center justify-center gap-2 rounded-[14px] text-[14px] font-semibold",
            room.me === "a" ? "bg-a-soft" : "bg-b-soft",
          )}
        >
          <Name who={room.me}>{me.nickname}</Name>
          <span className="text-sub">(나)</span>
        </span>
        <span
          className={cn(
            "flex h-11 flex-1 items-center justify-center gap-2 rounded-[14px] text-[14px] font-semibold",
            room.me === "a" ? "bg-b-soft" : "bg-a-soft",
          )}
        >
          {b ? (
            <Name who={other(room.me)}>{b}</Name>
          ) : (
            <>
              <GhostMark className="size-2.5 rounded-[3px]" />
              <span className="text-sub">아직 안 왔어</span>
            </>
          )}
        </span>
      </div>

      <div className="mt-5">
        <Row
          icon={<CalendarHeartIcon size={20} strokeWidth={2} />}
          label="처음 만난 날 바꾸기"
          onClick={() => dateInput.current?.showPicker?.()}
        />
        <Row
          icon={<LinkIcon size={20} strokeWidth={2} />}
          label="내 다른 기기에서 이어하기 링크 복사"
          onClick={copyPersonalLink}
        />
        {me.aiConsent && (
          <Row
            icon={<SparklesIcon size={20} strokeWidth={2} />}
            label="AI에게 묻기 끄기"
            onClick={() =>
              !busy &&
              change(
                () =>
                  call(`${base}/participants/me`, {
                    method: "PATCH",
                    token: session.token,
                    json: { aiConsent: false },
                  }),
                { text: "AI에게 묻기를 껐어" },
              )
            }
          />
        )}
        {me.photoCount > 0 && (
          <Row
            icon={<ImageMinusIcon size={20} strokeWidth={2} />}
            label="내 사진 모두 지우기"
            onClick={() => setConfirm("photos")}
          />
        )}
        {them && (
          <Row
            icon={<UserMinusIcon size={20} strokeWidth={2} />}
            label={`${b} 자리 비우기`}
            onClick={() => setConfirm("clear")}
          />
        )}
        <Row
          icon={<LogOutIcon size={20} strokeWidth={2} />}
          label="방 나가기"
          tone="error"
          onClick={() => setConfirm("leave")}
        />
      </div>

      <div className="mt-5 flex items-center gap-2 rounded-[14px] bg-muted px-4 py-3">
        <ClockIcon size={18} strokeWidth={2} className="text-sub" />
        <p className="tnum text-[14px] font-medium text-sub">
          이 방은 <b className="font-bold text-ink">{room.expires}</b>에 사라져
        </p>
      </div>

      <ConfirmDialog
        open={confirm === "clear"}
        title={`${b} 자리를 비울까?`}
        desc={`${b}${josa(b ?? "", "이", "가")} 올린 사진과 채팅 기록이 같이 지워져.`}
        confirm="비우기"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          if (!them || busy) return;
          await change(
            () =>
              call(`${base}/participants/${them.id}`, {
                method: "DELETE",
                token: session.token,
              }),
            { text: "자리를 비웠어. 새 초대 링크로 다시 부를 수 있어" },
          );
        }}
      />
      <ConfirmDialog
        open={confirm === "photos"}
        title="내 사진을 모두 지울까?"
        desc={`올린 사진 ${me.photoCount}장이 지도와 스친 순간에서 빠져. 방과 채팅은 그대로야.`}
        confirm="지우기"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          if (busy) return;
          await change(
            () =>
              call(`${base}/participants/me/photos`, {
                method: "DELETE",
                token: session.token,
              }),
            { text: "내 사진을 모두 지웠어" },
          );
        }}
      />
      <ConfirmDialog
        open={confirm === "leave"}
        title="방에서 나갈래?"
        desc="내가 올린 사진과 채팅 기록이 모두 지워져."
        confirm="나가기"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          if (busy) return;
          setBusy(true);
          try {
            await call(`${base}/participants/me`, {
              method: "DELETE",
              token: session.token,
            });
            dropToken(room.id, session.token);
            router.push("/");
          } catch {
            setBusy(false);
            setNotice(FAILED);
          }
        }}
      />
      <FloatingToast notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}
