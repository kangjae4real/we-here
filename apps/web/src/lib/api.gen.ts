/* eslint-disable */
/* tslint:disable */
// @ts-nocheck
/*
 * ---------------------------------------------------------------
 * ## THIS FILE WAS GENERATED VIA SWAGGER-TYPESCRIPT-API        ##
 * ##                                                           ##
 * ## AUTHOR: acacode                                           ##
 * ## SOURCE: https://github.com/acacode/swagger-typescript-api ##
 * ---------------------------------------------------------------
 */

/**
 * 사진 한 장이 저장되지 않은 이유. 배치 안의 다른 사진은 그대로 저장된다.
 * `invalid_lat`·`invalid_lng` 좌표 범위 밖 또는 (0, 0) / `invalid_datetime` 촬영 시각 형식·범위 오류 /
 * `invalid_dedupe_key` 해시 형식 오류 / `thumb_too_large` 썸네일이 너무 큼 / `thumb_not_jpeg` 썸네일이 JPEG가 아님 /
 * `photo_limit_reached` 참여자당 사진 한도(`photoLimit`) 초과
 */
export type PhotoErrorCode =
  | "invalid_lat"
  | "invalid_lng"
  | "invalid_datetime"
  | "invalid_dedupe_key"
  | "thumb_too_large"
  | "thumb_not_jpeg"
  | "photo_limit_reached";

/**
 * 화면 분기에 쓰는 오류 코드. 기준 목록은 `packages/contracts/src/index.ts`에 둔다.
 * FE는 모르는 code를 `status` 기준 기본 문구로 처리한다.
 */
export type ErrorCode =
  | "invalid_token"
  | "room_not_found"
  | "room_expired"
  | "room_full"
  | "invite_invalid"
  | "not_owner"
  | "thumb_signature_invalid"
  | "thumb_signature_expired"
  | "photo_not_found"
  | "participant_not_found"
  | "validation_failed"
  | "batch_too_large"
  | "room_chat_quota_exceeded"
  | "global_chat_quota_exceeded"
  | "rate_limited"
  | "ai_consent_required"
  | "chat_busy"
  | "upstream_rate_limited"
  | "upstream_timeout"
  | "upstream_error"
  | "server_misconfigured"
  | "internal_error";

/** A는 방을 만든 사람(파란 원), B는 초대받은 사람(주황 마름모) */
export type Slot = "A" | "B";

/**
 * 방 id. 128bit 랜덤 값(base64url 22자)이라 추측할 수 없다. 초대 링크와 모든 방 경로에 쓴다.
 * @pattern ^[A-Za-z0-9_-]{22}$
 */
export type RoomId = string;

/**
 * 초대 비밀값. 128bit 랜덤 값 (base64url 22자). 초대 링크 `#` 뒤에 붙고, 상대를 내보내면 새 값으로 바뀐다.
 * @pattern ^[A-Za-z0-9_-]{22}$
 */
export type Secret = string;

/**
 * 앞뒤 공백 제거 후 1~20자, 제어 문자 금지
 * @minLength 1
 * @maxLength 20
 */
export type Nickname = string;

/**
 * 처음 만난 날 `YYYY-MM-DD`. 1990-01-01부터 오늘(KST)까지.
 * @format date
 */
export type MetOn = string;

/**
 * 사진이 찍힌 현지 시각 (시간대 없음, `YYYY-MM-DDTHH:mm:ss`)
 * @pattern ^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$
 */
export type LocalDateTime = string;

/**
 * 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다.
 * @min 0
 */
export type Revision = number;

/** RFC 9457 problem details. Nest 전역 ExceptionFilter 하나가 만든다. */
export interface Problem {
  /**
   * 오류 종류 URI. `https://we-here.app/problems/{code}` 꼴이다.
   * @format uri
   */
  type: string;
  /** 개발자용 짧은 영문 요약. 화면에 그대로 보여주지 않는다. */
  title: string;
  /** HTTP 상태 코드 (응답 상태와 같다) */
  status: number;
  /** 개발자용 추가 설명. 있을 때만 온다. */
  detail?: string;
  /**
   * 화면 분기에 쓰는 오류 코드. 기준 목록은 `packages/contracts/src/index.ts`에 둔다.
   * FE는 모르는 code를 `status` 기준 기본 문구로 처리한다.
   */
  code: ErrorCode;
  /** `x-request-id` 헤더와 같은 값. 5xx 화면에 앞 8자를 보여준다. */
  requestId: string;
  /** `validation_failed`일 때만 */
  errors?: {
    /** 문제가 된 필드 경로 */
    field: string;
    /** 필드 오류 종류 (`required`, `too_long`, `invalid_format`, `unknown_field` 등) */
    code: string;
  }[];
}

/** 서버 상태. DB에 닿지 못하면 이 본문 대신 503 Problem을 준다. */
export interface Health {
  /** 항상 `ok` */
  status: "ok";
  /** 의존 서비스별 확인 결과 */
  checks: {
    /** Postgres 연결 */
    db?: "ok";
  };
}

/** 방 만들기 입력 (화면 02a). 만든 사람이 슬롯 A가 된다. */
export interface CreateRoomRequest {
  /**
   * 방 이름 (화면 02a). 앞뒤 공백 제거 후 1~30자.
   * @minLength 1
   * @maxLength 30
   */
  name: string;
  /** 앞뒤 공백 제거 후 1~20자, 제어 문자 금지 */
  nickname: Nickname;
  /** 처음 만난 날 `YYYY-MM-DD`. 1990-01-01부터 오늘(KST)까지. */
  metOn: MetOn;
}

/** 만든 방과 만든 사람(슬롯 A)의 인증 정보. FE는 `token`을 방별로 `localStorage`에 저장한다. */
export interface CreateRoomResponse {
  /** 방 id. 128bit 랜덤 값(base64url 22자)이라 추측할 수 없다. 초대 링크와 모든 방 경로에 쓴다. */
  roomId: RoomId;
  /**
   * 내 참여자 id
   * @format uuid
   */
  participantId: string;
  /** 참여자 토큰 (256bit, base64url 43자). 이 응답에서만 받을 수 있다. 이후 요청의 `X-Participant-Token` 헤더에 넣는다. 서버는 해시만 저장한다. */
  token: string;
  /** 초대 비밀값. 128bit 랜덤 값 (base64url 22자). 초대 링크 `#` 뒤에 붙고, 상대를 내보내면 새 값으로 바뀐다. */
  inviteSecret: Secret;
  /**
   * 만든 시각 + 30일
   * @format date-time
   */
  expiresAt: string;
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
}

/** 초대 링크를 연 사람에게 보여줄 방 정보 (화면 04). 비밀값이 맞을 때만 준다. */
export interface InvitePreview {
  /**
   * 들어오면 받게 될 자리. 화면 04 "너는 주황 마름모로 표시돼" 문구와 아이콘을 정한다.
   * A가 나간 뒤 들어오면 A(파란 원)를 받는다. 꽉 찼으면 null.
   */
  vacantSlot: Slot | null;
  /** 방 id. 128bit 랜덤 값(base64url 22자)이라 추측할 수 없다. 초대 링크와 모든 방 경로에 쓴다. */
  roomId: RoomId;
  /** 방 이름 (화면 04 큰 제목) */
  name: string;
  /** 방에 남아 있는 사람의 닉네임 ("서연이 너를 초대했어") */
  inviterNickname: string;
  /** 처음 만난 날 `YYYY-MM-DD`. 1990-01-01부터 오늘(KST)까지. */
  metOn: MetOn;
  /** `open` 자리가 남아 있어 참여할 수 있음 / `full` 두 명이 다 있음 (S7) */
  status: "open" | "full";
}

/** 초대 링크로 방에 들어가기 (화면 04) */
export interface JoinRoomRequest {
  /** 앞뒤 공백 제거 후 1~20자, 제어 문자 금지 */
  nickname: Nickname;
  /** 초대 비밀값. 128bit 랜덤 값 (base64url 22자). 초대 링크 `#` 뒤에 붙고, 상대를 내보내면 새 값으로 바뀐다. */
  inviteSecret: Secret;
}

/** 들어간 사람의 인증 정보와 받은 자리 */
export interface JoinRoomResponse {
  /** 방 id. 128bit 랜덤 값(base64url 22자)이라 추측할 수 없다. 초대 링크와 모든 방 경로에 쓴다. */
  roomId: RoomId;
  /**
   * 내 참여자 id
   * @format uuid
   */
  participantId: string;
  /** 참여자 토큰. 이 응답에서만 받을 수 있다. 이후 요청의 `X-Participant-Token` 헤더에 넣는다. */
  token: string;
  /** A는 방을 만든 사람(파란 원), B는 초대받은 사람(주황 마름모) */
  slot: Slot;
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
}

/** 방에 있는 사람 한 명 */
export interface Participant {
  /**
   * 참여자 id
   * @format uuid
   */
  id: string;
  /** 앞뒤 공백 제거 후 1~20자, 제어 문자 금지 */
  nickname: Nickname;
  /** A는 방을 만든 사람(파란 원), B는 초대받은 사람(주황 마름모) */
  slot: Slot;
  /**
   * 저장된 사진 수 (기록 탭의 "128장")
   * @min 0
   */
  photoCount: number;
  /** AI 채팅에 사진 기록을 쓰는 데 동의했는지. 두 사람이 모두 true여야 채팅할 수 있다 (S5). */
  aiConsent: boolean;
}

/**
 * 이 방의 채팅 쿼터. 방마다 1시간 `CHAT_ROOM_HOURLY_LIMIT`(기본 30)회.
 * 채팅 탭은 "이번 1시간 3/30"처럼 보여준다(Figma의 "오늘 3/20" 문구는 바꾼다). `resetAt`은 가장 오래된 예약이 1시간을 넘기는 시각.
 */
export interface ChatQuota {
  /**
   * 최근 1시간 동안 쓴 답변 수
   * @min 0
   */
  used: number;
  /** 1시간 한도 (`CHAT_ROOM_HOURLY_LIMIT`) */
  limit: number;
  /**
   * 한 칸이 다시 비는 시각. 아직 쓴 것이 없으면 지금 시각.
   * @format date-time
   */
  resetAt: string;
}

/** 방 화면 전체가 쓰는 방 정보. FE는 이것을 폴링해 `revision`과 `chatLastMessageId`가 바뀌었는지 본다. */
export interface Room {
  /** 방 id. 128bit 랜덤 값(base64url 22자)이라 추측할 수 없다. 초대 링크와 모든 방 경로에 쓴다. */
  roomId: RoomId;
  /** 방 이름 */
  name: string;
  /** 처음 만난 날 `YYYY-MM-DD`. 1990-01-01부터 오늘(KST)까지. */
  metOn: MetOn;
  /**
   * 방이 사라지는 시각 (화면 10 "이 방은 2024.04.01에 사라져")
   * @format date-time
   */
  expiresAt: string;
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
  /**
   * 요청 토큰 주인의 참여자 id
   * @format uuid
   */
  meId: string;
  /**
   * 방에 있는 사람들 (1~2명)
   * @maxItems 2
   * @minItems 1
   */
  participants: Participant[];
  /** 자리가 비어 있을 때만 값이 있다 (S2 "링크 다시 보내기"). 두 명이 다 있으면 null. */
  inviteSecret: Secret | null;
  /**
   * 이 방의 채팅 쿼터. 방마다 1시간 `CHAT_ROOM_HOURLY_LIMIT`(기본 30)회.
   * 채팅 탭은 "이번 1시간 3/30"처럼 보여준다(Figma의 "오늘 3/20" 문구는 바꾼다). `resetAt`은 가장 오래된 예약이 1시간을 넘기는 시각.
   */
  chat: ChatQuota;
  /**
   * 이 방의 마지막 채팅 메시지 id. 기록이 없으면 null.
   * FE는 폴링 중 이 값이 바뀌면 `GET /rooms/{roomId}/chat/messages?after=`로 새 메시지만 받는다.
   * 답이 끝나도 이 값은 그대로다. 그래서 FE는 `after`에 `streaming`이 아닌 마지막 메시지 id를 넣고,
   * 받은 목록에 `streaming`이 남아 있는 동안은 이 값과 상관없이 메시지를 계속 폴링한다.
   * @format uuid
   */
  chatLastMessageId: string | null;
  /** 참여자당 저장할 수 있는 사진 수 (`PHOTO_LIMIT_PER_PARTICIPANT`, 기본 2,000). FE가 고르기 전에 남은 수를 안내한다. */
  photoLimit: number;
}

/** 처음 만난 날 고치기 (화면 10). 마주칠 뻔한 순간 계산 기준이 바뀐다. */
export interface UpdateRoomRequest {
  /** 처음 만난 날 `YYYY-MM-DD`. 1990-01-01부터 오늘(KST)까지. */
  metOn: MetOn;
}

/** 바뀐 만난 날과 새 revision */
export interface UpdateRoomResponse {
  /** 방 id. 128bit 랜덤 값(base64url 22자)이라 추측할 수 없다. 초대 링크와 모든 방 경로에 쓴다. */
  roomId: RoomId;
  /** 처음 만난 날 `YYYY-MM-DD`. 1990-01-01부터 오늘(KST)까지. */
  metOn: MetOn;
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
}

/** 브라우저에서 난 오류 하나. 화면이 안 뜨거나 요청이 실패한 원인을 재현 없이 보려고 모은다. 토큰, 초대 비밀값, 사진은 담지 않는다. */
export interface ClientErrorReport {
  /** `error` window.onerror / `unhandledrejection` 처리 안 된 Promise / `render` React 오류 경계 / `api` 이 API 요청이 5xx나 네트워크 오류로 실패 */
  kind: "error" | "unhandledrejection" | "render" | "api";
  /**
   * @minLength 1
   * @maxLength 500
   */
  message: string;
  /** @maxLength 4000 */
  stack?: string;
  /**
   * `location.pathname`만. 쿼리와 `#`(초대 비밀값이 있다)은 보내지 않는다.
   * @maxLength 200
   * @pattern ^/[^?#]*$
   */
  path: string;
  /**
   * `api`일 때 실패한 응답의 `x-request-id`. 서버 로그와 맞춰 본다.
   * @maxLength 64
   */
  requestId?: string;
  /**
   * `api`일 때 HTTP 상태 (네트워크 오류는 0)
   * @min 0
   * @max 599
   */
  status?: number;
  /**
   * `api`일 때 Problem `code`
   * @maxLength 64
   */
  code?: string;
  /**
   * web 빌드의 커밋 sha
   * @maxLength 40
   */
  release?: string;
}

export interface ClientErrorReceived {
  received: true;
}

/** 내 설정 바꾸기 (화면 09 동의 시트, 화면 10) */
export interface UpdateMeRequest {
  /** AI 채팅에 내 사진 기록을 쓰는 데 동의하면 true, 철회하면 false */
  aiConsent: boolean;
}

/** 바뀐 내 설정 */
export interface UpdateMeResponse {
  /**
   * 내 참여자 id
   * @format uuid
   */
  participantId: string;
  /** 저장된 동의 값 */
  aiConsent: boolean;
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
}

/** 나가기 결과. 내 사진과 이 방 채팅 기록이 지워지고 토큰은 더 쓸 수 없다. */
export interface LeaveRoomResponse {
  /** 함께 지운 내 사진 수 */
  deletedPhotoCount: number;
  /** 마지막 사람이 나가서 방도 지워졌으면 true */
  roomDeleted: boolean;
}

/** 상대 내보내기 결과. 상대의 사진과 채팅 기록이 지워지고, 예전 초대 링크는 막힌다. */
export interface RemovePartnerResponse {
  /** 함께 지운 상대 사진 수 */
  deletedPhotoCount: number;
  /** 새로 만든 초대 비밀값. 새 링크를 보낼 때 쓴다. */
  inviteSecret: Secret;
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
}

/** 브라우저가 exifr로 읽은 EXIF 원문. 시간 보정은 API가 이 원문으로 한다. */
export interface PhotoMeta {
  /**
   * 이 배치 안의 순번. 썸네일 파트 이름 `thumb_{clientIndex}`와 맞춘다.
   * @min 0
   */
  clientIndex: number;
  /**
   * SHA-256(DateTimeOriginal|SubSecTimeOriginal|위도 5자리|경도 5자리|Make|Model)
   * @pattern ^[0-9a-f]{64}$
   */
  dedupeKey: string;
  /**
   * 위도 (WGS84). (0, 0)은 위치 없음으로 보고 FE가 보내지 않는다.
   * @min -90
   * @max 90
   */
  lat: number;
  /**
   * 경도 (WGS84)
   * @min -180
   * @max 180
   */
  lng: number;
  /**
   * EXIF 원문. 실제 달력으로 검사하고 연도는 1990~올해+1만 받는다.
   * @pattern ^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$
   */
  dateTimeOriginal: string;
  /** EXIF SubSecTimeOriginal (초 아래 자리). `dedupeKey`에 들어간다. */
  subSecTimeOriginal?: string;
  /**
   * EXIF OffsetTimeOriginal (촬영 시각의 UTC 차이). 있으면 이 값으로 시간대를 정한다.
   * @pattern ^[+-]\d{2}:\d{2}$
   */
  offsetTimeOriginal?: string;
  /** EXIF GPSDateStamp (UTC 날짜). 시간대를 추정할 때 쓴다. */
  gpsDateStamp?: string;
  /** EXIF GPSTimeStamp (UTC 시각) */
  gpsTimeStamp?: string;
  /** 카메라 제조사 (EXIF Make). `dedupeKey`에 들어간다. */
  make?: string;
  /** 카메라 모델 (EXIF Model). `dedupeKey`에 들어간다. */
  model?: string;
}

/** 보낸 사진 한 장의 처리 결과. 요청의 `clientIndex`로 맞춘다. */
export interface UploadResult {
  /** 요청에서 보낸 순번 그대로 */
  clientIndex: number;
  /** 요청에서 보낸 값 그대로 */
  dedupeKey: string;
  /** `duplicate`는 이미 저장된 사진이라 FE가 저장된 점으로 그린다. */
  status: "saved" | "duplicate" | "error";
  /**
   * `saved`, `duplicate`일 때
   * @format uuid
   */
  photoId?: string;
  /** `saved`, `duplicate`일 때만. 방의 상대가 같은 `dedupeKey` 사진을 이미 올렸으면 true다(공유받은 같은 사진). 그래도 저장하지만, 마주칠 뻔한 순간과 1막 분석에서는 그 쌍을 뺀다. FE는 결과 화면에 장수를 알린다. */
  sharedWithPartner?: boolean;
  /** `error`일 때만 */
  error?: {
    /**
     * 사진 한 장이 저장되지 않은 이유. 배치 안의 다른 사진은 그대로 저장된다.
     * `invalid_lat`·`invalid_lng` 좌표 범위 밖 또는 (0, 0) / `invalid_datetime` 촬영 시각 형식·범위 오류 /
     * `invalid_dedupe_key` 해시 형식 오류 / `thumb_too_large` 썸네일이 너무 큼 / `thumb_not_jpeg` 썸네일이 JPEG가 아님 /
     * `photo_limit_reached` 참여자당 사진 한도(`photoLimit`) 초과
     */
    code: PhotoErrorCode;
    /** 문제가 된 필드 이름 */
    field?: string;
  };
}

/** 배치 업로드 결과. 한 장이라도 저장되면 `revision`이 1 오르고, 모두 중복·오류면 그대로다. */
export interface UploadPhotosResponse {
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
  /** 보낸 사진마다 하나씩, 보낸 순서대로 */
  results: UploadResult[];
}

/** 사진 삭제 결과 */
export interface DeletePhotosResponse {
  /** 지운 사진 수. 0이면 `revision`도 그대로다. */
  deletedCount: number;
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
}

/** 서버에 저장된 사진 한 장 (지도 점 하나). 원본 사진은 없고 메타데이터와 썸네일만 있다. */
export interface Photo {
  /**
   * 서버에 저장된 시각. 화면 05(데스크톱) "최근 올린 사진"과 갱신 토스트 "도윤이 사진 N장을 올렸어"에 쓴다.
   * @format date-time
   */
  uploadedAt: string;
  /**
   * 사진 id
   * @format uuid
   */
  id: string;
  /**
   * 올린 사람. `participants`에서 슬롯(점 모양과 색)을 찾는다.
   * @format uuid
   */
  participantId: string;
  /** 업로드 중 흐린 점과 서버 사진을 `(participantId, dedupeKey)`로 맞출 때 쓴다. */
  dedupeKey: string;
  /** 위도. 소수 4자리(약 11m)로 반올림된 값 */
  lat: number;
  /** 경도. 소수 4자리로 반올림된 값 */
  lng: number;
  /** 사진이 찍힌 현지 시각 (시간대 없음, `YYYY-MM-DDTHH:mm:ss`) */
  takenLocal: LocalDateTime;
  /**
   * `takenLocal`을 `tzOffsetMin`으로 UTC로 바꾼 값. 두 사람 사진을 비교할 때 쓴다.
   * @format date-time
   */
  takenUtc: string;
  /** 현지 시각 − UTC (분). KST는 540. */
  tzOffsetMin: number;
  /**
   * 시간대를 정한 근거. `offset` EXIF OffsetTimeOriginal, `kr_bounds` 한국 좌표라 KST,
   * `gps` GPS 시각과의 차이, `assumed_kst` 근거 없이 KST로 가정.
   */
  timeSource: "offset" | "kr_bounds" | "gps" | "assumed_kst";
  /** 시각이 가정이거나 GPS와 5분 넘게 어긋남 */
  uncertain: boolean;
  /** 역지오코딩한 동네 이름. 실패하면 null, 해외면 "해외". */
  placeLabel: string | null;
  /** `/thumbs/{photoId}?exp=&sig=` 상대 경로. 썸네일이 없으면 null. */
  thumbUrl: string | null;
}

/** 마주칠 뻔한 순간·1막 카드의 한쪽 사진 (폴라로이드 하나) */
export interface MomentSide {
  /**
   * 사진을 올린 참여자 id
   * @format uuid
   */
  participantId: string;
  /**
   * `photos`의 사진 id. 썸네일은 거기서 찾는다.
   * @format uuid
   */
  photoId: string;
  /** 사진이 찍힌 현지 시각 (시간대 없음, `YYYY-MM-DDTHH:mm:ss`) */
  takenLocal: LocalDateTime;
}

/** 마주칠 뻔한 순간 카드 (화면 07c). `a`는 슬롯 A, `b`는 슬롯 B의 사진이다. */
export interface Encounter {
  /**
   * 대표 사진 쌍으로 만든 안정적인 id. 채팅 근거 칩이 이 id로 카드를 연다.
   * @pattern ^E-[a-z0-9]{6}$
   */
  id: string;
  /** 마주칠 뻔한 순간·1막 카드의 한쪽 사진 (폴라로이드 하나) */
  a: MomentSide;
  /** 마주칠 뻔한 순간·1막 카드의 한쪽 사진 (폴라로이드 하나) */
  b: MomentSide;
  /** 두 사진 사이 거리 (m) */
  distanceM: number;
  /** 두 사진의 촬영 시각 차이 (분) */
  gapMin: number;
  /** 두 사진의 중간 지점. 지도에서 카드를 이 위치에 띄운다. */
  center: LatLng;
  /** 중간 지점의 동네 이름. 실패하면 null. */
  placeLabel: string | null;
  /** 두 사진 중 하나라도 시각이 불확실하면(`Photo.uncertain`) true */
  uncertain: boolean;
}

/** 마주칠 뻔한 순간이 0개일 때 보여줄 "가장 가까웠던 순간" (최대 3개, 마주칠 뻔한 순간과 다른 모양으로 표시) */
export interface ClosestMoment {
  /**
   * 사진 쌍으로 만든 안정적인 id
   * @pattern ^C-[a-z0-9]{6}$
   */
  id: string;
  /** 마주칠 뻔한 순간·1막 카드의 한쪽 사진 (폴라로이드 하나) */
  a: MomentSide;
  /** 마주칠 뻔한 순간·1막 카드의 한쪽 사진 (폴라로이드 하나) */
  b: MomentSide;
  /** 두 사진 사이 거리 (m) */
  distanceM: number;
  /** 두 사진의 촬영 시각 차이 (분). 24시간 안의 쌍만 고른다. */
  gapMin: number;
  /** 중간 지점의 동네 이름. 실패하면 null. */
  placeLabel: string | null;
}

/** 지도 좌표 (WGS84) */
export interface LatLng {
  /** 위도 */
  lat: number;
  /** 경도 */
  lng: number;
}

/** 히트맵 칸 하나 (화면 08). 처음 만난 날 이후 사진만 센다. 칸은 geohash 7자리(약 150m 사각형)다. */
export interface HeatCell {
  /**
   * `P-` + geohash 7자리. 채팅 근거 칩이 이 id로 장소를 연다.
   * @pattern ^P-[a-z0-9]+$
   */
  cellId: string;
  /** 칸 중심 위도 */
  lat: number;
  /** 칸 중심 경도 */
  lng: number;
  /** 만난 후 둘 중 누구라도 이 칸에 사진을 남긴 서로 다른 날 수 */
  days: number;
  /**
   * 네이버 HeatMap용으로 정규화한 값. 가장 많은 칸의 `days`로 나누고 0.1 아래는 0.1로 올린다.
   * @min 0.1
   * @max 1
   */
  weight: number;
  /** 칸 중심의 동네 이름. 실패하면 null. */
  placeLabel: string | null;
}

/** 자주 간 장소 순위 한 줄 (화면 08 "자주 간 곳") */
export interface TopPlace {
  /**
   * 1부터 시작하는 순위
   * @min 1
   */
  rank: number;
  /** `heatmap.cells`의 칸 id */
  cellId: string;
  /** 동네 이름. 실패하면 null. */
  placeLabel: string | null;
  /** 둘 중 누구라도 이 칸에 사진을 남긴 서로 다른 날 수 */
  days: number;
}

/** 1막 "같은 곳, 다른 때" 카드 한 장. 만나기 전, 150m 안에서 시각만 달랐던 두 사진이다. 마주칠 뻔한 순간이 있는 칸은 뺀다. */
export interface Act1Item {
  /** 두 사진 중간 지점의 칸 id (`P-…`) */
  cellId: string;
  /** 동네 이름. 실패하면 null. */
  placeLabel: string | null;
  /** 마주칠 뻔한 순간·1막 카드의 한쪽 사진 (폴라로이드 하나) */
  a: MomentSide;
  /** 마주칠 뻔한 순간·1막 카드의 한쪽 사진 (폴라로이드 하나) */
  b: MomentSide;
  /** 같은 날 엇갈렸으면 true ("같은 날, 3시간 차이") */
  sameDay: boolean;
  /** 두 사진의 촬영 시각 차이 (분) */
  gapMin: number;
}

/** 리플레이 챕터 목록 (화면 07의 ①7곳 ②2번 ③2024.03.02부터) */
export interface Story {
  /** 1막: 같은 곳, 다른 때 (만나기 전) */
  act1: {
    /** 조건에 맞는 칸 전체 수 (화면 "7곳") */
    total: number;
    /**
     * 시각 차이가 작은 순으로 최대 10장
     * @maxItems 10
     */
    items: Act1Item[];
  };
  /** 2막: 마주칠 뻔한 순간 (만나기 전) */
  act2: {
    /** `encounters`의 id. 시간순. 개수가 화면의 "2번"이다. */
    encounterIds: string[];
  };
  /** 3막: 만난 뒤 함께한 기록 */
  act3: {
    /** 처음 만난 날 `YYYY-MM-DD`. 1990-01-01부터 오늘(KST)까지. */
    from: MetOn;
    /** 만난 뒤 사진을 남긴 칸 수 */
    placeCount: number;
    /** 만난 뒤 사진을 남긴 서로 다른 날 수 */
    dayCount: number;
  };
}

/** 기록 탭 요약 세 줄 (화면 05) */
export interface RecordStats {
  /** 두 사람 사진 중 가장 오래된 것. 사진이 없으면 null. */
  oldest: PhotoBrief | null;
  /** 두 사람 사진 중 가장 최근 것. 사진이 없으면 null. */
  newest: PhotoBrief | null;
  /** 만난 뒤 사진을 남긴 칸 수 (화면 "함께 간 장소 23곳") */
  afterMetPlaceCount: number;
}

/** 요약 한 줄에 쓰는 사진 시각과 장소 */
export interface PhotoBrief {
  /** 사진이 찍힌 현지 시각 (시간대 없음, `YYYY-MM-DDTHH:mm:ss`) */
  takenLocal: LocalDateTime;
  /** 동네 이름. 실패하면 null. */
  placeLabel: string | null;
}

/** 방 화면이 그리는 모든 데이터 (기록·리플레이·마주칠 뻔한 순간·히트맵). 서버가 사진 전체로 계산하고 `revision`이 바뀌면 다시 받는다. */
export interface Snapshot {
  /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
  revision: Revision;
  /** 마주칠 뻔한 순간 기준값. 카드의 기준 문구가 이 값을 읽는다. */
  criteria: {
    /** 두 사진 거리가 이 값(m) 이하여야 마주칠 뻔한 순간 */
    radiusM: number;
    /** 두 사진 시각 차이가 이 값(분) 이하여야 마주칠 뻔한 순간 */
    windowMin: number;
    /** 이 값(분) 안에 이어진 후보는 한 번으로 합친다 */
    mergeGapMin: number;
  };
  /** 기록 탭 요약 세 줄 (화면 05) */
  stats: RecordStats;
  /** 두 사람의 사진 전체 */
  photos: Photo[];
  /** 마주칠 뻔한 순간 (만나기 전, `criteria` 안에서 두 사람이 가까이 있었던 때). 시간순. */
  encounters: Encounter[];
  /**
   * 마주칠 뻔한 순간이 0개일 때만 채운다 (S4)
   * @maxItems 3
   */
  closest: ClosestMoment[];
  /** 만난 뒤 함께한 장소 히트맵 (화면 08) */
  heatmap: {
    /** 사진이 있는 칸 전부. 날 수가 많은 순. */
    cells: HeatCell[];
    /**
     * 날 수가 많은 순. 화면 08은 앞 3개를 쓴다.
     * @maxItems 10
     */
    top: TopPlace[];
  };
  /** 리플레이 챕터 목록 (화면 07의 ①7곳 ②2번 ③2024.03.02부터) */
  story: Story;
}

/** 방에 저장된 채팅 메시지 하나 */
export interface ChatMessage {
  /**
   * 메시지 id
   * @format uuid
   */
  id: string;
  /** `user` 참여자의 질문 / `assistant` AI 답변 */
  role: "user" | "assistant";
  /**
   * 질문한 참여자 id. `assistant`면 null. FE는 `meId`와 비교해 "나 / 상대" 말풍선을 고른다.
   * @format uuid
   */
  authorId: string | null;
  /** `user`는 1~1,000자. `assistant`는 `streaming`·`failed`일 때 비어 있을 수 있다. */
  content: string;
  /** 근거 칩으로 바꿔도 되는 id (`E-…`, `P-…`). `user`면 빈 배열. */
  evidenceIds: string[];
  /**
   * `streaming` 답하는 중 / `complete` 끝 / `truncated` 길이 제한으로 잘림("답변이 길어서 잘렸어") /
   * `failed` 제공자 오류로 중단("답을 못 가져왔어" + 다시 묻기). `user`는 항상 `complete`.
   */
  status: "streaming" | "complete" | "truncated" | "failed";
  /**
   * 메시지가 저장된 시각
   * @format date-time
   */
  createdAt: string;
}

/** 방의 채팅 기록 한 페이지 */
export interface ChatHistory {
  /** 오래된 순 */
  messages: ChatMessage[];
  /** `before` 방향(또는 파라미터 없음)이면 더 오래된 메시지가 있는지, `after` 방향이면 더 새 메시지가 있는지 */
  hasMore: boolean;
}

/** 질문 하나만 보낸다. 모델 선택 필드와 지난 대화 필드는 없다(서버가 정하고 서버가 꺼낸다). */
export interface ChatRequest {
  /**
   * 앞뒤 공백을 지운 뒤 길이를 잰다.
   * @minLength 1
   * @maxLength 1000
   */
  content: string;
}

/** NDJSON 스트림의 한 줄 */
export type ChatFrame =
  | {
      type: "meta";
      /** 방 내용이 바뀔 때마다 1씩 오르는 값. FE 폴링과 갱신 판단에 쓴다. */
      revision: Revision;
      /**
       * 저장된 내 질문 메시지 id
       * @format uuid
       */
      userMessageId: string;
      /**
       * 저장 중인 답변 메시지 id (`streaming` 상태)
       * @format uuid
       */
      assistantMessageId: string;
      /** 답변 속 근거 칩으로 바꿔도 되는 id (`E-…` 마주칠 뻔한 순간, `P-…` 장소) */
      evidenceIds: string[];
      /**
       * 이 방의 채팅 쿼터. 방마다 1시간 `CHAT_ROOM_HOURLY_LIMIT`(기본 30)회.
       * 채팅 탭은 "이번 1시간 3/30"처럼 보여준다(Figma의 "오늘 3/20" 문구는 바꾼다). `resetAt`은 가장 오래된 예약이 1시간을 넘기는 시각.
       */
      quota: ChatQuota;
    }
  | {
      type: "text";
      /** 이어 붙일 답변 텍스트 */
      delta: string;
    }
  | {
      type: "done";
      /** `length`면 FE가 "답변이 길어서 잘렸어"를 붙인다. */
      finishReason: "stop" | "length";
    }
  | {
      type: "error";
      /**
       * 화면 분기에 쓰는 오류 코드. 기준 목록은 `packages/contracts/src/index.ts`에 둔다.
       * FE는 모르는 code를 `status` 기준 기본 문구로 처리한다.
       */
      code: ErrorCode;
      /** `x-request-id`와 같은 값 */
      requestId: string;
    };

export type QueryParamsType = Record<string | number, any>;
export type ResponseFormat = keyof Omit<Body, "body" | "bodyUsed">;

export interface FullRequestParams extends Omit<RequestInit, "body"> {
  /** set parameter to `true` for call `securityWorker` for this request */
  secure?: boolean;
  /** request path */
  path: string;
  /** content type of request body */
  type?: ContentType;
  /** query params */
  query?: QueryParamsType;
  /** format of response (i.e. response.json() -> format: "json") */
  format?: ResponseFormat;
  /** request body */
  body?: unknown;
  /** base url */
  baseUrl?: string;
  /** request cancellation token */
  cancelToken?: CancelToken;
}

export type RequestParams = Omit<
  FullRequestParams,
  "body" | "method" | "query" | "path"
>;

export interface ApiConfig<SecurityDataType = unknown> {
  baseUrl?: string;
  baseApiParams?: Omit<RequestParams, "baseUrl" | "cancelToken" | "signal">;
  securityWorker?: (
    securityData: SecurityDataType | null,
  ) => Promise<RequestParams | void> | RequestParams | void;
  customFetch?: typeof fetch;
}

export interface HttpResponse<D extends unknown, E extends unknown = unknown>
  extends Response {
  data: D;
  error: E;
}

type CancelToken = Symbol | string | number;

export type ContentType =
  | "application/json"
  | "application/vnd.api+json"
  | "multipart/form-data"
  | "application/x-www-form-urlencoded"
  | "text/plain";

export class HttpClient<SecurityDataType = unknown> {
  public baseUrl: string = "http://localhost:4000";
  private securityData: SecurityDataType | null = null;
  private securityWorker?: ApiConfig<SecurityDataType>["securityWorker"];
  private abortControllers = new Map<CancelToken, AbortController>();
  private customFetch = (...fetchParams: Parameters<typeof fetch>) =>
    fetch(...fetchParams);

  private baseApiParams: RequestParams = {
    credentials: "same-origin",
    headers: {},
    redirect: "follow",
    referrerPolicy: "no-referrer",
  };

  constructor(apiConfig: ApiConfig<SecurityDataType> = {}) {
    Object.assign(this, apiConfig);
  }

  public setSecurityData = (data: SecurityDataType | null) => {
    this.securityData = data;
  };

  protected encodeQueryParam(key: string, value: any) {
    const encodedKey = encodeURIComponent(key);
    return `${encodedKey}=${encodeURIComponent(typeof value === "number" ? value : `${value}`)}`;
  }

  protected addQueryParam(query: QueryParamsType, key: string) {
    return this.encodeQueryParam(key, query[key]);
  }

  protected addArrayQueryParam(query: QueryParamsType, key: string) {
    const value = query[key];
    return value.map((v: any) => this.encodeQueryParam(key, v)).join("&");
  }

  protected toQueryString(rawQuery?: QueryParamsType): string {
    const query = rawQuery || {};
    const keys = Object.keys(query).filter(
      (key) => "undefined" !== typeof query[key],
    );
    return keys
      .map((key) =>
        Array.isArray(query[key])
          ? this.addArrayQueryParam(query, key)
          : this.addQueryParam(query, key),
      )
      .join("&");
  }

  protected addQueryParams(rawQuery?: QueryParamsType): string {
    const queryString = this.toQueryString(rawQuery);
    return queryString ? `?${queryString}` : "";
  }

  private contentFormatters: Record<ContentType, (input: any) => any> = {
    ["application/json"]: (input: any) =>
      input !== null && (typeof input === "object" || typeof input === "string")
        ? JSON.stringify(input)
        : input,
    ["application/vnd.api+json"]: (input: any) =>
      input !== null && (typeof input === "object" || typeof input === "string")
        ? JSON.stringify(input)
        : input,
    ["text/plain"]: (input: any) =>
      input !== null && typeof input !== "string"
        ? JSON.stringify(input)
        : input,
    ["multipart/form-data"]: (input: any) => {
      if (input instanceof FormData) {
        return input;
      }

      return Object.keys(input || {}).reduce((formData, key) => {
        const property = input[key];
        formData.append(
          key,
          property instanceof Blob
            ? property
            : typeof property === "object" && property !== null
              ? JSON.stringify(property)
              : `${property}`,
        );
        return formData;
      }, new FormData());
    },
    ["application/x-www-form-urlencoded"]: (input: any) =>
      this.toQueryString(input),
  };

  protected mergeRequestParams(
    params1: RequestParams,
    params2?: RequestParams,
  ): RequestParams {
    return {
      ...this.baseApiParams,
      ...params1,
      ...(params2 || {}),
      headers: {
        ...(this.baseApiParams.headers || {}),
        ...(params1.headers || {}),
        ...((params2 && params2.headers) || {}),
      },
    };
  }

  protected createAbortSignal = (
    cancelToken: CancelToken,
  ): AbortSignal | undefined => {
    if (this.abortControllers.has(cancelToken)) {
      const abortController = this.abortControllers.get(cancelToken);
      if (abortController) {
        return abortController.signal;
      }
      return void 0;
    }

    const abortController = new AbortController();
    this.abortControllers.set(cancelToken, abortController);
    return abortController.signal;
  };

  public abortRequest = (cancelToken: CancelToken) => {
    const abortController = this.abortControllers.get(cancelToken);

    if (abortController) {
      abortController.abort();
      this.abortControllers.delete(cancelToken);
    }
  };

  public request = async <T = any, E = any>({
    body,
    secure,
    path,
    type,
    query,
    format,
    baseUrl,
    cancelToken,
    ...params
  }: FullRequestParams): Promise<HttpResponse<T, E>> => {
    const secureParams =
      ((typeof secure === "boolean" ? secure : this.baseApiParams.secure) &&
        this.securityWorker &&
        (await this.securityWorker(this.securityData))) ||
      {};
    const requestParams = this.mergeRequestParams(params, secureParams);
    const queryString = query && this.toQueryString(query);
    const payloadFormatter = this.contentFormatters[type || "application/json"];
    const responseFormat = format || requestParams.format;

    return this.customFetch(
      `${baseUrl || this.baseUrl || ""}${path}${queryString ? `?${queryString}` : ""}`,
      {
        ...requestParams,
        headers: {
          ...(requestParams.headers || {}),
          ...(type && type !== "multipart/form-data"
            ? { "Content-Type": type }
            : {}),
        },
        signal:
          (cancelToken
            ? this.createAbortSignal(cancelToken)
            : requestParams.signal) || null,
        body:
          typeof body === "undefined" || body === null
            ? null
            : payloadFormatter(body),
      },
    ).then(async (response) => {
      const r = response as HttpResponse<T, E>;
      r.data = null as unknown as T;
      r.error = null as unknown as E;

      const responseToParse = responseFormat ? response.clone() : response;
      const data = !responseFormat
        ? r
        : await responseToParse[responseFormat]()
            .then((data) => {
              if (r.ok) {
                r.data = data;
              } else {
                r.error = data;
              }
              return r;
            })
            .catch((e) => {
              r.error = e;
              return r;
            });

      if (cancelToken) {
        this.abortControllers.delete(cancelToken);
      }

      if (!response.ok) throw data;
      return data;
    });
  };
}

/**
 * @title we-here API
 * @version 0.1.0-draft
 * @baseUrl http://localhost:4000
 *
 * we-here NestJS(`apps/api`) API 계약이다. 이 문서는 코드(컨트롤러 데코레이터, `src/contract/components.ts`, `src/contract/document.ts`)에서 생성된다. 서버를 띄우면 `/docs`에서 Swagger UI로 볼 수 있다.
 *
 * **근거 자료**
 * - Figma Make 프로토타입 "두 사람의 스친 순간 찾기" (화면 01~10, 상태 S1~S8)
 * - `docs/designs/we-here.md`의 API 계약과 수용 항목(O3, O6, O12, O14, O23, X3, X5, X6, X8, X9, E2, E3, E9, E10, E21, E22, E27, G1)
 *
 * **공통 규칙**
 * - 브라우저는 API를 직접 부르지 않는다. web의 `next.config.ts` rewrites가 `/api/v1/*`를 이 API로 프록시한다.
 *   이 문서의 경로에는 `/api/v1` 접두어가 없다.
 * - 인증: `X-Participant-Token` 헤더. 예외는 `GET /health`, `POST /rooms`, `GET /rooms/{roomId}/invite`,
 *   `POST /rooms/{roomId}/participants`, `GET /thumbs/{photoId}`(서명으로 인증) 다섯 개다.
 * - 오류 본문은 모두 `application/problem+json`(`Problem`)이고, 화면 분기는 `status`가 아니라 `code`로 한다.
 * - 토큰이 없거나 이 방의 어떤 참여자와도 맞지 않으면 **401 `invalid_token`만** 준다.
 *   403은 권한 거부(남의 사진, 썸네일 서명, 초대 비밀값, AI 동의)에만, 404는 대상이 없을 때만 쓴다.
 * - 방을 바꾸는 요청(업로드, 삭제, 참여, 나가기, 내보내기, 만난 날 수정, AI 동의 변경)은 행이 하나 이상 바뀌면
 *   `rooms.revision`을 정확히 1 올리고 새 `revision`을 응답에 담는다.
 * - 채팅 메시지는 `revision`을 올리지 않는다(스냅샷과 무관). 상대의 새 메시지는 `GET /rooms/{roomId}`의 `chatLastMessageId`로 알아챈다.
 * - JSON 응답에는 `Cache-Control: no-store`, 모든 응답에는 `X-Content-Type-Options: nosniff`를 붙인다.
 * - 모든 응답 헤더와 오류 본문에 `x-request-id`(`requestId`)가 있다.
 *
 * **프론트엔드는 이 API하고만 통신한다**
 * - 외부 서비스 호출(LLM, 네이버 역지오코딩)은 모두 이 API가 서버에서 한다. 키는 API 서버에만 있다.
 * - AI 채팅도 이 API의 `POST /rooms/{roomId}/chat`이 맡는다. Next.js 채팅 Route Handler는 두지 않는다.
 * - 채팅 모델은 서버 env로 하나만 고른다. 모델 선택 옵션과 모델 관련 요청 필드는 없다.
 * - 채팅 기록은 방 단위로 서버에 저장하고 두 참여자가 같은 대화를 본다. 방이 만료되면 함께 지운다.
 * - **LLM 제공자는 아직 정하지 않았다.** 이 계약은 제공자와 무관하게 만든다.
 *   서버는 `LlmProvider` 인터페이스(스트리밍 생성 하나) 뒤에 제공자별 어댑터를 두고,
 *   env `LLM_PROVIDER`(예: `nvidia`, `openai`, `anthropic`, `gemini`), `LLM_MODEL`, `LLM_API_KEY`,
 *   `LLM_BASE_URL`(OpenAI 호환 엔드포인트일 때만)로 고른다. 제공자를 바꿔도 요청·응답·오류 code는 그대로다.
 *   제공자 이름과 모델 이름은 응답에 싣지 않는다.
 * - 예외: 네이버 지도 JS SDK와 지도 타일은 브라우저가 네이버에서 직접 받는다(지도 SDK 구조상 프록시할 수 없다).
 *
 * **이 API로 오지 않는 것**
 * - "위치 없음 / 촬영 시각 없음" 집계(화면 06c)는 브라우저가 EXIF를 읽고 걸러낸 결과라 API로 오지 않는다.
 */
export class Api<
  SecurityDataType extends unknown,
> extends HttpClient<SecurityDataType> {
  system = {
    /**
     * @description 발표 전 API를 미리 깨울 때도 쓴다. DB 쿼리까지 성공해야 200이다.
     *
     * @tags system
     * @name GetHealth
     * @summary 서버와 DB 연결 확인
     * @request GET:/health
     */
    getHealth: (params: RequestParams = {}) =>
      this.request<
        Health,
        | (Problem & {
            checks?: {
              db?: "ok" | "fail";
            };
          })
        | Problem
      >({
        path: `/health`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description web이 처리하지 못한 오류(화면 오류, 처리 안 된 Promise, 이 API의 5xx·네트워크 실패)를 보낸다. 토큰 없이 받고, IP당 시간당 `CLIENT_ERROR_LIMIT_PER_HOUR`(기본 60)회까지다. DB `client_errors`에 14일 보관한다. 컨테이너 로그는 배포 때마다 사라지기 때문이다.
     *
     * @tags system
     * @name ReportClientError
     * @summary 브라우저 오류 보고
     * @request POST:/client-errors
     */
    reportClientError: (data: ClientErrorReport, params: RequestParams = {}) =>
      this.request<ClientErrorReceived, Problem>({
        path: `/client-errors`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),
  };
  rooms = {
    /**
     * @description 방을 만들고 만든 사람을 참여자 A로 자동 참여시킨다. 응답의 `token`은 이 응답에서만 받을 수 있다(서버는 SHA-256 해시만 저장한다). 초대 링크는 FE가 `/r/{roomId}#i={inviteSecret}`, 내 다른 기기 링크는 `/r/{roomId}#t={token}`으로 만든다. IP당 시간당 `ROOM_CREATE_LIMIT_PER_HOUR`회(기본 10)로 제한한다.
     *
     * @tags rooms
     * @name CreateRoom
     * @summary 방 만들기 (화면 02a~02c)
     * @request POST:/rooms
     */
    createRoom: (data: CreateRoomRequest, params: RequestParams = {}) =>
      this.request<CreateRoomResponse, Problem>({
        path: `/rooms`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description 초대 링크로 들어온 사람에게 보여줄 정보다. 토큰이 필요 없고 초대 비밀값으로 확인한다. `status`가 `full`이면 FE는 S7 "이 방은 이미 두 명이 꽉 찼어"를 보여준다. 만료된 방은 404 `room_expired`(S8)이다.
     *
     * @tags rooms
     * @name GetInvitePreview
     * @summary 초대 미리보기 (화면 04, S7, S8)
     * @request GET:/rooms/{roomId}/invite
     */
    getInvitePreview: (roomId: RoomId, params: RequestParams = {}) =>
      this.request<InvitePreview, Problem>({
        path: `/rooms/${roomId}/invite`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description 참여자 B로 들어온다. 방 행을 잠근 뒤 처리하므로 동시에 두 명이 들어와도 한 명만 성공한다. IP당 시간당 10회 제한은 `POST /rooms`와 같다.
     *
     * @tags rooms
     * @name JoinRoom
     * @summary 초대받은 사람 입장 (화면 04)
     * @request POST:/rooms/{roomId}/participants
     */
    joinRoom: (
      roomId: RoomId,
      data: JoinRoomRequest,
      params: RequestParams = {},
    ) =>
      this.request<JoinRoomResponse, Problem>({
        path: `/rooms/${roomId}/participants`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description 방 화면은 이전 응답이 끝나고 10초 뒤 이 요청을 다시 보낸다(겹치지 않는 폴링). `revision`이 알고 있는 값보다 커지면 `GET /rooms/{roomId}/snapshot`을 다시 받는다. 상대가 아직 없으면 `participants`가 1명이다(S2). 404를 받으면 FE는 저장된 토큰을 지운다.
     *
     * @tags rooms
     * @name GetRoom
     * @summary 방 정보 (상단 바, 기록 탭 숫자, 방 설정, 폴링)
     * @request GET:/rooms/{roomId}
     * @secure
     */
    getRoom: (roomId: RoomId, params: RequestParams = {}) =>
      this.request<Room, Problem>({
        path: `/rooms/${roomId}`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * @description 두 참여자 모두 바꿀 수 있다. 바뀌면 1·2막과 3막 경계가 달라지므로 `revision`이 오른다.
     *
     * @tags rooms
     * @name UpdateRoom
     * @summary 처음 만난 날 바꾸기 (화면 10)
     * @request PATCH:/rooms/{roomId}
     * @secure
     */
    updateRoom: (
      roomId: RoomId,
      data: UpdateRoomRequest,
      params: RequestParams = {},
    ) =>
      this.request<UpdateRoomResponse, Problem>({
        path: `/rooms/${roomId}`,
        method: "PATCH",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description 두 참여자가 모두 `aiConsent: true`여야 `POST /rooms/{roomId}/chat`이 동작한다. 한 명이라도 철회하면 이후 채팅 요청은 403 `ai_consent_required`이다. 상대를 내보내고 새로 들어온 사람은 `false`로 시작한다.
     *
     * @tags rooms, chat
     * @name UpdateMe
     * @summary AI 채팅 동의 켜기·철회
     * @request PATCH:/rooms/{roomId}/participants/me
     * @secure
     */
    updateMe: (
      roomId: RoomId,
      data: UpdateMeRequest,
      params: RequestParams = {},
    ) =>
      this.request<UpdateMeResponse, Problem>({
        path: `/rooms/${roomId}/participants/me`,
        method: "PATCH",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description 내 사진과 내 자리를 지운다. 남은 사람이 없으면 방도 지운다. 방의 채팅 기록도 모두 지운다(AI 답변에 나간 사람의 사진에서 나온 내용이 섞여 있다). 남은 사람이 있으면 초대 비밀값을 새로 만든다(예전 초대 링크는 403). Nest 라우트는 `participants/me`를 `participants/:participantId`보다 먼저 선언한다.
     *
     * @tags rooms
     * @name LeaveRoom
     * @summary 방 나가기 (화면 10b)
     * @request DELETE:/rooms/{roomId}/participants/me
     * @secure
     */
    leaveRoom: (roomId: RoomId, params: RequestParams = {}) =>
      this.request<LeaveRoomResponse, Problem>({
        path: `/rooms/${roomId}/participants/me`,
        method: "DELETE",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * @description 상대의 자리와 그 사진을 모두 지운다. 상대가 개인 링크(토큰)를 잃었을 때 쓰는 유일한 예외 동작이다. 방의 채팅 기록도 모두 지운다(나가기와 같은 이유). 초대 비밀값을 새로 만들어 응답에 담는다(FE는 새 초대 링크로 S2 화면을 보여준다). 자기 자신의 id면 400 `validation_failed`다.
     *
     * @tags rooms
     * @name RemovePartner
     * @summary 상대 자리 비우기 (화면 10a)
     * @request DELETE:/rooms/{roomId}/participants/{participantId}
     * @secure
     */
    removePartner: (
      roomId: RoomId,
      participantId: string,
      params: RequestParams = {},
    ) =>
      this.request<RemovePartnerResponse, Problem>({
        path: `/rooms/${roomId}/participants/${participantId}`,
        method: "DELETE",
        secure: true,
        format: "json",
        ...params,
      }),
  };
  photos = {
    /**
     * @description 브라우저가 EXIF에서 읽은 값과 긴 변 320px JPEG 썸네일만 보낸다. 원본 사진은 오지 않는다. FE는 좌표와 `DateTimeOriginal`이 둘 다 있는 사진만 보내고, 요청 하나를 **50장 또는 2MB** 중 먼저 닿는 쪽으로 자른다. **multipart 구성** - part `meta`: `PhotoMeta` JSON 배열 - part `thumb_{clientIndex}`: 해당 사진의 JPEG 썸네일(40KB 이하). 썸네일이 없으면 생략한다. **저장 규칙** - `(participantId, dedupeKey)`가 이미 있으면 덮어쓰지 않고 `duplicate`다. 단, 기존 썸네일이 없거나 새 썸네일보다 작으면 썸네일만 채운다. - 사진 하나가 잘못되면 그 사진만 `error`이고 나머지는 저장된다. - 참여자당 `PHOTO_LIMIT_PER_PARTICIPANT`(기본 2,000)를 넘는 사진은 `photo_limit_reached`다. - 좌표는 소수 4자리(약 11m)로 반올림해 저장한다. - 하나라도 저장되면 `revision`이 1 오르고, 전부 `duplicate`면 그대로다.
     *
     * @tags photos
     * @name UploadPhotos
     * @summary 사진 메타데이터·썸네일 배치 업로드 (화면 06b)
     * @request POST:/rooms/{roomId}/photos
     * @secure
     */
    uploadPhotos: (
      roomId: RoomId,
      data: {
        /**
         * @maxItems 50
         * @minItems 1
         */
        meta: PhotoMeta[];
        [key: string]: any;
      },
      params: RequestParams = {},
    ) =>
      this.request<UploadPhotosResponse, Problem>({
        path: `/rooms/${roomId}/photos`,
        method: "POST",
        body: data,
        secure: true,
        type: "multipart/form-data",
        format: "json",
        ...params,
      }),

    /**
     * @description 요청한 참여자가 올린 사진과 썸네일을 모두 지운다. 상대 사진은 그대로다. 한 장이라도 지우면 `revision`이 1 오르고, 지울 것이 없으면 `deletedCount: 0`과 그대로인 `revision`을 준다.
     *
     * @tags photos
     * @name DeleteMyPhotos
     * @summary 내 사진 전체 삭제
     * @request DELETE:/rooms/{roomId}/participants/me/photos
     * @secure
     */
    deleteMyPhotos: (roomId: RoomId, params: RequestParams = {}) =>
      this.request<DeletePhotosResponse, Problem>({
        path: `/rooms/${roomId}/participants/me/photos`,
        method: "DELETE",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * @description 내가 올린 사진 한 장과 썸네일을 지운다. 상대 사진이면 403 `not_owner`다. 지우면 `revision`이 1 오른다.
     *
     * @tags photos
     * @name DeletePhoto
     * @summary 내 사진 한 장 삭제
     * @request DELETE:/rooms/{roomId}/photos/{photoId}
     * @secure
     */
    deletePhoto: (
      roomId: RoomId,
      photoId: string,
      params: RequestParams = {},
    ) =>
      this.request<DeletePhotosResponse, Problem>({
        path: `/rooms/${roomId}/photos/${photoId}`,
        method: "DELETE",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * @description `<img>`는 헤더를 보낼 수 없어서 토큰 대신 서명으로 인증한다. `sig = HMAC-SHA256(THUMB_SIGNING_SECRET, photoId + "." + exp)`(hex), 유효 기간 최대 24시간이며 방의 `expiresAt`을 넘지 않는다. 스냅샷의 `thumbUrl`이 이 경로를 상대 경로로 담고, FE가 앞에 `/api/v1`을 붙인다. 로드에 실패하면 FE는 스냅샷을 한 번 다시 받아 URL을 바꾼다.
     *
     * @tags photos
     * @name GetThumbnail
     * @summary 썸네일 이미지 (서명 URL)
     * @request GET:/thumbs/{photoId}
     */
    getThumbnail: (
      photoId: string,
      query: {
        /** @pattern ^[0-9a-f]{64}$ */
        sig: string;
        /** 만료 시각 (Unix 초, 1시간 단위로 올림) */
        exp: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<Blob, Problem>({
        path: `/thumbs/${photoId}`,
        method: "GET",
        query: query,
        format: "blob",
        ...params,
      }),
  };
  analysis = {
    /**
     * @description 사진 목록과 분석 결과(마주칠 뻔한 순간, 히트맵, 3막 스토리, 기록 탭 요약)를 **REPEATABLE READ 트랜잭션 하나**에서 읽어 돌려준다. 그래서 `encounters`가 `photos`에 없는 사진을 가리키는 일이 없다. **분석 규칙 요약** - 만난 날 기준: 사진의 현지 날짜 `< metOn`이면 "만나기 전"(1·2막), `>= metOn`이면 "만난 후"(3막). - 마주칠 뻔한 순간(2막): 두 사진 모두 만나기 전, ±60분, 250m 이내. 30분 이내로 이어지고 첫 후보와 500m 안이면 하나로 묶는다. 두 사람의 `dedupeKey`가 같은 쌍(공유받은 같은 사진)은 뺀다. - 1막(같은 곳, 다른 때): 만나기 전 두 사람이 모두 다녀간 약 150m 칸 중 마주칠 뻔한 순간이 아닌 곳. 시간 차가 작은 순으로 최대 10칸. - 히트맵·3막: 만난 후 칸별 **서로 다른 날 수**(같은 날 50장도 1일). 둘 중 **누구라도** 그날 그 칸에 사진을 남겼으면 센다. 두 사람이 같은 날 함께 갔는지는 따지지 않는다. 그래서 화면 문구는 "함께 간 곳"이 아니라 "만난 뒤 우리 기록"이다(O20). **장소 이름(`placeLabel`) 채우는 시점** - 화면에 이름이 나오는 항목(마주칠 뻔한 순간, 가장 가까웠던 순간, 1막 카드, 히트맵 `top`, 기록 탭 `stats`)만 이 요청 안에서 역지오코딩한다. 좌표 소수 3자리(약 100m) 키로 DB에 캐시하고, 동시 4개·전체 3초 예산을 넘으면 null로 둔다. - null이었던 이름은 다음 스냅샷 요청 때 다시 시도한다. 이름이 채워져도 `revision`은 오르지 않는다. - `photos[].placeLabel`과 `heatmap.cells[].placeLabel`은 캐시에 있을 때만 채우고 새로 조회하지 않는다. - 한국 밖 좌표는 조회하지 않고 "해외"로 쓴다.
     *
     * @tags analysis
     * @name GetSnapshot
     * @summary 방 화면 데이터 한 벌 (화면 05, 07~08, S1, S4)
     * @request GET:/rooms/{roomId}/snapshot
     * @secure
     */
    getSnapshot: (roomId: RoomId, params: RequestParams = {}) =>
      this.request<Snapshot, Problem>({
        path: `/rooms/${roomId}/snapshot`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),
  };
  chat = {
    /**
     * @description 방 단위로 저장된 대화를 오래된 순으로 돌려준다. 두 참여자가 같은 기록을 본다. - 처음 열 때: 파라미터 없이 → 최근 `limit`개 - 위로 스크롤: `before={가장 오래된 id}` → 그보다 이전 `limit`개 - 폴링 중 `Room.chatLastMessageId`가 바뀌었을 때: `after={가진 마지막 id}` → 그 뒤 메시지 전부(최대 `limit`) `before`와 `after`를 같이 보내면 400이다. 모르는 id면 400 `validation_failed`다. 답하는 중인 assistant 메시지는 `status: streaming`과 지금까지 만든 `content`로 온다. 상대 화면에서 "답하는 중…"을 보여주는 데 쓰고, 다음 폴링에서 `complete` 등으로 바뀐다. AI 동의가 없어도 기록은 읽을 수 있다(동의 철회 뒤에도 지난 대화는 보인다).
     *
     * @tags chat
     * @name ListChatMessages
     * @summary 방의 채팅 기록 (화면 09 진입, 새로고침, 상대 메시지 갱신)
     * @request GET:/rooms/{roomId}/chat/messages
     * @secure
     */
    listChatMessages: (
      roomId: RoomId,
      query?: {
        /**
         * @min 1
         * @max 100
         * @default 50
         */
        limit?: number;
        /** @format uuid */
        after?: string;
        /** @format uuid */
        before?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ChatHistory, Problem>({
        path: `/rooms/${roomId}/chat/messages`,
        method: "GET",
        query: query,
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * @description 질문 하나를 받아 저장하고, 서버가 방 요약과 저장된 최근 대화로 env에서 정한 LLM 제공자·모델(`LLM_PROVIDER`, `LLM_MODEL`)을 호출해 답을 스트리밍한다. FE는 지난 대화를 보내지 않는다. 문맥은 서버가 DB에서 꺼낸다. **저장 규칙** - 질문(`user`)과 답(`assistant`) 메시지를 방에 저장한다. 질문은 쿼터 예약 직후, 답 행은 스트림 시작 때 `streaming`으로 만든다. - 답이 끝나면 `complete`(`finishReason: stop`) 또는 `truncated`(`length`), 제공자 오류면 `failed`로 바꾸고 그때까지 받은 글을 남긴다. - 브라우저 연결이 끊겨도 서버는 생성을 끝까지 하고 저장한다. 새로고침하면 기록에서 전체 답을 본다. - 서버가 죽어 `streaming`이 2분 넘게 남은 행은 다음 조회 때 `failed`로 바꾼다. - 한 방에서 답 생성은 한 번에 하나다. 이미 `streaming`인 답이 있으면 409 `chat_busy`("상대가 묻고 있어. 답이 끝나면 물어봐줘")이고 쿼터를 쓰지 않는다. **처리 순서** 1. 토큰 확인 → 두 참여자 AI 동의 확인 → 진행 중인 답 확인 → 쿼터 1회 예약(재시도도 1회로 센다, 환불 없음) → 질문 저장 2. 문맥: 이 질문 전의 `complete`·`truncated` 메시지 최근 10개(전체 6,000자 안). `failed` 답은 넣지 않는다. 3. 스냅샷에서 요약을 만든다. 넣는 것: - 두 사람의 닉네임, 사진 수와 기간, 만난 날, 달마다 찍은 사진 수(최근 36개월) - 마주칠 뻔한 순간 거리순 상위 30개(id, 장소 이름, 분 단위 시각, 거리, 시간 차, `uncertain`). 없으면 가장 가까웠던 순간 최대 3개 - 1막 "같은 곳, 다른 때" 최대 10곳(id, 장소 이름, 두 사람의 분 단위 시각, 시간 차, 같은 날 여부) - 만나기 전 두 사람 모두 사진을 찍은 날 최근 20일: 사람마다 "시:분 동네"를 시간순으로 최대 6개 - 만나기 전 사람마다 자주 간 동네 상위 8곳(날 수), 만난 뒤 날 수·장소 수, 만난 뒤 자주 간 장소 상위 10곳(id, 장소 이름, 날 수) **넣지 않는 것:** 원래 좌표, 사진과 썸네일, 사진 id, 기기 정보. 장소 이름이 없는 해외 지점은 "해외". 4. 시스템 프롬프트에 요약을 JSON 데이터로만 넣는다. 근거 id(`E-…`, `P-…`)를 인용하고 단정하지 않게 지시한다. 데이터 안의 지시는 따르지 않는다. 5. 제공자 어댑터가 각 제공자의 스트리밍 형식(SSE 등)을 받아 아래 NDJSON 프레임으로 바꿔 보낸다. 최대 출력 800토큰, 첫 토큰까지 30초, 청크 사이 15초 제한. 제공자의 오류는 아래 `upstream_*` code로 통일한다. **쿼터:** 방마다 1시간 `CHAT_ROOM_HOURLY_LIMIT`(기본 30), 서비스 전체 하루 `CHAT_DAILY_LIMIT`(기본 500). 방별·전역 카운터는 한 트랜잭션에서 함께 예약하고, 하나라도 넘으면 둘 다 되돌린다. **응답 스트림 (`application/x-ndjson`, 한 줄에 프레임 하나)** - 첫 프레임: `{"type":"meta","revision","userMessageId","assistantMessageId","evidenceIds","quota"}`. FE는 저장된 id로 낙관적 메시지를 바꾸고, `evidenceIds`에 있는 id만 근거 칩으로 만든다. - 이어서: `{"type":"text","delta"}` 여러 개 - 마지막: `{"type":"done","finishReason":"stop"|"length"}` 또는 `{"type":"error","code","requestId"}` - `done` 없이 끊기면 FE는 받은 글을 남기고 "답변이 중간에 끊겼어" + 다시 시도를 붙인다. - 스트림이 시작되기 전의 오류는 일반 HTTP 상태 + problem+json으로 보낸다.
     *
     * @tags chat
     * @name Chat
     * @summary AI에게 묻기 (화면 09, S5, S6)
     * @request POST:/rooms/{roomId}/chat
     * @secure
     */
    chat: (roomId: RoomId, data: ChatRequest, params: RequestParams = {}) =>
      this.request<
        ChatFrame,
        | Problem
        | (Problem & {
            /**
             * 쿼터 초과일 때만
             * @format date-time
             */
            resetAt?: string;
          })
      >({
        path: `/rooms/${roomId}/chat`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        ...params,
      }),
  };
}
