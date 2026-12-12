"use client";

import { AnimatePresence, motion } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { GoneScreen } from "@/features/entry/GoneScreen";
import { Segmented } from "@/features/ui/controls";
import { Legend } from "@/features/ui/marks";
import { sheetSpring } from "@/features/ui/motion";
import { useIsDesktop } from "@/features/ui/useIsDesktop";
import { ChatPanel } from "./chat/ChatPanel";
import { useChat } from "./chat/useChat";
import {
  type MapInset,
  type MapScene,
  type Session,
  type SheetState,
  TABS,
  type TabId,
} from "./contract";
import { HeatPanel } from "./heat/HeatPanel";
import { MapCanvas } from "./MapCanvas";
import { PickedPhoto } from "./map/PickedPhoto";
import type { Room as RoomData } from "./model";
import { RoomLoading } from "./RoomLoading";
import { RecordsPanel } from "./records/RecordsPanel";
import { MomentCard } from "./replay/MomentCard";
import { CollapsedReplay, MomentChip, ReplayPanel } from "./replay/ReplayPanel";
import { timeline, useReplay } from "./replay/useReplay";
import { SettingsPanel } from "./settings/SettingsPanel";
import { FlowHeader, Panel, TopBar } from "./shell/chrome";
import { Sheet, sheetHeights, useViewport } from "./shell/Sheet";
import { UploadFlow } from "./upload/UploadFlow";
import { useRoom } from "./useRoom";

type Flow = "upload" | "settings";
const FLOW_TITLE: Record<Flow, string> = {
  upload: "사진 올리기",
  settings: "방 설정",
};

/** Screen px the mobile 07c card covers on a 390×844 frame (card top at y≈230). */
const CARD_H = 610;
/** The picked photo card (`PickedPhoto`: 64px thumbnail + 12px padding) and its gap above the sheet. */
const PEEK_H = 88;
const PEEK_GAP = 12;

export function RoomScreen() {
  const { roomId } = useParams<{ roomId: string }>();
  const router = useRouter();
  const { state, refresh } = useRoom(roomId);
  const invite = state.kind === "no-access" ? state.invite : undefined;
  // An invite link opened on a device with no token for this room: go join.
  useEffect(() => {
    if (invite) router.replace(`/r/${roomId}/join#i=${invite}`);
  }, [invite, roomId, router]);

  if (state.kind === "gone") return <GoneScreen kind="expired" />;
  if (state.kind === "no-access" && !invite)
    return <GoneScreen kind={state.removed ? "removed" : "no-access"} />;
  if (state.kind !== "ready")
    return <RoomLoading failing={state.kind === "loading" && state.failing} />;
  return (
    <Room
      key={state.room.id}
      room={state.room}
      session={{ token: state.token, refresh }}
    />
  );
}

/** The replay camera re-frames at most this often, so each map glide finishes before the next. */
const FOLLOW_EVERY_MS = 1200;

/** `value`, updated at most once per `ms`: right away after a quiet spell, else at the end of it. */
function useLagged<T>(value: T, ms: number): T {
  const [lagged, setLagged] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    const wait = Math.max(0, last.current + ms - Date.now());
    const id = setTimeout(() => {
      last.current = Date.now();
      setLagged(value);
    }, wait);
    return () => clearTimeout(id);
  }, [value, ms]);
  // Leaving the replay (null) applies at once, so other tabs frame the whole room again.
  return value === null ? value : lagged;
}

/** Map fills the screen; tabs live in a bottom sheet (mobile) or a left panel (md+). */
function Room({ room, session }: { room: RoomData; session: Session }) {
  const desktop = useIsDesktop();
  const viewport = useViewport();
  const heights = sheetHeights(viewport);
  const replay = useReplay(room);
  const chat = useChat(room, session);
  const [tab, setTab] = useState<TabId>("record");
  const [flow, setFlow] = useState<Flow | null>(null);
  const [sheet, setSheet] = useState<SheetState>("mid");
  const [selected, setSelected] = useState<number | null>(null);
  // The photo whose map dot was tapped: highlighted, with its card over the map.
  const [picked, setPicked] = useState<string | null>(null);
  // A tapped cluster's photos: the camera zooms in until they come apart.
  const [fit, setFit] = useState<string[] | null>(null);
  // Replay scan: the timeline month drives which dots show; the camera follows a step behind.
  const scanMonth =
    tab === "replay" && !flow && !replay.moment
      ? timeline(room).ym(replay.pct)
      : null;
  const follow = useLagged(scanMonth, FOLLOW_EVERY_MS);

  // An encounter starts over a collapsed sheet; closing its card brings the sheet back up.
  // Only these two edges move it, so drags during approach/pop and mini-player seeks stick.
  const phase = replay.moment?.phase ?? null;
  const [prevPhase, setPrevPhase] = useState(phase);
  const [refocus, setRefocus] = useState(false);
  if (phase !== prevPhase) {
    setPrevPhase(phase);
    if (phase !== null) {
      setPicked(null);
      setFit(null);
    }
    if (prevPhase === null && phase === "approach") setSheet("collapsed");
    else if (
      prevPhase === "on" &&
      phase === null &&
      tab === "replay" &&
      !flow
    ) {
      setSheet("mid");
      setRefocus(true);
    }
  }

  // The card's buttons unmount on close, dropping focus to <body>: hand it to the timeline.
  // The card keeps focus while it animates out, and on mobile the full player only mounts
  // after the mini one exits, so keep re-checking for a moment instead of one shot.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!refocus) return;
    const started = performance.now();
    const timer = setInterval(() => {
      const active = document.activeElement;
      if (!active || active === document.body || active.closest("[data-card]"))
        root.current?.querySelector<HTMLElement>('[role="slider"]')?.focus();
      if (performance.now() - started > 1500) setRefocus(false);
    }, 100);
    return () => clearInterval(timer);
  }, [refocus]);

  function leaveReplay() {
    if (replay.playing) replay.toggle();
    if (replay.moment || replay.exploring) replay.closeMoment();
  }
  function selectTab(id: TabId) {
    setPicked(null);
    setFit(null);
    if (id !== "replay") leaveReplay();
    setTab(id);
    setSheet(id === "chat" ? "full" : "mid");
  }
  function openFlow(next: Flow) {
    setPicked(null);
    setFit(null);
    leaveReplay();
    setFlow(next);
    setSheet("full");
  }
  function closeFlow() {
    setFlow(null);
    setSheet(tab === "chat" ? "full" : "mid");
  }
  function showEvidence(index: number) {
    setTab("replay");
    setSheet("mid");
    replay.openMoment(index);
  }

  const cardOn = phase === "on" && !flow;
  // Dots take taps while they are just sitting there: not under a flow, a moment, or a playing scan.
  const pickable = !flow && !replay.moment && !replay.playing;
  const pickedPoint = pickable
    ? room.points.find((p) => p.id === picked)
    : undefined;
  const miniReplay =
    !desktop && !flow && tab === "replay" && sheet === "collapsed";
  const bodyKey = flow ?? (miniReplay ? "replay-mini" : tab);
  const body =
    flow === "upload" ? (
      <UploadFlow
        room={room}
        session={session}
        onDone={() => {
          setFlow(null);
          setTab("record");
          setSheet("mid");
        }}
      />
    ) : flow === "settings" ? (
      <SettingsPanel room={room} session={session} />
    ) : miniReplay ? (
      <CollapsedReplay room={room} replay={replay} />
    ) : tab === "record" ? (
      <RecordsPanel
        room={room}
        session={session}
        onUpload={() => openFlow("upload")}
      />
    ) : tab === "replay" ? (
      <ReplayPanel
        room={room}
        replay={replay}
        onTogether={() => selectTab("heat")}
      />
    ) : tab === "heat" ? (
      <HeatPanel room={room} selected={selected} onSelect={setSelected} />
    ) : (
      <ChatPanel room={room} chat={chat} onEvidence={showEvidence} />
    );
  const header = flow ? (
    <FlowHeader title={FLOW_TITLE[flow]} onClose={closeFlow} />
  ) : (
    <Segmented
      options={TABS}
      value={tab}
      onChange={selectTab}
      label="방 보기"
    />
  );

  const scene: MapScene = {
    dots: room.points.length === 0 ? "none" : "all",
    heat: tab === "heat",
    // The blinking ghost is a B diamond near A's dots: only for an empty B seat.
    ghostB: room.b === null,
    focus:
      tab === "heat" && selected !== null
        ? (room.topPlaces[selected] ?? null)
        : null,
    moment: replay.moment,
    // A tapped cluster moves the camera even while looking around.
    hold: tab === "replay" && !flow && replay.exploring && !(pickable && fit),
    until: scanMonth,
    follow,
    picked: pickedPoint?.id ?? null,
    fit: pickable ? fit : null,
  };
  const insetTop = 80 + viewport.top;
  const inset: MapInset = desktop
    ? { top: 24, right: 24, bottom: 24, left: 24 + 400 + 24 }
    : {
        top: insetTop,
        right: 16,
        // Short phones: the card is capped under the top bar, so it covers at most everything below it.
        bottom: cardOn
          ? Math.max(
              0,
              Math.min(CARD_H + viewport.bottom, viewport.h - insetTop),
            )
          : heights[sheet],
        left: 16,
      };
  // The picked photo's card floats just above the sheet (or the map's bottom edge on
  // desktop). The map treats it as more floating UI, so the camera keeps the dots, and
  // Naver's logo, clear of it.
  const peek =
    pickedPoint && (desktop || sheet !== "full") ? pickedPoint : null;
  const mapInset = peek
    ? { ...inset, bottom: inset.bottom + PEEK_GAP + PEEK_H + PEEK_GAP }
    : inset;

  return (
    <div ref={root} className="relative h-dvh overflow-hidden bg-land">
      <div className="absolute inset-0">
        <MapCanvas
          room={room}
          scene={scene}
          inset={mapInset}
          onPick={
            pickable ? (id) => setPicked(id === picked ? null : id) : undefined
          }
          onCluster={
            pickable
              ? (ids) => {
                  setPicked(null);
                  setFit(ids);
                }
              : undefined
          }
        />
      </div>
      <AnimatePresence>
        {peek && (
          <motion.div
            key={peek.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12, transition: { duration: 0.15 } }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="pointer-events-none absolute z-20 flex justify-center transition-[bottom] duration-300"
            style={{
              left: inset.left,
              right: inset.right,
              bottom: inset.bottom + PEEK_GAP,
            }}
          >
            <PickedPhoto
              point={peek}
              nickname={room[peek.who]?.nickname ?? "상대"}
              onClose={() => setPicked(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>
      <TopBar
        room={room}
        onSettings={() =>
          flow === "settings" ? closeFlow() : openFlow("settings")
        }
      />
      <Legend
        a={room.a?.nickname ?? "상대"}
        b={room.b?.nickname ?? "상대"}
        className="absolute top-[calc(80px+env(safe-area-inset-top))] left-4 z-10 md:top-auto md:right-[max(24px,env(safe-area-inset-right))] md:bottom-[max(24px,env(safe-area-inset-bottom))] md:left-auto"
      />
      {tab === "replay" && <MomentChip room={room} replay={replay} />}
      {desktop ? (
        <Panel
          header={header}
          bodyKey={bodyKey}
          top={cardOn && <MomentCard room={room} replay={replay} />}
        >
          {body}
        </Panel>
      ) : (
        <>
          <Sheet
            heights={heights}
            ready={viewport.ready}
            state={sheet}
            onState={setSheet}
            hidden={cardOn}
            header={header}
            bodyKey={bodyKey}
          >
            {body}
          </Sheet>
          <AnimatePresence>
            {cardOn && (
              <motion.div
                key="card"
                data-card
                initial={{ opacity: 0, y: 96 }}
                animate={{ opacity: 1, y: 0, transition: sheetSpring }}
                exit={{ opacity: 0, y: 96, transition: { duration: 0.2 } }}
                className="absolute inset-x-4 bottom-[calc(24px+env(safe-area-inset-bottom))] z-30 max-h-[calc(100dvh-104px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain rounded-[28px] shadow-soft"
              >
                <MomentCard room={room} replay={replay} />
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}
