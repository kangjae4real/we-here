"use client";

import { ImageIcon, MapPinIcon, XIcon } from "lucide-react";
import { Name } from "@/features/ui/marks";
import type { PhotoPoint } from "../model";

/** The photo behind a tapped map dot: who took it, when, and where. */
export function PickedPhoto({
  point,
  nickname,
  onClose,
}: {
  point: PhotoPoint;
  nickname: string;
  onClose: () => void;
}) {
  return (
    <section
      aria-label="고른 사진"
      className="pointer-events-auto flex w-full max-w-[360px] items-center gap-3 rounded-[20px] bg-white p-3 shadow-soft"
    >
      <span className="size-16 shrink-0 overflow-hidden rounded-[12px] bg-muted">
        {point.src ? (
          // biome-ignore lint/performance/noImgElement: signed 320px API thumbnail shown at 64px
          <img
            src={point.src}
            alt=""
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <span className="grid size-full place-items-center text-disabled">
            <ImageIcon size={22} strokeWidth={2} />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <Name who={point.who} className="text-[13px] font-semibold">
          {nickname}
        </Name>
        <p className="tnum mt-0.5 text-[15px] font-semibold text-ink">
          {point.taken}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-[13px] text-sub">
          <MapPinIcon size={13} strokeWidth={2} className="shrink-0" />
          <span className="truncate">{point.place}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="사진 닫기"
        className="grid size-10 shrink-0 place-items-center self-start rounded-full text-sub transition-colors hover:bg-muted"
      >
        <XIcon size={18} strokeWidth={2} />
      </button>
    </section>
  );
}
