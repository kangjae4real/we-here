"use client";

import {
  ArrowLeftIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  Share2Icon,
} from "lucide-react";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type ChangeEvent,
  type ComponentProps,
  useEffect,
  useId,
  useState,
} from "react";
import { ko } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button, IconButton, LinkBox, TextField } from "@/features/ui/controls";
import { Toast } from "@/features/ui/feedback";
import { GhostMark, initial, Mark } from "@/features/ui/marks";
import {
  easeOut,
  easeOutCubic,
  march,
  spring,
  useLoop,
} from "@/features/ui/motion";
import { ApiError, api, auth, type CreateRoomResponse } from "@/lib/api";
import { getToken, inviteLink, saveToken } from "@/lib/session";
import { cn } from "@/lib/utils";
import { MIN_MET_ON, readDate } from "./date";
import { Onboard } from "./Onboard";

const STEPS = [
  { q: "방 이름 지어줘", hint: "둘만 알아보면 돼" },
  { q: "너는 뭐라고 부를까?", hint: "상대에게 이 이름으로 보여" },
  { q: "우리 처음 만난 날은?", hint: "이날 전의 순간을 찾아볼게" },
] as const;

/** Forward slides in from the right, back from the left. */
const slide: Variants = {
  enter: (dir: number) => ({ x: dir * 48, opacity: 0 }),
  center: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.28, ease: easeOutCubic },
  },
  exit: (dir: number) => ({
    x: dir * -48,
    opacity: 0,
    transition: { duration: 0.16, ease: easeOut },
  }),
};

/**
 * `?step=` values; the step lives in the URL so the OS back gesture walks back one step.
 * Native pushState/replaceState sync with useSearchParams without a server round-trip.
 */
const STEP_PARAM = ["", "1", "2", "invite"];
const href = (step: number) =>
  step ? `/new?step=${STEP_PARAM[step]}` : "/new";

// The token itself stays in localStorage only.
type Created = {
  room: Pick<CreateRoomResponse, "roomId" | "inviteSecret">;
  /** The answers it was made with, as sent. */
  values: string[];
  nick: string;
};

/**
 * The room made in this tab, kept in sessionStorage: phones often reload the tab while
 * the user is off sharing the link, and the invite step must not make a second room.
 */
const CREATED_KEY = "we-here:new-room";
function savedRoom(): Created | null {
  try {
    return JSON.parse(sessionStorage.getItem(CREATED_KEY) ?? "null");
  } catch {
    return null;
  }
}

/** 02a–02c: room name, my nickname, first-met date; then 03: invite. */
export function NewRoomWizard() {
  const router = useRouter();
  const id = useId();
  const stepParam = useSearchParams().get("step") ?? "";
  // Only a reload on the invite step picks the room back up; a fresh /new starts over.
  // useSearchParams keeps this page client-rendered, so storage is there on the first render.
  const [created, setCreated] = useState<Created | null>(() =>
    stepParam === "invite" ? savedRoom() : null,
  );
  const [values, setValues] = useState(() => ["", created?.nick ?? "", ""]);
  const [error, setError] = useState<string | null>(null);
  const urlStep = Math.max(0, STEP_PARAM.indexOf(stepParam));
  // A reload or deep link loses the answers (and the created room): show the first unanswered step and fix the URL.
  const missing =
    urlStep === 3
      ? created
        ? -1
        : 2
      : values.findIndex((v, i) => i < urlStep && !v.trim());
  const step = missing === -1 ? urlStep : missing;
  useEffect(() => {
    if (missing !== -1) history.replaceState(null, "", href(missing));
  }, [missing]);
  // Slide direction follows the URL, whether we pushed it or the user went back.
  const [prev, setPrev] = useState(step);
  const [dir, setDir] = useState(1);
  // Submitted step: read-only until the URL catches up and while it exits, so fast typing can't edit the old answer.
  const [sent, setSent] = useState(-1);
  if (step !== prev) {
    setPrev(step);
    setDir(step > prev ? 1 : -1);
    setSent(-1);
  }
  const value = values[step];
  const set = (v: string) =>
    setValues((vs) => vs.map((old, i) => (i === step ? v : old)));
  const field = {
    value,
    onChange: (e: ChangeEvent<HTMLInputElement>) => set(e.target.value),
    autoFocus: true,
    readOnly: sent === step,
    "aria-labelledby": `${id}-q`,
    "aria-describedby": `${id}-hint`,
  };

  return (
    <Onboard>
      <AnimatePresence mode="wait" initial={false} custom={dir}>
        {step < 3 ? (
          <motion.form
            key="form"
            custom={dir}
            variants={slide}
            exit="exit"
            className="relative flex flex-1 flex-col"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!value.trim() || sent === step) return;
              setSent(step);
              const answers = values.map((v, i) => (i < 2 ? v.trim() : v));
              if (step === 2) {
                setError(null);
                const remember = (made: Created) => {
                  try {
                    sessionStorage.setItem(CREATED_KEY, JSON.stringify(made));
                  } catch {}
                  setCreated(made);
                };
                // Back from the invite step: same name and nickname keep the room (the invite
                // may be out already) and a new date is saved on it. Those two can't be edited
                // later, so changing them makes a new room.
                const keep =
                  created?.values?.slice(0, 2).join("\n") ===
                  answers.slice(0, 2).join("\n");
                try {
                  if (created && keep) {
                    if (created.values[2] !== answers[2]) {
                      await api.rooms.updateRoom(
                        created.room.roomId,
                        { metOn: answers[2] },
                        auth(getToken(created.room.roomId) ?? ""),
                      );
                      remember({ ...created, values: answers });
                    }
                  } else {
                    const { data: room } = await api.rooms.createRoom({
                      name: answers[0],
                      nickname: answers[1],
                      metOn: answers[2],
                    });
                    saveToken(room.roomId, room.token);
                    remember({
                      room: {
                        roomId: room.roomId,
                        inviteSecret: room.inviteSecret,
                      },
                      values: answers,
                      nick: answers[1],
                    });
                  }
                } catch (err) {
                  setSent(-1);
                  setError(
                    created && keep
                      ? "날짜를 못 바꿨어. 다시 해볼래?"
                      : err instanceof ApiError && err.code === "rate_limited"
                        ? "방을 너무 많이 만들었어. 조금 뒤에 다시 해줘"
                        : "방을 못 만들었어. 다시 해볼래?",
                  );
                  return;
                }
              }
              history.pushState(null, "", href(step + 1));
            }}
          >
            <div className="mb-10 flex items-center justify-between">
              <IconButton
                label="뒤로"
                className="-ml-2.5"
                onClick={() => (step === 0 ? router.push("/") : history.back())}
              >
                <ArrowLeftIcon size={24} strokeWidth={2} />
              </IconButton>
              <Dots3 step={step} />
              <span className="w-10" />
            </div>
            {/* popLayout mounts (and autofocuses) the next field at once, so typing right after Enter lands there. */}
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.div
                key={step}
                custom={dir}
                variants={slide}
                initial="enter"
                animate="center"
                exit="exit"
              >
                <p className="tnum text-[13px] font-semibold text-sub">
                  {step + 1} / 3
                </p>
                <h1 id={`${id}-q`} className="mt-1 text-[22px] font-bold">
                  {STEPS[step].q}
                </h1>
                <p
                  id={`${id}-hint`}
                  className="mt-1 text-[14px] font-medium text-sub"
                >
                  {STEPS[step].hint}
                </p>
                <div className="mt-8">
                  {step === 0 && (
                    <TextField
                      {...field}
                      placeholder="우리 둘의 지도"
                      maxLength={20}
                    />
                  )}
                  {step === 1 && (
                    <TextField
                      {...field}
                      placeholder="서연"
                      maxLength={10}
                      autoComplete="nickname"
                      icon={<Mark who="a" size={14} />}
                    />
                  )}
                  {step === 2 && (
                    <DateField
                      value={value}
                      onValue={set}
                      autoFocus
                      readOnly={sent === step}
                      aria-labelledby={field["aria-labelledby"]}
                      aria-describedby={field["aria-describedby"]}
                      // Today, local time (sv-SE formats as YYYY-MM-DD).
                      max={new Date().toLocaleDateString("sv-SE")}
                    />
                  )}
                </div>
                {step === 2 && error && (
                  <p
                    role="alert"
                    className="mt-2 text-[13px] font-semibold text-error"
                  >
                    {error}
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
            <div className="mt-auto pt-8">
              <Button type="submit" disabled={!value.trim() || sent === step}>
                {step < 2 ? "다음" : sent === 2 ? "만드는 중…" : "방 만들기"}
              </Button>
            </div>
          </motion.form>
        ) : (
          <motion.div
            key="invite"
            custom={dir}
            variants={slide}
            initial="enter"
            animate="center"
            className="flex flex-1 flex-col"
          >
            {created && (
              <Invite
                nick={created.nick}
                roomId={created.room.roomId}
                secret={created.room.inviteSecret}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Onboard>
  );
}

function Dots3({ step }: { step: number }) {
  return (
    <div aria-hidden className="flex gap-1.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          initial={false}
          animate={{
            width: i === step ? 24 : 8,
            backgroundColor:
              i <= step ? "var(--color-ink)" : "var(--color-line)",
          }}
          transition={spring}
          className="h-2 rounded-full"
        />
      ))}
    </div>
  );
}

/** Design DateField: type the digits (the dots fill in) or pick the day on the calendar. */
function DateField({
  value,
  onValue,
  max,
  readOnly,
  ...input
}: {
  /** "YYYY-MM-DD", or "" until a valid day is typed or picked. */
  value: string;
  onValue: (iso: string) => void;
  max: string;
} & Pick<
  ComponentProps<"input">,
  "readOnly" | "autoFocus" | "aria-labelledby" | "aria-describedby"
>) {
  const errorId = useId();
  const [text, setText] = useState(() => value.replaceAll("-", "."));
  const [open, setOpen] = useState(false);
  const typed = text.replaceAll(".", "-");
  const bad = typed.length === 10 && !value;
  const selected = value ? new Date(`${value}T00:00`) : undefined;
  const last = new Date(`${max}T00:00`);
  const first = new Date(`${MIN_MET_ON}T00:00`);

  return (
    <>
      <div
        className={cn(
          "flex h-14 w-full items-center gap-3 rounded-[14px] bg-muted pr-2 pl-4 -outline-offset-2 transition-[outline-color] focus-within:outline-2 focus-within:outline-ink",
          bad && "outline-2 outline-error focus-within:outline-error",
        )}
      >
        <CalendarDaysIcon
          size={20}
          strokeWidth={2}
          aria-hidden
          className="shrink-0 text-sub"
        />
        <input
          {...input}
          value={text}
          readOnly={readOnly}
          onChange={(e) => {
            const next = readDate(e.target.value, max);
            setText(next.text);
            onValue(next.iso);
          }}
          inputMode="numeric"
          placeholder="2024.03.02"
          aria-invalid={bad || undefined}
          aria-describedby={
            bad
              ? `${input["aria-describedby"]} ${errorId}`
              : input["aria-describedby"]
          }
          className="tnum h-full min-w-0 flex-1 bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-disabled"
        />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            aria-label="달력에서 고르기"
            disabled={readOnly}
            className="grid size-10 shrink-0 place-items-center rounded-full text-sub outline-none hover:bg-line focus-visible:ring-2 focus-visible:ring-ink data-popup-open:bg-line"
          >
            <ChevronDownIcon size={20} strokeWidth={2} aria-hidden />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            sideOffset={10}
            className="w-auto rounded-[20px] p-3 shadow-soft ring-line"
          >
            <Calendar
              mode="single"
              required
              autoFocus
              locale={ko}
              captionLayout="dropdown"
              startMonth={first}
              endMonth={last}
              disabled={[{ before: first }, { after: last }]}
              selected={selected}
              defaultMonth={selected ?? last}
              onSelect={(day) => {
                const iso = day.toLocaleDateString("sv-SE");
                setText(iso.replaceAll("-", "."));
                onValue(iso);
                setOpen(false);
              }}
              className="p-0 [--cell-size:--spacing(10)]"
            />
          </PopoverContent>
        </Popover>
      </div>
      {bad && (
        <p
          id={errorId}
          role="alert"
          className="mt-2 text-[13px] font-semibold text-error"
        >
          {typed > max
            ? "오늘까지만 고를 수 있어"
            : typed < MIN_MET_ON
              ? "1990년부터 고를 수 있어"
              : "날짜를 다시 확인해줘"}
        </p>
      )}
    </>
  );
}

/** How often the invite step asks whether the other person has joined; errors back off ×2 up to the max. */
const WAIT_POLL_MS = 3_000;
const MAX_WAIT_BACKOFF_MS = 30_000;

/**
 * 03: share the invite link and wait for the other person. Polls the room while the tab is
 * visible and moves into it once a second participant is there.
 */
function Invite({
  nick,
  roomId,
  secret,
}: {
  nick: string;
  roomId: string;
  secret: string;
}) {
  const router = useRouter();
  const loop = useLoop();
  const [toast, setToast] = useState<string | null>(null);
  const url = inviteLink(roomId, secret);

  useEffect(() => {
    const token = getToken(roomId);
    if (!token) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = WAIT_POLL_MS;
    let running = false;

    async function check() {
      timer = undefined;
      running = true;
      try {
        const { data: room } = await api.rooms.getRoom(
          roomId,
          auth(token as string, ctrl.signal),
        );
        if (room.participants.length > 1) {
          try {
            sessionStorage.removeItem(CREATED_KEY);
          } catch {}
          router.replace(`/r/${roomId}`);
          return;
        }
        delay = WAIT_POLL_MS;
      } catch (e) {
        if (ctrl.signal.aborted) return;
        // The room screen explains a dead token or a deleted room; stop asking here.
        if (e instanceof ApiError && (e.status === 401 || e.status === 404))
          return;
        delay = Math.min(delay * 2, MAX_WAIT_BACKOFF_MS);
      } finally {
        running = false;
      }
      if (!document.hidden && !ctrl.signal.aborted)
        timer = setTimeout(check, delay);
    }

    const onVisible = () => {
      if (!document.hidden && !timer && !running) check();
    };
    document.addEventListener("visibilitychange", onVisible);
    check();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [roomId, router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setToast("링크를 복사했어");
      return true;
    } catch {
      setToast("복사가 안 됐어. 링크를 길게 눌러 복사해줘");
      return false;
    }
  };

  const send = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "우리, 여기", url });
      } catch {
        return; // closed the share sheet
      }
    } else if (!(await copy())) return;
    try {
      sessionStorage.removeItem(CREATED_KEY);
    } catch {}
    router.push(`/r/${roomId}`);
  };

  return (
    <>
      <h1 className="text-[22px] font-bold">이제 상대를 불러줘</h1>
      <p className="mt-1 text-[14px] font-medium text-sub">
        링크를 받은 한 명만 들어올 수 있어
      </p>
      <div className="mt-8 flex flex-col gap-3">
        <LinkBox url={url.replace(/^https?:\/\//, "")} onCopy={copy} />
        <Button
          kind="secondary"
          icon={<Share2Icon size={20} strokeWidth={2} />}
          onClick={copy}
        >
          링크 복사
        </Button>
      </div>
      <div className="mt-10 flex flex-col items-center rounded-[20px] border border-line bg-white px-5 py-6">
        <div aria-hidden className="flex items-center gap-4">
          <span className="grid size-12 place-items-center rounded-full bg-a text-[16px] font-bold text-white">
            {initial(nick)}
          </span>
          <svg
            width="56"
            height="4"
            aria-hidden="true"
            className="text-disabled"
          >
            <motion.line
              x1="2"
              y1="2"
              x2="54"
              y2="2"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="2 6"
              strokeLinecap="round"
              {...loop(march)}
            />
          </svg>
          <span className="grid size-12 place-items-center">
            <GhostMark className="size-9 rounded-[10px]" />
          </span>
        </div>
        <p className="mt-4 text-[14px] font-semibold text-sub">
          상대가 들어오길 기다리는 중…
        </p>
      </div>
      <div className="mt-auto pt-6">
        <Button onClick={send}>상대에게 링크 보내기</Button>
      </div>
      <div className="pointer-events-none fixed inset-x-5 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-50 md:right-[60px] md:left-auto md:w-[400px]">
        <AnimatePresence>
          {toast && (
            <Toast key={toast} className="pointer-events-auto">
              {toast}
            </Toast>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
