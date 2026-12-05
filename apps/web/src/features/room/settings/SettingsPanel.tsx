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
import { useState } from "react";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { IconButton } from "@/features/ui/controls";
import { todayKst } from "@/features/ui/date";
import { ConfirmDialog } from "@/features/ui/feedback";
import { josa } from "@/features/ui/josa";
import { MetOnCalendar } from "@/features/ui/MetOnCalendar";
import { GhostMark, Name } from "@/features/ui/marks";
import { api, auth } from "@/lib/api";
import { dropToken, personalLink } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { Session } from "../contract";
import { mine, other, partner, type Room } from "../model";
import { FloatingToast, type Notice, Row } from "../shell/chrome";

const FAILED: Notice = { text: "바꾸지 못했어요. 다시 해볼래요?" };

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
  const [picking, setPicking] = useState(false);
  const me = mine(room);
  const them = partner(room);
  const b = them?.nickname;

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
      api.rooms.updateRoom(room.id, { metOn: value }, auth(session.token)),
    );
    if (!ok) setMetOn(null);
  }

  async function copyPersonalLink() {
    try {
      await navigator.clipboard.writeText(personalLink(room.id, session.token));
      setNotice({
        text: "내 링크를 복사했어요. 다른 기기에서 열면 이어서 할 수 있어요",
      });
    } catch {
      setNotice({ text: "복사하지 못했어요. 다시 해볼래요?" });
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
          {/* The 바꾸기 row below opens this one too, anchored here. */}
          <Popover open={picking} onOpenChange={setPicking}>
            <PopoverTrigger
              render={
                <IconButton label="처음 만난 날 수정" className="mb-1 bg-white">
                  <PencilIcon size={18} strokeWidth={2} />
                </IconButton>
              }
            />
            <MetOnCalendar
              value={metOn ?? room.metOn}
              max={todayKst()}
              onPick={(iso) => {
                setPicking(false);
                pickDate(iso);
              }}
            />
          </Popover>
        </div>
        <p className="mt-1 text-[13px] font-medium text-sub">
          이날 전은 '마주칠 뻔한 순간', 후는 '만난 뒤 우리 기록'이에요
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
              <span className="text-sub">아직 안 왔어요</span>
            </>
          )}
        </span>
      </div>

      <div className="mt-5">
        <Row
          icon={<CalendarHeartIcon size={20} strokeWidth={2} />}
          label="처음 만난 날 바꾸기"
          onClick={() => setPicking(true)}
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
                  api.rooms.updateMe(
                    room.id,
                    { aiConsent: false },
                    auth(session.token),
                  ),
                { text: "AI에게 묻기를 껐어요" },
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
          이 방은 <b className="font-bold text-ink">{room.expires}</b>에
          사라져요
        </p>
      </div>

      <ConfirmDialog
        open={confirm === "clear"}
        title={`${b} 자리를 비울까요?`}
        desc={`${b}${josa(b ?? "", "이", "가")} 올린 사진과 채팅 기록이 같이 지워져요.`}
        confirm="비우기"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          if (!them || busy) return;
          await change(
            () =>
              api.rooms.removePartner(room.id, them.id, auth(session.token)),
            { text: "자리를 비웠어요. 새 초대 링크로 다시 부를 수 있어요" },
          );
        }}
      />
      <ConfirmDialog
        open={confirm === "photos"}
        title="내 사진을 모두 지울까요?"
        desc={`올린 사진 ${me.photoCount}장이 지도와 마주칠 뻔한 순간에서 빠져요. 방과 채팅은 그대로예요.`}
        confirm="지우기"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          if (busy) return;
          await change(
            () => api.photos.deleteMyPhotos(room.id, auth(session.token)),
            { text: "내 사진을 모두 지웠어요" },
          );
        }}
      />
      <ConfirmDialog
        open={confirm === "leave"}
        title="방에서 나갈까요?"
        desc="내가 올린 사진과 채팅 기록이 모두 지워져요."
        confirm="나가기"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          if (busy) return;
          setBusy(true);
          try {
            await api.rooms.leaveRoom(room.id, auth(session.token));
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
