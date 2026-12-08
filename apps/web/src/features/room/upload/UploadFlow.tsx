"use client";

import {
  CircleCheckIcon,
  ClockAlertIcon,
  CopyIcon,
  ImageOffIcon,
  ImagePlusIcon,
  MapPinOffIcon,
  SearchIcon,
  SmartphoneIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/features/ui/controls";
import { Toast } from "@/features/ui/feedback";
import { josa } from "@/features/ui/josa";
import { Name } from "@/features/ui/marks";
import { easeOut, pop, press, rise } from "@/features/ui/motion";
import { useIsDesktop } from "@/features/ui/useIsDesktop";
import { ApiError, api, auth } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Session } from "../contract";
import { partner, type Room, type UploadResult, type Who } from "../model";
import { BigNumber, FloatingToast, type Notice } from "../shell/chrome";
import {
  batches,
  canHash,
  makeThumb,
  type Photo,
  parts,
  readMeta,
  type Skip,
} from "./photos";

type Step = "pick" | "reading" | "result";
/** How a run ended: counts for 06c/06d, or why it stopped (`retry`: network/5xx, worth another go). */
type End = UploadResult | "retry" | "failed" | "insecure";

/** 06a pick → 06b reading → 06c/06d result; on failure (S3) back to pick with a retry toast. */
export function UploadFlow({
  room,
  session,
  onDone,
}: {
  room: Room;
  session: Session;
  onDone: () => void;
}) {
  const [step, setStep] = useState<Step>("pick");
  const [files, setFiles] = useState<File[]>([]);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [failed, setFailed] = useState<Notice | null>(null);
  const desktop = useIsDesktop();

  function read(picked: File[]) {
    setFiles(picked);
    setFailed(null);
    setStep("reading");
  }

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 8 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: { duration: 0.2, ease: easeOut },
          }}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
        >
          {/* Mobile: inline at the top of the flow, where a floating toast would cover the sheet's handle and close button. */}
          {step === "pick" && failed && !desktop && (
            <Toast
              action={failed.action}
              onAction={failed.onAction}
              className="mb-4"
            >
              {failed.text}
            </Toast>
          )}
          {step === "pick" && (
            <Pick
              who={room[room.me]?.nickname ?? ""}
              slot={room.me}
              firstMet={room.firstMet}
              mine={room[room.me]?.photoCount ?? 0}
              limit={room.photoLimit}
              onPick={read}
            />
          )}
          {step === "reading" && (
            <Reading
              files={files}
              roomId={room.id}
              session={session}
              onEnd={(end) => {
                if (typeof end === "object") {
                  setResult(end);
                  setStep("result");
                  return;
                }
                setStep("pick");
                setFailed(
                  end === "retry"
                    ? {
                        text: "사진을 올리지 못했어요. 다시 해볼까요?",
                        action: "다시 시도",
                        onAction: () => read(files),
                      }
                    : end === "insecure"
                      ? { text: "사진은 https 주소에서만 올릴 수 있어요" }
                      : { text: "사진을 올리지 못했어요" },
                );
              }}
            />
          )}
          {step === "result" && result && (
            <Result
              upload={result}
              partner={partner(room)?.nickname ?? "상대"}
              firstMet={room.firstMet}
              onHowTo={() => setStep("pick")}
              onMore={() => setStep("pick")}
              onDone={onDone}
            />
          )}
        </motion.div>
      </AnimatePresence>
      {desktop && (
        <FloatingToast notice={failed} onDismiss={() => setFailed(null)} />
      )}
    </>
  );
}

/** Grouped for display: "1,234". */
const count = (n: number) => n.toLocaleString("ko-KR");

function Pick({
  who,
  slot,
  firstMet,
  mine,
  limit,
  onPick,
}: {
  who: string;
  slot: Who;
  /** "2024.03.02" */
  firstMet: string;
  /** Photos I already keep in this room. */
  mine: number;
  limit: number;
  onPick: (files: File[]) => void;
}) {
  const left = Math.max(0, limit - mine);
  return (
    <>
      <p className="mb-3 flex items-center gap-1.5 text-[14px] font-semibold text-sub">
        <Name who={slot}>{who}</Name>
        {josa(who, "으로", "로")} 올리는 중
      </p>
      <h2 className="text-[22px] leading-snug font-bold">
        사진이 많을수록
        <br />더 많이 찾아 드려요
      </h2>
      <p className="mt-2 mb-5 text-[14px] leading-normal font-medium text-sub">
        특히 <span className="tnum font-semibold text-ink">{firstMet}</span>{" "}
        전에 찍은 사진에서 마주칠 뻔한 순간이 나와요. 여행, 맛집, 출퇴근길까지
        몇 년 치를 한꺼번에 골라도 돼요.
      </p>
      <motion.label
        {...press}
        className="flex h-[180px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-[20px] bg-butter transition-colors hover:bg-butter-press has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink has-[:focus-visible]:ring-offset-2"
      >
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            const picked = [...(e.target.files ?? [])];
            // Reset so picking the same photos again still fires onChange.
            e.target.value = "";
            if (picked.length) onPick(picked);
          }}
        />
        <span className="grid size-14 place-items-center rounded-full bg-white/60">
          <ImagePlusIcon size={28} strokeWidth={2} />
        </span>
        <span className="text-[18px] font-bold">사진 고르기</span>
        <span className="tnum text-[13px] font-semibold text-ink/70">
          {mine > 0
            ? `지금 ${count(mine)}장 · ${count(left)}장 더 올릴 수 있어요`
            : `한 번에 여러 장, 최대 ${count(limit)}장까지`}
        </span>
      </motion.label>
      <div className="mt-4 rounded-[20px] bg-muted p-4">
        <div className="flex items-start gap-3">
          <SmartphoneIcon
            size={22}
            strokeWidth={2}
            className="mt-0.5 shrink-0"
          />
          <div className="flex-1">
            <p className="text-[14px] font-semibold">아이폰이라면 꼭!</p>
            <p className="mt-0.5 text-[14px] leading-normal font-medium text-sub">
              사진 고를 때 '옵션' → '위치 포함'을 켜 주세요
            </p>
          </div>
        </div>
        {/* Picture of the iOS photo-picker switch, not a control. */}
        <div
          aria-hidden
          className="mt-3 flex items-center justify-between rounded-[14px] bg-white px-4 py-3"
        >
          <span className="text-[14px] font-semibold">위치 포함</span>
          <span className="flex h-6 w-10 items-center justify-end rounded-full bg-success p-0.5">
            <span className="size-5 rounded-full bg-white" />
          </span>
        </div>
      </div>
      <p className="mt-4 text-center text-[13px] font-medium text-sub">
        위치와 시각만 읽고, 원본은 폰에 남아요
      </p>
    </>
  );
}

const THUMBS = 8;
/** At most this many files decode at once: a full-size bitmap can take tens of MB. */
const DECODING = 4;

/** Reads per picked set, so 다시 시도 re-sends without decoding every photo again. */
const reads = new WeakMap<File[], Promise<(Photo | Skip)[]>>();

function readAll(files: File[], onRead: () => void) {
  let job = reads.get(files);
  if (job) return job;
  const out: (Photo | Skip)[] = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      const read = await readMeta(files[i]);
      out[i] =
        typeof read === "string"
          ? read
          : {
              meta: read.meta,
              thumb: await makeThumb(files[i], read.orientation),
            };
      onRead();
    }
  };
  job = Promise.all(Array.from({ length: DECODING }, worker)).then(() => out);
  job.catch(() => reads.delete(files));
  reads.set(files, job);
  return job;
}

function Reading({
  files,
  roomId,
  session,
  onEnd,
}: {
  files: File[];
  roomId: string;
  session: Session;
  onEnd: (end: End) => void;
}) {
  // `toSend` is null while reading; then the number of photos going up.
  const [p, setP] = useState({
    read: 0,
    sent: 0,
    toSend: null as number | null,
  });
  const [urls, setUrls] = useState<string[]>([]);
  const end = useEffectEvent(onEnd);
  // Effect Events, so a new `session` object from a parent render doesn't restart the upload.
  const send = useEffectEvent((batch: Photo[]) =>
    api.photos.uploadPhotos(roomId, parts(batch), auth(session.token)),
  );
  const refresh = useEffectEvent(() => session.refresh());

  useEffect(() => {
    const made = files.slice(0, THUMBS).map((f) => URL.createObjectURL(f));
    setUrls(made);
    return () => {
      for (const u of made) URL.revokeObjectURL(u);
    };
  }, [files]);

  useEffect(() => {
    let live = true;
    (async () => {
      // dedupeKey needs crypto.subtle; resending can't fix its absence.
      if (!canHash()) return end("insecure");
      try {
        const all = await readAll(files, () =>
          setP((p) => ({ ...p, read: p.read + 1 })),
        );
        const photos = all.filter((r): r is Photo => typeof r === "object");
        const count = (skip: Skip) => all.filter((r) => r === skip).length;
        setP({ read: files.length, sent: 0, toSend: photos.length });
        let ok = 0;
        let errors = 0;
        const shared = new Set<string>();
        for (const batch of batches(photos)) {
          if (!live) return;
          const {
            data: { results },
          } = await send(batch);
          // The room poll refetches the snapshot when revision rose, so the new dots show up.
          refresh();
          for (const r of results) {
            if (r.status === "error") errors++;
            else ok++;
            if (r.sharedWithPartner) shared.add(r.dedupeKey);
          }
          setP((p) => ({ ...p, sent: p.sent + batch.length }));
        }
        if (live)
          end({
            ok,
            shared: shared.size,
            noLocation: count("noLocation"),
            noTime: count("noTime"),
            unreadable: count("unreadable") + errors,
          });
      } catch (e) {
        if (!live) return;
        // 4xx won't change on a resend; 401/404 are the room poll's to show, so poll now.
        const permanent =
          e instanceof ApiError && e.status >= 400 && e.status < 500;
        if (permanent) refresh();
        end(permanent ? "failed" : "retry");
      }
    })();
    return () => {
      live = false;
    };
  }, [files]);

  const total = files.length;
  const sending = p.toSend !== null;
  // Reading and sending each fill half the bar; fewer photos to send only moves it forward.
  const t = (p.read + p.sent) / (total + (p.toSend ?? total));
  const pct = Math.round(t * 100);
  const label = sending ? "올리는 중" : "읽는 중";
  return (
    <>
      <p className="tnum text-[14px] font-semibold text-sub">
        {sending ? p.toSend : total}장 중
      </p>
      <p className="tnum mt-1 text-[40px] leading-none font-extrabold tracking-[-0.03em]">
        {sending ? p.sent : p.read}장
        <span className="ml-1.5 text-[18px] font-bold text-sub">{label}</span>
      </p>
      <div
        role="progressbar"
        aria-label={`사진 ${label}`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-5 h-3 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-butter transition-[width] duration-300"
          style={{ width: `${t * 100}%` }}
        />
      </div>
      <p className="tnum mt-2 text-right text-[13px] font-semibold text-sub">
        {pct}%
      </p>
      <ul className="mt-5 grid grid-cols-4 gap-2">
        {urls.map((src, i) => {
          const lit = i / urls.length < t;
          return (
            <li
              key={src}
              className="relative aspect-square overflow-hidden rounded-[12px] bg-muted"
            >
              {/* biome-ignore lint/performance/noImgElement: blob: previews of picked files, next/image can't optimize them */}
              <motion.img
                src={src}
                alt=""
                initial={false}
                animate={{ opacity: lit ? 1 : 0.3 }}
                className="size-full object-cover"
              />
              {lit && (
                <motion.span
                  variants={pop}
                  initial="hidden"
                  animate="show"
                  className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-white"
                >
                  <CircleCheckIcon
                    size={16}
                    strokeWidth={2}
                    className="text-success"
                  />
                </motion.span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-5 text-center text-[13px] font-medium text-sub">
        창을 닫지 말고 잠깐만 기다려 주세요
      </p>
    </>
  );
}

function Result({
  upload,
  partner,
  firstMet,
  onHowTo,
  onMore,
  onDone,
}: {
  upload: UploadResult;
  /** The partner's nickname, for the shared-photo note. */
  partner: string;
  /** "2024.03.02" */
  firstMet: string;
  onHowTo: () => void;
  onMore: () => void;
  onDone: () => void;
}) {
  const total =
    upload.ok + upload.noLocation + upload.noTime + upload.unreadable;
  const noLocation = total ? upload.noLocation / total : 0;
  return (
    <>
      <motion.span
        variants={pop}
        initial="hidden"
        animate="show"
        className="grid size-10 place-items-center rounded-full bg-heat-1 text-success"
      >
        <CircleCheckIcon size={22} strokeWidth={2} />
      </motion.span>
      <p className="mt-4 text-[14px] font-semibold text-sub">올라간 사진</p>
      <BigNumber n={upload.ok} className="mt-1" />
      {upload.shared > 0 && (
        <motion.div
          variants={rise}
          initial="hidden"
          animate="show"
          className="mt-5 flex gap-3 rounded-[20px] bg-muted p-4"
        >
          <CopyIcon size={22} strokeWidth={2} className="shrink-0" />
          <div>
            <p className="text-[14px] font-bold">
              {partner}님도 올린 사진이{" "}
              <span className="tnum">{upload.shared}</span>장 있어요
            </p>
            <p className="mt-0.5 text-[13px] leading-normal font-medium text-sub">
              같은 사진이라 마주칠 뻔한 순간을 찾을 때는 빼고 봐요
            </p>
          </div>
        </motion.div>
      )}
      {noLocation > 0.3 && (
        <motion.div
          variants={rise}
          initial="hidden"
          animate="show"
          className="mt-5 flex gap-3 rounded-[20px] bg-butter-soft p-4"
        >
          <TriangleAlertIcon
            size={22}
            strokeWidth={2}
            className="shrink-0 text-[#b88a00]"
          />
          <div>
            <p className="text-[14px] font-bold">
              위치 없는 사진이 많아요 ({Math.round(noLocation * 100)}%)
            </p>
            <p className="mt-0.5 text-[13px] leading-normal font-medium text-sub">
              '위치 포함'을 켜고 다시 골라 볼래요?
            </p>
            <button
              type="button"
              onClick={onHowTo}
              className="mt-2 text-[14px] font-bold underline underline-offset-4"
            >
              방법 보기
            </button>
          </div>
        </motion.div>
      )}
      <h3 className="mt-6 mb-1 text-[14px] font-semibold text-sub">
        못 올린 사진
      </h3>
      <ul className="rounded-[20px] border border-line px-4">
        <li className="flex items-start gap-3 border-b border-line py-4">
          <MapPinOffIcon
            size={20}
            strokeWidth={2}
            className="mt-0.5 shrink-0 text-sub"
          />
          <span className="flex-1 text-[16px] font-medium">위치 없음</span>
          <span className="tnum text-[16px] font-bold">
            {upload.noLocation}장
          </span>
        </li>
        <li
          className={cn(
            "flex items-start gap-3 py-4",
            upload.unreadable > 0 && "border-b border-line",
          )}
        >
          <ClockAlertIcon
            size={20}
            strokeWidth={2}
            className="mt-0.5 shrink-0 text-sub"
          />
          <div className="flex-1">
            <p className="text-[16px] font-medium">촬영 시각 없음</p>
            <p className="mt-0.5 text-[13px] leading-normal font-medium text-sub">
              스크린샷이나 메신저에서 저장한 사진이에요
            </p>
          </div>
          <span className="tnum text-[16px] font-bold">{upload.noTime}장</span>
        </li>
        {upload.unreadable > 0 && (
          <li className="flex items-start gap-3 py-4">
            <ImageOffIcon
              size={20}
              strokeWidth={2}
              className="mt-0.5 shrink-0 text-sub"
            />
            <div className="flex-1">
              <p className="text-[16px] font-medium">읽을 수 없는 사진</p>
              <p className="mt-0.5 text-[13px] leading-normal font-medium text-sub">
                파일이 손상됐거나 형식이 맞지 않아요
              </p>
            </div>
            <span className="tnum text-[16px] font-bold">
              {upload.unreadable}장
            </span>
          </li>
        )}
      </ul>
      <motion.div
        variants={rise}
        initial="hidden"
        animate="show"
        className="mt-6 flex gap-3 rounded-[20px] bg-muted p-4"
      >
        <SearchIcon size={22} strokeWidth={2} className="shrink-0" />
        <div>
          <p className="text-[14px] font-bold">더 올릴수록 더 많이 찾아요</p>
          <p className="mt-0.5 text-[13px] leading-normal font-medium text-sub">
            <span className="tnum">{firstMet}</span> 전 사진이 많을수록 마주칠
            뻔한 순간을 찾을 가능성이 커져요
          </p>
        </div>
      </motion.div>
      <Button onClick={onDone} className="mt-6">
        지도에서 보기
      </Button>
      <Button kind="secondary" onClick={onMore} className="mt-3">
        사진 더 올리기
      </Button>
    </>
  );
}
