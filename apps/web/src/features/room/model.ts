import { type Room as ApiRoom, type Snapshot, thumbSrc } from "@/lib/api";
import { apart } from "./map/geo";

// View model the room screens draw from, built from the API's Room + Snapshot by `toView`.
// `a`/`b` are the API's slots A/B, so both people see the same colors (A green circle, B orange diamond).

export type Who = "a" | "b";
export type LatLng = { lat: number; lng: number };
/**
 * `month`: when it was taken, "YYYY-MM" (local time), for the replay scan. `taken`,
 * `place` and `src` fill the card shown when its dot is tapped.
 */
export type PhotoPoint = LatLng & {
  id: string;
  who: Who;
  month: string;
  /** "2022.04.09 (토) 15:12" */
  taken: string;
  place: string;
  /** Thumbnail, or null when it has none. */
  src: string | null;
};

/** One side of a 마주칠 뻔한 순간: where the photo was taken, and where the approach trail starts. */
export type Shot = LatLng & { time: string; photo: string; from: LatLng };
export type Moment = {
  /** The API encounter id, `E-…` (chat evidence points at it). */
  id: string;
  place: string;
  /** "2022.04.09 (토)" */
  date: string;
  /** Month on the replay timeline, "YYYY-MM". */
  month: string;
  a: Shot;
  b: Shot;
  distanceM: number;
  minutesApart: number;
};
export type TopPlace = LatLng & { rank: number; name: string; days: number };
export type HeatCell = LatLng & { level: 1 | 2 | 3; radiusM: number };
export type ChatMessage = {
  /** Stable render key (the first id it showed under). */
  id: string;
  role: "user" | "ai";
  /** Who asked (questions): my slot or the partner's. */
  who?: Who;
  /** Answer text without its `[E-…]` / `[P-…]` citations. */
  text: string;
  /** A room.moments id (`E-…`, as the chat API's evidenceIds): renders the "이 순간 리플레이에서 보기" chip. */
  evidence?: string;
  /** Still being written: typing dots until text arrives. */
  streaming?: boolean;
  /** Why the answer stopped short ("답변이 길어서 잘렸어"); a warning when `error`. */
  note?: string;
  error?: boolean;
  /** `error` on my own question: show 다시 시도. */
  retry?: boolean;
};
/**
 * 06c/06d counts. `ok` = saved + already there; `unreadable` = files exifr couldn't read + photos the API rejected.
 * `shared`: of `ok`, distinct photos the partner had already uploaded (the API's `sharedWithPartner`).
 */
export type UploadResult = {
  ok: number;
  shared: number;
  noLocation: number;
  noTime: number;
  unreadable: number;
};

export type Person = {
  id: string;
  nickname: string;
  photoCount: number;
  aiConsent: boolean;
};

export type Room = {
  id: string;
  name: string;
  /** My slot. */
  me: Who;
  /** null while that slot is empty (S2: the invited person hasn't joined, or someone left). */
  a: Person | null;
  b: Person | null;
  /** Current invite secret; null once both slots are taken. */
  inviteSecret: string | null;
  /** "2024-03-02", as the API takes it. */
  metOn: string;
  /** Photos each person may keep (`PHOTO_LIMIT_PER_PARTICIPANT`). */
  photoLimit: number;
  /** "2024.03.02" */
  firstMet: string;
  /** "2024.04.01" */
  expires: string;
  points: PhotoPoint[];
  moments: Moment[];
  /** ① 같은 곳, 다른 때: places both visited on different days. */
  samePlaceCount: number;
  topPlaces: TopPlace[];
  heat: HeatCell[];
  records: { oldest: string; latest: string; placesTogether: number };
  /** Every photo in the room, newest upload first; `src` is null when it has no thumbnail. */
  photos: { id: string; src: string | null; who: Who }[];
  /** Replay timeline bounds, "YYYY-MM" (oldest photo → first met). */
  timeline: { start: string; end: string };
  chat: {
    used: number;
    limit: number;
    resetAt: string;
    lastMessageId: string | null;
  };
};

export const other = (who: Who): Who => (who === "a" ? "b" : "a");
export const mine = (room: Room) => room[room.me] as Person;
export const partner = (room: Room) => room[other(room.me)];

/** Stand-in for a photo whose thumbnail couldn't be made (e.g. HEIC on Chrome): the dot still counts. */
export const NO_PHOTO =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'><rect width='1' height='1' fill='%23e5e8eb'/></svg>";

/** Seoul district labels for the placeholder map (shown when the Naver map can't load). */
export const MAP_LABELS = [
  { name: "홍대", lat: 37.5572, lng: 126.9245 },
  { name: "연남동", lat: 37.5627, lng: 126.9255 },
  { name: "성수동", lat: 37.5446, lng: 127.0557 },
  { name: "서울숲", lat: 37.5444, lng: 127.0374 },
  { name: "여의도", lat: 37.5284, lng: 126.9346 },
  { name: "강남", lat: 37.4979, lng: 127.0276 },
  { name: "종로", lat: 37.5704, lng: 126.9921 },
  { name: "남산", lat: 37.5512, lng: 126.9882 },
  { name: "용산", lat: 37.5298, lng: 126.9648 },
  { name: "잠실", lat: 37.5112, lng: 127.0981 },
];

export const suggestedQuestions = [
  "우리 처음 마주칠 뻔한 곳 어디야?",
  "제일 자주 간 동네는?",
  "만나기 전 같은 날 뭐 했어?",
];

const UNNAMED = "이름 없는 곳";
const WEEKDAY = "일월화수목금토";
const dots = (ymd: string) => ymd.replaceAll("-", ".");
const ym = (ymd: string) => ymd.slice(0, 7);

/** "2022-04-09T15:12:00" → "2022.04.09 (토)" */
function dayLabel(local: string) {
  const [y, m, d] = local.slice(0, 10).split("-").map(Number);
  return `${dots(local.slice(0, 10))} (${WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
}

/** "YYYY-MM" shifted by `n` months. */
function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + m - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
}

/**
 * Where a side's approach trail starts. The API has no path, so it comes in from the side
 * away from the other person, a little longer than the gap between them.
 */
function trailStart(self: LatLng, peer: LatLng, distanceM: number): LatLng {
  const metersPerLat = 111_320;
  const metersPerLng = metersPerLat * Math.cos((self.lat * Math.PI) / 180);
  let dx = (self.lng - peer.lng) * metersPerLng;
  let dy = (self.lat - peer.lat) * metersPerLat;
  const len = Math.hypot(dx, dy);
  // Same spot (0 m apart): come in from the west.
  if (len < 1) [dx, dy] = [-1, 0];
  else [dx, dy] = [dx / len, dy / len];
  // Turned 30° so the two trails bow instead of lining up.
  const c = Math.cos(Math.PI / 6);
  const s = Math.sin(Math.PI / 6);
  const [rx, ry] = [dx * c - dy * s, dx * s + dy * c];
  const run = Math.min(800, Math.max(300, distanceM * 2));
  return {
    lat: self.lat + (ry * run) / metersPerLat,
    lng: self.lng + (rx * run) / metersPerLng,
  };
}

function person(p: ApiRoom["participants"][number] | undefined): Person | null {
  return p
    ? {
        id: p.id,
        nickname: p.nickname,
        photoCount: p.photoCount,
        aiConsent: p.aiConsent,
      }
    : null;
}

/** Builds the view model from one `GET /rooms/{id}` and one `GET /rooms/{id}/snapshot`. */
export function toView(room: ApiRoom, snap: Snapshot): Room {
  const bySlot = (slot: "A" | "B") =>
    room.participants.find((p) => p.slot === slot);
  const whoOf = new Map<string, Who>(
    room.participants.map((p) => [p.id, p.slot === "A" ? "a" : "b"]),
  );
  const photos = new Map(snap.photos.map((p) => [p.id, p]));
  const cells = new Map(snap.heatmap.cells.map((c) => [c.cellId, c]));
  const me = whoOf.get(room.meId) ?? "a";

  const moments: Moment[] = [];
  for (const e of snap.encounters) {
    // Keep the slot-A side as `a` whichever way the API paired them.
    const [sa, sb] =
      whoOf.get(e.a.participantId) === "b" ? [e.b, e.a] : [e.a, e.b];
    const pa = photos.get(sa.photoId);
    const pb = photos.get(sb.photoId);
    if (!pa || !pb) continue;
    const [la, lb] = apart(pa, pb, e.distanceM);
    const shot = (
      side: typeof sa,
      p: typeof pa,
      at: LatLng,
      peer: LatLng,
    ): Shot => ({
      ...at,
      time: side.takenLocal.slice(11, 16),
      photo: thumbSrc(p.thumbUrl) ?? NO_PHOTO,
      from: trailStart(at, peer, e.distanceM),
    });
    moments.push({
      id: e.id,
      place: e.placeLabel ?? UNNAMED,
      date: dayLabel(sa.takenLocal),
      month: ym(sa.takenLocal),
      a: shot(sa, pa, la, lb),
      b: shot(sb, pb, lb, la),
      distanceM: e.distanceM,
      minutesApart: e.gapMin,
    });
  }

  const brief = (b: Snapshot["stats"]["oldest"]) =>
    b
      ? [dots(b.takenLocal.slice(0, 10)), b.placeLabel]
          .filter(Boolean)
          .join(" · ")
      : "—";
  const metMonth = ym(room.metOn);
  const oldest = snap.stats.oldest && ym(snap.stats.oldest.takenLocal);

  return {
    id: room.roomId,
    name: room.name,
    me,
    a: person(bySlot("A")),
    b: person(bySlot("B")),
    inviteSecret: room.inviteSecret,
    metOn: room.metOn,
    photoLimit: room.photoLimit,
    firstMet: dots(room.metOn),
    expires: dots(new Date(room.expiresAt).toLocaleDateString("sv-SE")),
    points: snap.photos.map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      who: whoOf.get(p.participantId) ?? "a",
      month: p.takenLocal.slice(0, 7),
      taken: `${dayLabel(p.takenLocal)} ${p.takenLocal.slice(11, 16)}`,
      place: p.placeLabel ?? UNNAMED,
      src: thumbSrc(p.thumbUrl),
    })),
    moments,
    samePlaceCount: snap.story.act1.total,
    topPlaces: snap.heatmap.top.flatMap((t) => {
      const cell = cells.get(t.cellId);
      return cell
        ? [
            {
              lat: cell.lat,
              lng: cell.lng,
              rank: t.rank,
              name: t.placeLabel ?? UNNAMED,
              days: t.days,
            },
          ]
        : [];
    }),
    heat: snap.heatmap.cells.map((c) => ({
      lat: c.lat,
      lng: c.lng,
      level: c.weight >= 0.67 ? 3 : c.weight >= 0.34 ? 2 : 1,
      // Cells are ~150 m; blobs are drawn wider so a neighborhood reads at city zoom.
      radiusM: Math.round(250 + c.weight * 450),
    })),
    records: {
      oldest: brief(snap.stats.oldest),
      latest: brief(snap.stats.newest),
      placesTogether: snap.stats.afterMetPlaceCount,
    },
    photos: [...snap.photos]
      .sort((x, y) => y.uploadedAt.localeCompare(x.uploadedAt))
      .map((p) => ({
        id: p.id,
        src: thumbSrc(p.thumbUrl),
        who: whoOf.get(p.participantId) ?? "a",
      })),
    // Photos only after the first-met day still get a year of runway to scrub through.
    timeline: {
      start: oldest && oldest < metMonth ? oldest : addMonths(metMonth, -12),
      end: metMonth,
    },
    chat: {
      used: room.chat.used,
      limit: room.chat.limit,
      resetAt: room.chat.resetAt,
      lastMessageId: room.chatLastMessageId,
    },
  };
}
