"use client";

import {
  ClockIcon,
  ImageIcon,
  ImagePlusIcon,
  KeyRoundIcon,
  MapPinIcon,
  Share2Icon,
  SparkleIcon,
  XIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useState, useSyncExternalStore } from "react";
import { Button, LinkBox } from "@/features/ui/controls";
import { ConfirmDialog, EmptyBlock } from "@/features/ui/feedback";
import { GhostMark, Mark, Name } from "@/features/ui/marks";
import { rise } from "@/features/ui/motion";
import { api, auth } from "@/lib/api";
import { inviteLink, personalLink } from "@/lib/session";
import type { Session } from "../contract";
import { other, type Person, partner, type Room } from "../model";
import { BigNumber, FloatingToast, type Notice, Row } from "../shell/chrome";

/** 05 기록 tab, or the S1 (no photos) / S2 (partner not joined) empty states. */
export function RecordsPanel({
  room,
  session,
  onUpload,
}: {
  room: Room;
  session: Session;
  onUpload: () => void;
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  return (
    <>
      <SaveLink roomId={room.id} token={session.token} notify={setNotice} />
      <Records
        room={room}
        session={session}
        onUpload={onUpload}
        notify={setNotice}
      />
      {/* Up here, so a toast outlives the view that raised it (deleting the last photo empties the tab). */}
      <FloatingToast notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}

function Records({
  room,
  session,
  onUpload,
  notify,
}: {
  room: Room;
  session: Session;
  onUpload: () => void;
  notify: (notice: Notice) => void;
}) {
  const [doomed, setDoomed] = useState<string | null>(null);
  if (!partner(room)) return <Waiting room={room} />;
  if (room.points.length === 0)
    return (
      <div className="pt-6 md:pt-[180px]">
        <EmptyBlock
          icon={<ImagePlusIcon size={24} strokeWidth={2} />}
          title="아직 사진이 없어요"
          desc="첫 사진을 올려 볼까요?"
        >
          <Button onClick={onUpload}>사진 고르기</Button>
        </EmptyBlock>
      </div>
    );

  return (
    <div>
      <div className="grid grid-cols-2 gap-4 pt-2">
        {(["a", "b"] as const).map((who) => {
          // Both seats are taken past the S2 check above.
          const p = room[who] as Person;
          return (
            <div key={who}>
              <Name who={who} className="text-[14px] font-semibold">
                {p.nickname}
              </Name>
              <BigNumber n={p.photoCount} className="mt-1" />
            </div>
          );
        })}
      </div>
      <div className="my-3 h-px bg-line" />
      <Row
        icon={<ClockIcon size={20} strokeWidth={2} />}
        label="가장 오래된 사진"
        value={room.records.oldest}
      />
      <Row
        icon={<SparkleIcon size={20} strokeWidth={2} />}
        label="가장 최근 사진"
        value={room.records.latest}
      />
      <Row
        icon={<MapPinIcon size={20} strokeWidth={2} />}
        label="만난 뒤 다녀간 곳"
        value={`${room.records.placesTogether}곳`}
      />
      <Button
        onClick={onUpload}
        icon={<ImagePlusIcon size={20} strokeWidth={2} />}
        className="mt-3"
      >
        사진 더 올리기
      </Button>
      <PhotoGrid room={room} onDelete={setDoomed} />
      <ConfirmDialog
        open={doomed !== null}
        title="이 사진을 지울까요?"
        desc="지도와 마주칠 뻔한 순간에서도 빠져요."
        confirm="지우기"
        danger
        onCancel={() => setDoomed(null)}
        onConfirm={async () => {
          const id = doomed;
          setDoomed(null);
          if (!id) return;
          try {
            await api.photos.deletePhoto(room.id, id, auth(session.token));
            session.refresh();
            notify({ text: "사진을 지웠어요" });
          } catch {
            notify({ text: "지우지 못했어요. 다시 해볼래요?" });
          }
        }}
      />
    </div>
  );
}

const FIRST_PAGE = 12;
const PAGE = 24;

/**
 * Every photo in the room, newest upload first. Rooms can hold thousands, so tiles come
 * in pages and thumbnails load as they scroll into view.
 */
function PhotoGrid({
  room,
  onDelete,
}: {
  room: Room;
  onDelete: (photoId: string) => void;
}) {
  const [shown, setShown] = useState(FIRST_PAGE);
  const left = room.photos.length - shown;
  return (
    <section>
      <h3 className="mt-7 mb-2 text-[14px] font-semibold text-sub">
        올린 사진 <span className="tnum">{room.photos.length}</span>장
      </h3>
      <ul className="grid grid-cols-3 gap-2">
        {room.photos.slice(0, shown).map((p, i) => (
          <motion.li
            key={p.id}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, delay: 0.1 + (i % PAGE) * 0.02 }}
            className="relative aspect-square overflow-hidden rounded-[12px] bg-muted"
          >
            {p.src ? (
              // biome-ignore lint/performance/noImgElement: signed 320px API thumbnails, nothing left to optimize in a 120px tile
              <img
                src={p.src}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-full object-cover"
              />
            ) : (
              <span className="grid size-full place-items-center text-disabled">
                <ImageIcon size={24} strokeWidth={2} />
              </span>
            )}
            <span className="absolute top-1.5 left-1.5">
              <Mark who={p.who} size={14} />
            </span>
            {p.who === room.me && (
              <button
                type="button"
                aria-label="이 사진 지우기"
                onClick={() => onDelete(p.id)}
                className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-ink/60 text-white outline-none hover:bg-ink/80 focus-visible:ring-2 focus-visible:ring-white"
              >
                <XIcon size={14} strokeWidth={2.5} />
              </button>
            )}
          </motion.li>
        ))}
      </ul>
      {left > 0 && (
        <Button
          kind="secondary"
          className="mt-3"
          onClick={() => setShown((n) => n + PAGE)}
        >
          더 보기 <span className="tnum">({left}장 남음)</span>
        </Button>
      )}
    </section>
  );
}

/**
 * This device holds the only key to my seat (design: 토큰 보관), so right after making or
 * joining a room ask, strongly, to keep my personal link somewhere else. Shown until copied
 * or dismissed.
 */
function SaveLink({
  roomId,
  token,
  notify,
}: {
  roomId: string;
  token: string;
  notify: (notice: Notice) => void;
}) {
  const key = `we-here:link-saved:${roomId}`;
  // The room screen only renders on the client, after its data loads.
  const [saved, setSaved] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  const url = personalLink(roomId, token);

  function done() {
    try {
      localStorage.setItem(key, "1");
    } catch {}
    setSaved(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      notify({ text: "내 링크를 복사했어요. 카톡 나와의 채팅에 보내 두세요" });
      done();
    } catch {
      notify({ text: "복사하지 못했어요. 링크를 길게 눌러 복사해 주세요" });
    }
  }

  return (
    <>
      {!saved && (
        <div className="mb-4 rounded-[20px] bg-butter-soft p-4">
          <p className="flex items-center gap-1.5 text-[14px] font-bold">
            <KeyRoundIcon size={18} strokeWidth={2} /> 내 링크를 저장해 두세요
          </p>
          <p className="mt-1 text-[13px] leading-normal font-medium text-sub">
            이 방은 이 브라우저에서만 열려요. 다른 폰이나 브라우저에서
            이어하려면 이 링크로 열어 주세요
          </p>
          <div className="mt-3">
            <LinkBox url={url.replace(/^https?:\/\//, "")} onCopy={copy} />
          </div>
          <button
            type="button"
            onClick={() => {
              done();
              notify({
                text: "아래 '내 링크 복사'에서 언제든 다시 복사할 수 있어요",
              });
            }}
            className="mt-2 text-[13px] font-semibold text-sub underline underline-offset-4"
          >
            나중에 할게요
          </button>
        </div>
      )}
      {/* Closing the card must not lose the link: it stays one tap away. */}
      {saved && (
        <div className="mb-2">
          <Row
            icon={<KeyRoundIcon size={20} strokeWidth={2} />}
            label="내 링크 복사"
            value="다른 기기에서 이어하기"
            onClick={copy}
          />
        </div>
      )}
    </>
  );
}

const noop = () => () => {};

/** S2: invite link for the partner who hasn't joined yet (or a new one after someone left). */
function Waiting({ room }: { room: Room }) {
  const url = useSyncExternalStore(
    noop,
    () => (room.inviteSecret ? inviteLink(room.id, room.inviteSecret) : ""),
    () => "",
  );
  const [notice, setNotice] = useState<Notice | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ text: "링크를 복사했어요" });
    } catch {
      // No clipboard (plain-http LAN testing) or permission denied.
      setNotice({ text: "복사하지 못했어요. 링크를 길게 눌러 복사해 주세요" });
    }
  }

  async function share() {
    if (!("share" in navigator)) return copy();
    // Dismissing the share sheet rejects; that's not an error worth showing.
    await navigator.share({ title: "우리, 여기", url }).catch(() => {});
  }

  return (
    <motion.div
      variants={rise}
      initial="hidden"
      animate="show"
      className="flex flex-col items-center pt-6 text-center md:pt-[140px]"
    >
      <span className="mb-4 grid size-14 place-items-center">
        <GhostMark className="size-10 rounded-[11px]" />
      </span>
      <p className="text-[18px] font-bold">상대가 아직 안 들어왔어요</p>
      <p className="mt-1.5 text-[14px] font-medium text-sub">
        들어오면 {other(room.me) === "b" ? "주황 마름모" : "초록 동그라미"}가
        지도에 생겨요
      </p>
      <div className="mt-6 w-full">
        <LinkBox url={url.replace(/^https?:\/\//, "")} onCopy={copy} />
      </div>
      <Button
        onClick={share}
        icon={<Share2Icon size={20} strokeWidth={2} />}
        className="mt-3"
      >
        링크 다시 보내기
      </Button>
      <FloatingToast notice={notice} onDismiss={() => setNotice(null)} />
    </motion.div>
  );
}
