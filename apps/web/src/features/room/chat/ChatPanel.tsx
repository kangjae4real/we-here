"use client";

import {
  ArrowRightIcon,
  CopyIcon,
  HourglassIcon,
  RotateCwIcon,
  SendIcon,
  SparkleIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button, Chip, TextField } from "@/features/ui/controls";
import { Name } from "@/features/ui/marks";
import { blink, press, spring } from "@/features/ui/motion";
import { cn } from "@/lib/utils";
import type { Chat } from "../contract";
import {
  type ChatMessage,
  partner,
  type Room,
  suggestedQuestions,
  type Who,
} from "../model";
import { FloatingToast, type Notice } from "../shell/chrome";

const ICON = { size: 14, strokeWidth: 2 } as const;
// Stretches a pill's hit area to 44px tall without changing how it looks.
const HIT = "relative after:absolute after:inset-x-0";
const SOFT = { a: "bg-a-soft", b: "bg-b-soft" } as const;
const REQUEST =
  "우리 방 채팅 탭에서 'AI에게 묻기 켜기' 눌러줄래? 둘 다 켜야 우리 기록에 대해 AI한테 물어볼 수 있어";
const enter = {
  initial: { opacity: 0, y: 16, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: spring,
};

/** 09 채팅 tab body. `onEvidence(i)` opens moment i's replay card. */
export function ChatPanel({
  room,
  chat,
  onEvidence,
}: {
  room: Room;
  chat: Chat;
  onEvidence: (momentIndex: number) => void;
}) {
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [allowing, setAllowing] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const off = chat.limited !== null || chat.consent !== null;
  const busy = chat.typing || off;
  const last = chat.messages.at(-1);
  const them = partner(room);
  const until = new Date(chat.quota.resetAt).toLocaleTimeString("ko-KR", {
    hour: "numeric",
    minute: "2-digit",
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on each new message and as the answer streams in
  useEffect(() => {
    const el = listRef.current;
    el?.scrollTo({
      top: el.scrollHeight,
      behavior: reduce ? "auto" : "smooth",
    });
  }, [chat.messages.length, last?.text, last?.streaming]);

  async function allow() {
    setAllowing(true);
    if (!(await chat.allowAi())) setNotice({ text: "못 켰어. 다시 해볼래?" });
    setAllowing(false);
  }

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(REQUEST);
      setNotice({ text: "부탁 문구를 복사했어. 상대에게 보내줘" });
    } catch {
      setNotice({ text: "복사가 안 됐어. 다시 해볼래?" });
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex items-center justify-end">
        <span className="tnum text-[11px] font-semibold text-sub">
          이번 1시간 {chat.quota.used}/{chat.quota.limit}
        </span>
      </div>

      <div
        ref={listRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-3 md:min-h-[360px]"
      >
        <Bubble from="ai">안녕! 우리 기록에 대해 뭐든 물어봐</Bubble>
        <div className="flex flex-col items-start gap-2 pl-9">
          {suggestedQuestions.map((q) => (
            <Chip
              key={q}
              disabled={busy}
              onClick={() => chat.ask(q)}
              className={cn(
                HIT,
                "after:-inset-y-1 disabled:pointer-events-none disabled:opacity-60",
              )}
            >
              <SparkleIcon {...ICON} className="text-butter-press" />
              {q}
            </Chip>
          ))}
        </div>

        <div aria-live="polite" className="flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {chat.messages.map((m) => (
              <motion.div
                key={m.id}
                {...enter}
                aria-busy={m.streaming || undefined}
                style={{
                  originX: m.role === "user" && m.who === room.me ? 1 : 0,
                }}
              >
                <Message
                  m={m}
                  room={room}
                  // -1 when the moment is gone (empty / no-moments rooms): no dead replay link.
                  moment={room.moments.findIndex((x) => x.id === m.evidence)}
                  busy={busy}
                  onEvidence={onEvidence}
                  onRetry={chat.retry}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {chat.consent === "me" ? (
        <motion.div
          {...enter}
          className="mb-3 rounded-[16px] bg-butter-soft p-4"
        >
          <p className="flex items-center gap-1.5 text-[15px] font-bold">
            <SparklesIcon size={18} strokeWidth={2} className="shrink-0" />둘 다
            켜야 AI에게 물어볼 수 있어
          </p>
          <p className="mt-1 text-[13px] leading-normal font-medium text-sub">
            장소 이름, 날짜, 거리 요약이 AI 제공자에게 전송돼. 사진과 정확한
            좌표는 보내지 않아
          </p>
          <Button
            size="md"
            className="mt-3"
            disabled={allowing}
            onClick={allow}
          >
            AI에게 묻기 켜기
          </Button>
        </motion.div>
      ) : chat.consent === "partner" ? (
        <motion.div
          {...enter}
          className="mb-3 rounded-[16px] bg-butter-soft p-4"
        >
          <p className="flex items-center gap-1.5 text-[15px] font-bold">
            <HourglassIcon size={18} strokeWidth={2} className="shrink-0" />
            상대의 동의를 기다리는 중
          </p>
          <p className="mt-1 text-[13px] leading-normal font-medium text-sub">
            {them
              ? `${them.nickname}도 AI에게 묻기를 켜면 물어볼 수 있어`
              : "상대가 들어와서 AI에게 묻기를 켜면 물어볼 수 있어"}
          </p>
          <Button
            kind="secondary"
            size="md"
            className="mt-3"
            icon={<CopyIcon size={18} strokeWidth={2} />}
            onClick={copyRequest}
          >
            부탁 문구 복사
          </Button>
        </motion.div>
      ) : (
        chat.limited && (
          <motion.div
            {...enter}
            className="mb-3 flex items-center gap-3 rounded-[16px] bg-butter-soft px-4 py-3"
          >
            <HourglassIcon size={20} strokeWidth={2} className="shrink-0" />
            <p className="text-[14px] font-semibold">
              {chat.limited === "day"
                ? "오늘은 여기까지! 내일 또 이야기하자"
                : `이번 1시간은 여기까지! ${until}부터 다시 물어볼 수 있어`}
            </p>
          </motion.div>
        )
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim() || busy) return;
          chat.ask(draft);
          setDraft("");
        }}
      >
        <TextField
          aria-label="우리 기록에 대해 물어볼 내용"
          placeholder={
            chat.consent
              ? "둘 다 AI에게 묻기를 켜면 물어볼 수 있어"
              : chat.limited === "day"
                ? "내일 다시 물어볼 수 있어"
                : chat.limited
                  ? `${until}부터 다시 물어볼 수 있어`
                  : "우리 기록에 대해 물어봐"
          }
          enterKeyHint="send"
          maxLength={200}
          autoComplete="off"
          disabled={off}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className={cn("pr-1.5", off && "opacity-70")}
          icon={
            <motion.button
              type="submit"
              aria-label="보내기"
              disabled={off}
              {...press}
              className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-butter text-ink transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:pointer-events-none disabled:bg-line disabled:text-disabled"
            >
              <SendIcon size={20} strokeWidth={2} />
            </motion.button>
          }
        />
      </form>
      <FloatingToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}

function AiAvatar({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full bg-butter-soft text-[10px] font-extrabold",
        className,
      )}
    >
      AI
    </span>
  );
}

function Bubble({
  from,
  who = "a",
  name,
  children,
}: {
  from: "me" | "them" | "ai";
  /** Slot color of a question. */
  who?: Who;
  /** The partner's nickname, above their question. */
  name?: string;
  children: ReactNode;
}) {
  if (from === "me")
    return (
      <div className="flex justify-end">
        <p
          className={cn(
            "max-w-[78%] rounded-[20px] rounded-br-[6px] px-4 py-3 text-[15px] leading-normal font-medium text-ink",
            SOFT[who],
          )}
        >
          {children}
        </p>
      </div>
    );
  if (from === "them")
    return (
      <div className="flex flex-col items-start gap-1">
        {name && (
          <Name who={who} className="text-[12px] font-semibold">
            {name}
          </Name>
        )}
        <p
          className={cn(
            "max-w-[78%] rounded-[20px] rounded-tl-[6px] px-4 py-3 text-[15px] leading-normal font-medium text-ink",
            SOFT[who],
          )}
        >
          {children}
        </p>
      </div>
    );
  return (
    <div className="flex items-start gap-2">
      <AiAvatar className="mt-1" />
      <div className="max-w-[82%] rounded-[20px] rounded-tl-[6px] border border-line bg-white px-4 py-3 text-[15px] leading-normal font-medium">
        {children}
      </div>
    </div>
  );
}

function Typing() {
  return (
    <div className="flex items-center gap-2">
      <AiAvatar />
      <span className="flex gap-1 rounded-[20px] border border-line bg-white px-4 py-3.5">
        <span className="sr-only">답을 쓰는 중</span>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            aria-hidden
            {...blink(i * 0.2)}
            className="size-1.5 rounded-full bg-sub"
          />
        ))}
      </span>
    </div>
  );
}

function Message({
  m,
  room,
  moment,
  busy,
  onEvidence,
  onRetry,
}: {
  m: ChatMessage;
  room: Room;
  moment: number;
  busy: boolean;
  onEvidence: (momentIndex: number) => void;
  onRetry: (id: string) => void;
}) {
  if (m.role === "user") {
    const who = m.who ?? room.me;
    return who === room.me ? (
      <Bubble from="me" who={who}>
        {m.text}
      </Bubble>
    ) : (
      <Bubble from="them" who={who} name={room[who]?.nickname}>
        {m.text}
      </Bubble>
    );
  }
  if (m.streaming && !m.text) return <Typing />;
  const pill = cn(
    HIT,
    "after:-inset-y-1.5 mt-2.5 flex h-8 items-center rounded-full px-3 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ink",
  );
  return (
    <Bubble from="ai">
      {m.text && <p className="whitespace-pre-line">{m.text}</p>}
      {m.note && (
        <span
          className={cn(
            "flex items-start gap-1.5",
            m.text && "mt-2 text-[13px] font-semibold text-sub",
          )}
        >
          {m.error && (
            <TriangleAlertIcon
              size={m.text ? 16 : 18}
              strokeWidth={2}
              className="mt-0.5 shrink-0 text-error"
            />
          )}
          {m.note}
        </span>
      )}
      {moment >= 0 && !m.streaming && (
        <motion.button
          type="button"
          {...press}
          onClick={() => onEvidence(moment)}
          className={cn(pill, "gap-1 bg-butter-soft text-ink")}
        >
          이 순간 리플레이에서 보기
          <ArrowRightIcon {...ICON} />
        </motion.button>
      )}
      {m.retry && (
        <motion.button
          type="button"
          {...press}
          disabled={busy}
          onClick={() => onRetry(m.id)}
          className={cn(pill, "gap-1.5 bg-muted disabled:text-disabled")}
        >
          <RotateCwIcon {...ICON} />
          다시 시도
        </motion.button>
      )}
    </Bubble>
  );
}
