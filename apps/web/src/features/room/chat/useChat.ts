import { useEffect, useEffectEvent, useRef, useState } from "react";
import { API_BASE, ApiError, call, type Schemas, toApiError } from "@/lib/api";
import type { Chat, Session } from "../contract";
import {
  type ChatMessage,
  mine,
  other,
  partner,
  type Room,
  type Who,
} from "../model";
import {
  anchorOf,
  firstEvidence,
  type Msg,
  merge,
  readFrames,
  stripMarkers,
} from "./thread";

const POLL_MS = 3_000;
/** After a failed history load. */
const RETRY_MS = 5_000;
const FAILED = "답을 못 가져왔어. 다시 물어봐줄래?";
const CUT = "답변이 중간에 끊겼어";
const TRUNCATED = "답변이 길어서 잘렸어";
const BUSY = "상대가 묻고 있어. 답이 끝나면 물어봐줘";
const OFF = "지금은 AI에게 물어볼 수 없어";
const INVALID = "이 질문은 보낼 수 없어. 다르게 물어봐줄래?";

/**
 * The room's shared chat (09). History loads when the room poll shows a message we don't have,
 * and refetches every 3s while an answer is still streaming (usually the partner's). My own
 * answer streams in live; a fetch right after swaps in the stored copies.
 */
export function useChat(room: Room, session: Session): Chat {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  // Mirror of `msgs` for async code that must see the latest list.
  const list = useRef<Msg[]>([]);
  // My question and its answer while the POST is open.
  const [live, setLive] = useState<Msg[] | null>(null);
  const asking = useRef(false);
  const syncing = useRef(false);
  const syncAgain = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const seq = useRef(0);
  const [quota, setQuota] = useState<Schemas["ChatQuota"]>(room.chat);
  const [seenChat, setSeenChat] = useState(room.chat);
  if (room.chat !== seenChat) {
    setSeenChat(room.chat);
    setQuota(room.chat);
  }
  // Service-wide daily cap hit: off until this time (next KST midnight).
  const [dayUntil, setDayUntil] = useState<string | null>(null);

  const base = `/rooms/${room.id}`;
  const me = mine(room);
  const consent = !me.aiConsent
    ? "me"
    : !partner(room)?.aiConsent
      ? "partner"
      : null;
  const waiting = msgs.some((m) => m.status === "streaming");
  const typing = live !== null || waiting;
  const limited = dayUntil ? "day" : quota.used >= quota.limit ? "hour" : null;

  function commit(next: Msg[]) {
    list.current = next;
    setMsgs(next);
  }

  /** History after `anchor` (all pages), or the latest page when null. */
  async function history(anchor: string | null) {
    const out: Schemas["ChatMessage"][] = [];
    let after = anchor;
    for (;;) {
      const page = await call<Schemas["ChatHistory"]>(
        `${base}/chat/messages${after ? `?after=${after}&limit=100` : ""}`,
        { token: session.token },
      );
      out.push(...page.messages);
      if (!after || !page.hasMore || !page.messages.length) return out;
      after = page.messages[page.messages.length - 1].id;
    }
  }

  /** Brings the list up to date. One at a time, and never during my own ask (it syncs after). */
  async function sync() {
    if (syncing.current || asking.current) {
      syncAgain.current = true;
      return;
    }
    syncing.current = true;
    try {
      do {
        syncAgain.current = false;
        let anchor = anchorOf(list.current);
        let page: Schemas["ChatMessage"][];
        try {
          page = await history(anchor);
        } catch (e) {
          // 400: the anchor is gone (history cleared when someone left): load it fresh.
          if (!(anchor && e instanceof ApiError && e.status === 400)) throw e;
          anchor = null;
          page = await history(null);
        }
        commit(merge(list.current, anchor, page));
      } while (syncAgain.current && !asking.current);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) session.refresh();
      // Network, 5xx or 429: try again soon (one timer at a time), or the list stays
      // stale until someone posts. Other 4xx won't change on a resend.
      else if (
        !(e instanceof ApiError) ||
        e.status >= 500 ||
        e.status === 429
      ) {
        clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(poll, RETRY_MS);
      }
    } finally {
      syncing.current = false;
    }
  }

  // The room poll's newest message id moved: the partner asked, or the history was cleared.
  const onRoomChat = useEffectEvent((chat: Room["chat"]) => {
    const last = chat.lastMessageId;
    const known =
      last === null
        ? !list.current.some((m) => !m.local)
        : list.current.some((m) => m.id === last);
    if (!known) void sync();
  });
  useEffect(() => onRoomChat(room.chat), [room.chat]);

  const poll = useEffectEvent(() => void sync());
  useEffect(() => () => clearTimeout(retryTimer.current), []);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting]);

  useEffect(() => {
    if (!dayUntil) return;
    const timer = setTimeout(
      () => setDayUntil(null),
      Date.parse(dayUntil) - Date.now(),
    );
    return () => clearTimeout(timer);
  }, [dayUntil]);

  /** A question turned down before any answer streamed: what stays in the list. */
  async function refused(res: Response, q: Msg, a: Msg): Promise<Msg[]> {
    const body = await res
      .clone()
      .json()
      .catch(() => null);
    const { status, code } = await toApiError(res);
    const fail = (note: string, extra: Partial<Msg> = {}): Msg[] => [
      q,
      { ...a, ...extra, status: "failed", note },
    ];
    switch (code) {
      case "chat_busy":
        return fail(BUSY);
      case "room_chat_quota_exceeded":
        setQuota((x) => ({
          ...x,
          used: Math.max(x.used, x.limit),
          resetAt: body?.resetAt ?? x.resetAt,
        }));
        return [];
      case "global_chat_quota_exceeded":
        setDayUntil(
          body?.resetAt ?? new Date(Date.now() + 3_600_000).toISOString(),
        );
        return [];
      case "server_misconfigured":
        return fail(OFF, { retry: false });
      case "validation_failed":
        return fail(INVALID, { retry: false });
      case "upstream_rate_limited":
      case "upstream_timeout":
      case "upstream_error":
        // The server kept the question and a failed answer; the sync right after swaps them in.
        return fail(FAILED).map((m) => ({ ...m, stored: true }));
    }
    // 401, 403 ai_consent_required, 404: the room poll brings the screen that fits.
    if (status === 401 || status === 403 || status === 404) {
      session.refresh();
      return [];
    }
    return fail(FAILED);
  }

  async function ask(question: string) {
    const content = question.trim();
    if (!content || asking.current || typing || limited || consent) return;
    asking.current = true;
    const n = seq.current++;
    const createdAt = new Date().toISOString();
    let q: Msg = {
      id: `local-q${n}`,
      key: `local-q${n}`,
      role: "user",
      authorId: me.id,
      content,
      evidenceIds: [],
      status: "complete",
      createdAt,
      local: true,
    };
    let a: Msg = {
      id: `local-a${n}`,
      key: `local-a${n}`,
      role: "assistant",
      authorId: null,
      content: "",
      evidenceIds: [],
      status: "streaming",
      createdAt,
      local: true,
    };
    setLive([q, a]);
    let res: Response | null = null;
    let ended = false;
    try {
      res = await fetch(`${API_BASE}${base}/chat`, {
        method: "POST",
        headers: {
          "X-Participant-Token": session.token,
          "content-type": "application/json",
        },
        body: JSON.stringify({ content }),
        cache: "no-store",
      });
      if (res.ok && res.body)
        for await (const f of readFrames(res.body)) {
          if (f.type === "meta") {
            q = { ...q, id: f.userMessageId };
            a = { ...a, id: f.assistantMessageId, evidenceIds: f.evidenceIds };
            setQuota(f.quota);
          } else if (f.type === "text") {
            a = { ...a, content: a.content + f.delta };
          } else {
            ended = true;
            a = {
              ...a,
              status:
                f.type === "error"
                  ? "failed"
                  : f.finishReason === "length"
                    ? "truncated"
                    : "complete",
            };
          }
          setLive([q, a]);
        }
    } catch {
      // No response, or the stream broke: decided below from what arrived.
    }
    let keep: Msg[];
    if (!res) keep = [q, { ...a, status: "failed", note: FAILED }];
    else if (!res.ok) keep = await refused(res, q, a);
    else {
      const end: Msg = ended ? a : { ...a, status: "failed", note: CUT };
      keep = [q, end].map((m) => ({ ...m, stored: true }));
    }
    asking.current = false;
    setLive(null);
    commit([...list.current, ...keep]);
    // A cut answer keeps its note until something else syncs (the server finishes it anyway).
    if (!res?.ok || ended) void sync();
  }

  function retry(id: string) {
    const all = list.current;
    const i = all.findIndex((m) => (m.key ?? m.id) === id);
    if (i < 1 || all[i - 1].role !== "user") return;
    if (asking.current || typing || limited || consent) return;
    const [q, a] = [all[i - 1], all[i]];
    // A refused question exists only here: drop it so the new try takes its place.
    if (a.local && !a.stored) commit(all.filter((m) => m !== q && m !== a));
    void ask(q.content);
  }

  async function allowAi() {
    try {
      await call(`${base}/participants/me`, {
        method: "PATCH",
        token: session.token,
        json: { aiConsent: true },
      });
      session.refresh();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) session.refresh();
      return false;
    }
  }

  const replayable = new Set(room.moments.map((m) => m.id));
  const slotOf = (authorId: string | null): Who =>
    authorId === room.a?.id
      ? "a"
      : authorId === room.b?.id
        ? "b"
        : other(room.me);
  const all = live ? [...msgs, ...live] : msgs;
  const messages = all.map((m, i): ChatMessage => {
    const id = m.key ?? m.id;
    if (m.role === "user")
      return { id, role: "user", who: slotOf(m.authorId), text: m.content };
    const error = m.status === "failed";
    const asker = all[i - 1];
    return {
      id,
      role: "ai",
      text: stripMarkers(m.content),
      evidence: firstEvidence(m.content, m.evidenceIds, replayable),
      streaming: m.status === "streaming",
      note:
        m.note ??
        (error ? FAILED : m.status === "truncated" ? TRUNCATED : undefined),
      error,
      retry:
        error &&
        m.retry !== false &&
        asker?.role === "user" &&
        asker.authorId === me.id,
    };
  });

  return {
    messages,
    typing,
    ask,
    retry,
    quota,
    limited,
    consent,
    allowAi,
  };
}
