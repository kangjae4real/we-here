# web

we-here의 Next.js 16 프론트엔드입니다. 두 사람이 각자 사진을 올리면, 사진의 촬영 위치와 시각으로 만나기 전에 마주칠 뻔한 순간을 지도 위에 보여 줍니다. 데이터는 모두 api에서 받고, 브라우저는 같은 출처의 `/api/v1/*`로만 요청합니다.

| 항목 | 스택 |
|---|---|
| 프레임워크 | Next.js 16 (App Router, Turbopack, React Compiler, Cache Components), React 19 |
| 스타일 | Tailwind CSS v4 (`@tailwindcss/turbopack`), shadcn/ui (`base-nova`, Base UI), Pretendard |
| 애니메이션 | Motion |
| 지도 | 네이버 지도 JS API v3 (GL), `react-naver-maps` |
| API 클라이언트 | `contract/openapi.json`으로 만든 코드 (swagger-typescript-api) |
| 사진 메타데이터 | exifr (브라우저에서 EXIF 읽기) |
| 문서·검사 | Storybook 10, Biome, `node --test` |

이 문서의 명령은 모두 **저장소 루트**에서 실행합니다. Node·pnpm 버전과 설치 방법은 [루트 README](../../README.md#시작하기)에 있습니다.

## 실행

DB와 api는 Docker 컨테이너로 띄우고, web은 호스트에서 띄웁니다.

```bash
docker compose up -d --build                 # Postgres + api(포트 4000)
cp apps/web/.env.example apps/web/.env       # 처음 한 번
pnpm dev                                     # web(3000) + Storybook(6006)
pnpm --filter web dev                        # web만 띄울 때
```

| 서비스 | 주소 |
|---|---|
| web | http://localhost:3000 |
| Storybook | http://localhost:6006 |
| api (직접) | http://localhost:4000 |

### web이 api를 부르는 방법

브라우저는 api 주소를 모릅니다. `/api/v1/*` 요청을 Next 서버가 `API_URL`로 넘깁니다(`next.config.ts`의 `rewrites`). 그래서 api에는 CORS 설정이 없습니다.

```bash
curl http://localhost:3000/api/v1/health   # web을 거쳐 api의 /health를 부름
```

채팅 답변은 스트림으로 오고 첫 글자가 늦을 수 있어서, 프록시가 응답을 기다리는 시간을 60초로 늘려 두었습니다(`experimental.proxyTimeout`).

## 환경 변수 (`apps/web/.env`)

| 변수 | 필수 | 설명 |
|---|---|---|
| `API_URL` | 예 | `/api/v1/*`를 넘길 api 주소. 기본값 `http://localhost:4000`. 없으면 `next dev`·`next build`가 `API_URL is not set` 오류로 멈춥니다. Storybook은 없어도 뜹니다 |
| `NEXT_PUBLIC_NAVER_MAP_CLIENT_ID` | 아니요 | 네이버 지도 Client ID. 없으면 대체 지도를 그립니다([지도](#지도)) |
| `NEXT_PUBLIC_RELEASE` | 아니요 | 브라우저 오류 보고에 붙는 배포 버전. 배포할 때 CI가 커밋 sha를 넣습니다 |

- 값은 `next dev`·`next build`를 시작할 때 읽습니다. 바꾸면 개발 서버를 다시 시작하고, 프로덕션은 다시 빌드합니다. 빌드 결과물에 값이 들어갑니다.
- 네이버 지도 키는 NCP 콘솔의 Maps > Application에서 Client ID를 복사하고, Web 서비스 URL에 `http://localhost:3000`을 등록해야 인증이 됩니다. Client Secret은 서버용이라 브라우저 코드에 넣지 않습니다.

## 화면과 경로

| 경로 | 화면 | 코드 |
|---|---|---|
| `/` | 첫 화면 | `features/entry/Landing.tsx` |
| `/new` | 방 만들기: 방 이름 → 내 닉네임 → 처음 만난 날 → 초대 링크 공유 | `features/entry/NewRoomWizard.tsx` |
| `/r/{roomId}/join#i={inviteSecret}` | 초대받은 사람이 닉네임을 정하고 참여 | `features/entry/JoinScreen.tsx` |
| `/r/{roomId}` | 방 화면 | `features/room/RoomScreen.tsx` |

- 방 만들기의 단계는 `?step=`(없음, `1`, `2`, `invite`)에 있어서 휴대폰의 뒤로 가기 제스처가 한 단계씩 돌아갑니다. 초대 단계에서 새로고침해도 같은 방을 이어 쓰도록, 만든 방은 `sessionStorage`에 둡니다. 초대 단계는 상대가 들어올 때까지 방을 조회하다가 들어오면 방 화면으로 넘어갑니다.
- 방 만들기·참여·방 페이지는 정적인 껍데기이고, 주소의 값(`?step=`, `roomId`, `#` 뒤)은 Suspense 안의 클라이언트 컴포넌트가 읽습니다.
- 열 수 없는 방은 `features/entry/GoneScreen.tsx`가 이유별로 안내합니다: 꽉 찬 방, 없거나 30일이 지난 방, 내 자리가 비워짐, 이 기기에 토큰이 없음, 바뀐 초대 링크.

### 방 화면

지도가 화면 전체를 채우고, 탭은 모바일에서는 아래 시트(접힘·중간·전체 세 높이), 768px 이상에서는 왼쪽 패널에 들어갑니다.

| 탭·흐름 | 내용 | 코드 (`features/room/`) |
|---|---|---|
| 기록 | 두 사람의 사진 수, 가장 오래된·최근 기록, 만난 뒤 함께 간 곳 수, 사진 목록과 삭제, 내 개인 링크 보관 안내. 상대가 아직 없으면 초대 링크 | `records/` |
| 리플레이 | 타임라인을 재생하면 달마다 사진이 나타나고, 마주칠 뻔한 순간에서 두 사람이 다가가는 연출 뒤 카드가 열림 | `replay/` |
| 히트맵 | 만난 뒤 함께 간 곳의 히트맵과 자주 간 장소 순위 | `heat/` |
| 채팅 | 두 사람이 모두 AI 사용에 동의하면 열리는 공용 AI 채팅. 답의 근거 칩을 누르면 리플레이의 그 순간으로 이동 | `chat/` |
| 사진 올리기 | 사진 고르기 → 읽기 → 결과(저장, 상대도 올린 사진, 위치·시각 없음, 읽지 못함) | `upload/` |
| 방 설정 | 처음 만난 날 수정, 개인 링크 복사, AI 끄기, 상대 자리 비우기, 내 사진 모두 지우기, 방 나가기 | `settings/` |

`contract.ts`가 방 셸(`RoomScreen`)과 각 패널이 주고받는 타입(탭, 지도 장면 `MapScene`, 리플레이, 채팅)을 정합니다. 여기 타입을 바꿀 때는 쓰는 컴포넌트를 함께 고칩니다.

## 방 접근과 토큰

로그인이 없습니다. 방을 만들거나 참여하면 api가 참여자 토큰을 주고, web은 이를 방마다 `localStorage`의 `we-here:token:{roomId}`에 저장합니다(`lib/session.ts`). 이 토큰이 그 방에 들어가는 유일한 열쇠입니다.

| 링크 | 형태 | 용도 |
|---|---|---|
| 초대 링크 | `/r/{roomId}#i={inviteSecret}` | 상대에게 보냄. 토큰이 없는 기기에서 열면 참여 화면으로 넘어감 |
| 개인 링크 | `/r/{roomId}#t={token}` | 내 자리를 다른 기기에서 열 때. 방을 만들거나 참여한 직후 기록 탭이 보관하라고 안내함 |

- 비밀값은 `#` 뒤에 있어서 서버로 보내지지 않습니다. 방 화면이 값을 처리한 뒤 주소창에서 지우므로, 주소를 복사해도 토큰이 따라가지 않습니다.
- `#t=`가 이미 저장된 다른 토큰과 다르면, api가 그 토큰을 받아들인 뒤에만 바꿉니다. 오래되었거나 남이 심은 링크가 쓰던 자리를 지우지 못하게 하기 위해서입니다.
- api가 401을 주면 토큰을 지우고 "내 자리가 비워짐" 화면을, 404를 주면 "없거나 30일이 지난 방" 화면을 보여 줍니다.

## 데이터 흐름

### API 클라이언트

- `src/lib/api.gen.ts`는 `contract/openapi.json`으로 만든 파일입니다. **직접 고치지 않습니다.** api 계약이 바뀌면 다시 만들어 함께 커밋합니다. CI가 다시 만든 결과와 커밋된 파일이 다르면 실패합니다.

  ```bash
  pnpm --filter api contract:emit   # api 코드 → contract/openapi.json
  pnpm --filter web api:gen         # contract/openapi.json → src/lib/api.gen.ts
  ```

- 화면은 `src/lib/api.ts`의 `api`를 씁니다. 기본 주소는 `/api/v1`이고, 실패하면 항상 `ApiError`를 던집니다. 화면은 HTTP 상태가 아니라 `code`(api의 오류 코드, 응답이 없으면 `"network"`)로 분기합니다.
- 토큰은 `auth(token)`으로 `X-Participant-Token` 헤더에 넣습니다. 썸네일 주소는 api 기준 상대 경로라 `thumbSrc()`로 `/api/v1`을 붙입니다.

### 방 불러오기와 폴링 (`features/room/useRoom.ts`)

- `GET /rooms/{id}`를 응답이 끝난 뒤 10초마다 다시 부릅니다. `revision`이 올라가면 `GET /rooms/{id}/snapshot`(마주칠 뻔한 순간, 히트맵, 통계)도 다시 받습니다.
- 탭이 숨겨지면 멈추고, 네트워크 오류나 5xx면 간격을 두 배씩 늘려 최대 60초까지 기다립니다. 내가 무언가를 바꾼 뒤에는 `refresh()`로 바로 다시 부릅니다.
- 썸네일 URL 서명이 최대 24시간이라, 오래 열어 둔 탭도 6시간마다 스냅샷을 새로 받습니다. 장소 이름이 비어 있으면 api가 다음 요청에서 채우므로 최대 3번 더 받습니다.
- `model.ts`의 `toView`가 api의 Room과 Snapshot을 화면용 모델로 바꿉니다. `a`·`b`는 api의 슬롯 A(방을 만든 사람, 파란 원)와 B(초대받은 사람, 주황 마름모)라서, 두 사람이 같은 색과 모양을 봅니다.

### 사진 올리기 (`features/room/upload/`)

- **원본 사진은 보내지 않습니다.** 브라우저에서 exifr로 EXIF(촬영 시각, GPS, 기기)를 읽고, 메타데이터와 긴 변 320px 이하·40KB 이하 JPEG 썸네일만 보냅니다.
- 촬영 시각이 없으면 `noTime`, 위치가 없으면 `noLocation`, 읽지 못하면 `unreadable`로 건너뜁니다. Chrome의 HEIC처럼 브라우저가 디코딩하지 못하면 EXIF에 들어 있는 작은 썸네일을 씁니다.
- 중복 판별용 `dedupeKey`는 촬영 시각·위치·기기 값의 SHA-256입니다. `crypto.subtle`이 필요해서 **https나 localhost에서만** 올릴 수 있습니다.
- 한 요청에 사진 50장 또는 썸네일 약 1.9MB까지 나눠 보냅니다(api 한도 2MiB). 이 값들은 api 쪽 상수와 맞아야 하고, `photos.test.mjs`가 이를 확인합니다.

### 채팅 (`features/room/chat/`)

- `POST /rooms/{id}/chat`의 응답은 NDJSON 스트림이고, `thread.ts`의 `readFrames`가 한 줄씩 읽습니다. 내 질문의 답은 실시간으로 표시합니다.
- 대화 기록은 두 사람이 함께 봅니다. 방 폴링에서 새 메시지가 보이면 기록을 받고, 상대의 답이 쓰이는 중이면 3초마다 다시 받습니다.
- 답 안의 근거 표시(`[E-…]`, `[P-…]`)는 지우고, 리플레이에서 보여 줄 수 있는 첫 근거를 "이 순간 리플레이에서 보기" 칩으로 바꿉니다.

## 지도

- `NEXT_PUBLIC_NAVER_MAP_CLIENT_ID`가 있으면 `MapCanvas.tsx`가 네이버 지도 스크립트(GL 서브모듈)를 한 번만 불러옵니다. 15초 안에 준비되지 않거나 인증에 실패하면(잘못된 키, 등록하지 않은 주소) "네이버 지도를 불러오지 못했어요"와 함께 대체 지도로 바꿉니다.
- 키가 없으면 처음부터 대체 지도(`map/Placeholder.tsx`, 서울 동네 이름만 있는 그림)를 그립니다. e2e도 키 없이 이 지도로 돕니다.
- 사진 점, 히트맵, 리플레이 연출은 네이버 마커가 아니라 지도 위에 얹은 SVG(`map/Overlay.tsx`)로 그립니다. 좌표는 CSS 변수(`--ox`, `--oy`, `--k`)로 옮기므로, 지도를 움직여도 React가 다시 렌더링하지 않습니다. 좌표 변환, 카메라 위치 계산, 겹치는 점 펼치기는 `map/geo.ts`에 있습니다.

## 오류 처리와 보고

- 화면 오류는 `app/error.tsx`, 루트 레이아웃 오류는 `app/global-error.tsx`가 받아 `features/ui/ErrorScreen.tsx`를 보여 줍니다.
- 루트 레이아웃의 `ErrorReporter`가 처리되지 않은 오류와 Promise 거부를, `lib/api.ts`가 api 5xx·`validation_failed`·네트워크 실패(온라인일 때만)를 `POST /api/v1/client-errors`로 보냅니다(`lib/report.ts`).
- 보고에는 경로(pathname)와 오류 내용만 들어가고, 쿼리, `#` 뒤의 토큰·초대 비밀값, 사진은 들어가지 않습니다. 같은 오류는 한 번만, 페이지를 열 때마다 최대 10개까지 보냅니다.
- api가 이를 14일 보관합니다. 운영에서 조회하는 방법은 [루트 README](../../README.md#브라우저-오류-수집)에 있습니다.

## 디렉토리 구조

```
apps/web/
├── .storybook/                 # Storybook 설정 (main.ts, preview.ts)
├── public/
├── src/
│   ├── app/                    # 경로(page.tsx), layout, error, global-error, globals.css, fonts.ts
│   ├── features/
│   │   ├── entry/              # 첫 화면, 방 만들기, 참여, 열 수 없는 방 안내
│   │   ├── room/
│   │   │   ├── RoomScreen.tsx  # 지도 + 탭 셸
│   │   │   ├── useRoom.ts      # 방 불러오기와 폴링
│   │   │   ├── model.ts        # api 응답 → 화면 모델 (toView)
│   │   │   ├── contract.ts     # 셸과 패널이 공유하는 타입
│   │   │   ├── MapCanvas.tsx   # 네이버 지도 또는 대체 지도
│   │   │   ├── map/            # 좌표 변환, 카메라, SVG 오버레이, 대체 지도
│   │   │   ├── records/        # 기록 탭
│   │   │   ├── replay/         # 리플레이 탭, 타임라인, 순간 카드
│   │   │   ├── heat/           # 히트맵 탭
│   │   │   ├── chat/           # 채팅 탭, 스트림 파서
│   │   │   ├── upload/         # 사진 올리기, EXIF·썸네일·배치
│   │   │   ├── settings/       # 방 설정
│   │   │   └── shell/          # 위 바, 데스크톱 패널, 모바일 아래 시트
│   │   └── ui/                 # 공용 컨트롤, A·B 마크, 모션 프리셋, 날짜 입력, 오류 화면
│   ├── components/ui/          # shadcn/ui 컴포넌트 + story
│   ├── hooks/                  # shadcn 컴포넌트가 쓰는 훅
│   └── lib/
│       ├── api.gen.ts          # 생성된 API 클라이언트 (직접 수정 금지)
│       ├── api.ts              # 클라이언트 설정, ApiError
│       ├── session.ts          # 방별 토큰, 초대·개인 링크
│       ├── report.ts           # 브라우저 오류 보고
│       ├── highlighter.tsx     # shiki (code-block 컴포넌트용)
│       └── utils.ts            # cn()
├── biome.json
├── components.json             # shadcn/ui CLI 설정
└── next.config.ts
```

`@/*`는 `src/*`를 가리킵니다(`tsconfig.json`).

## 스타일

- **Tailwind CSS v4**: Next에서는 Turbopack 로더 `@tailwindcss/turbopack`이, Storybook에서는 `@tailwindcss/vite`가 처리합니다. PostCSS 설정 파일은 없습니다.
- **디자인 토큰**: `src/app/globals.css`의 `@theme inline`에 있습니다. `bg`, `surface`, `line`, `ink`, `sub`, `disabled`, `butter`(`-press`, `-soft`), 참여자 색 `a`·`b`(`-soft`), 히트맵 `heat-1~3`, `error`, `success`, 지도 색 `land`·`water`·`park`·`map-label`, 그림자 `shadow-soft`. `bg-bg`, `text-sub`, `bg-a`처럼 씁니다.
  - `border-b`는 Tailwind의 아래 테두리 두께라서, B 색 테두리는 `border-(--color-b)`로 씁니다.
  - 숫자 폭을 맞출 때는 `tnum` 유틸리티를 씁니다.
- **shadcn/ui 토큰**: 라이트 `:root`를 같은 팔레트로 맞춰 두었습니다. 앱은 라이트 테마만 쓰고, `.dark`는 Storybook의 테마 전환용입니다.
- **폰트**: 본문은 Pretendard Variable(`pretendard` 패키지)이고, 그다음이 Geist입니다. `src/app/fonts.ts`가 `next/font/google`로 Geist(`--font-geist-sans`)와 Geist Mono(`--font-geist-mono`)를 정의하고, `layout.tsx`와 Storybook이 함께 씁니다.
- **애니메이션**: 공용 값(`spring`, `sheetSpring`, `press`, `rise`, `pop` 등)은 `src/features/ui/motion.ts`에 있습니다. 리플레이의 움직임이 서비스의 핵심이라, OS의 동작 줄이기 설정과 관계없이 모든 애니메이션을 재생합니다(`MotionProvider`의 `reducedMotion="never"`). 이 판단을 한곳에 두기 위해 motion의 `useReducedMotion` 대신 `features/ui/motion.ts`의 것을 씁니다.
- **컴포넌트**: 화면은 대부분 `features/ui/`의 디자인 컨트롤(`Button`, `TextField`, `Segmented`, `Toast`, `ConfirmDialog` 등)을 씁니다. `components/ui/`에서 지금 화면이 쓰는 것은 `calendar`와 `popover`뿐입니다.
- **문구**: 화면 문구는 해요체로 씁니다. 서비스 이름은 화면에서만 "우리, 여기"이고, 코드와 문서에서는 we-here입니다.

## Next.js 설정 (`next.config.ts`)

| 설정 | 이유 |
|---|---|
| `output: "standalone"` | Docker 이미지에 `server.js`와 필요한 `node_modules`만 담음 |
| `cacheComponents: true` | 다른 페이지로 가도 이전 페이지를 숨긴 채 남겨 둡니다. 그래서 방 화면과 참여 화면은 다시 보일 때 상태를 처음으로 돌립니다(`useLayoutEffect` 정리 함수). 그러지 않으면 방 ↔ 참여 사이를 계속 오갑니다 |
| `partialPrefetching: true` | `<Link>`가 페이지 전체 대신 경로별 App Shell만 미리 불러옴. Cache Components와 함께 켜는 설정 |
| `reactCompiler: true` | React Compiler가 메모이제이션을 맡습니다 |
| `experimental.proxyTimeout: 60_000` | 채팅 스트림이 프록시에서 끊기지 않게 함 |
| `rewrites` | `/api/v1/*` → `API_URL` |

이 버전의 Next.js는 학습 데이터와 API가 다를 수 있습니다. 코드를 쓰기 전에 `apps/web/node_modules/next/dist/docs/`의 문서를 확인합니다(`AGENTS.md`).

## 스크립트

`pnpm --filter web <명령>`으로 실행합니다.

| 명령 | 내용 |
|---|---|
| `dev` | `next dev` (포트 3000) |
| `build` / `start` | 프로덕션 빌드 / 실행 (`API_URL` 필요) |
| `lint` | `biome check` |
| `format` | `biome format --write` |
| `test` | `node --test`로 `src/**/*.test.mjs` 실행 |
| `api:gen` | `contract/openapi.json` → `src/lib/api.gen.ts` |
| `storybook` | `storybook dev -p 6006` |
| `build-storybook` | 정적 Storybook을 `storybook-static/`에 빌드 |

## 테스트

```bash
pnpm --filter web test
```

브라우저 없이 확인할 수 있는 순수 로직만 Node 내장 테스트 러너로 검사합니다. Node가 TypeScript 타입을 지우고 바로 실행하므로, 테스트하는 `.ts` 파일은 React나 `@/` 경로를 런타임에 import하면 안 됩니다(`import type`은 괜찮습니다).

| 파일 | 검사하는 것 |
|---|---|
| `features/room/chat/thread.test.mjs` | NDJSON 스트림 읽기, 근거 표시 지우기, 대화 기록 합치기 |
| `features/room/upload/photos.test.mjs` | `dedupeKey`, 요청 나누기, multipart 파트 (api 파서와 맞아야 함) |
| `features/room/map/geo.test.mjs` | 겹치는 점 펼치기, 같은 지점으로 온 순간의 두 사진 떼어 놓기 |
| `features/ui/date.test.mjs` | 처음 만난 날 입력 |

- 컴포넌트 테스트 러너는 아직 없습니다.
- 실제 브라우저에서 두 사람이 함께 쓰는 시나리오는 `apps/e2e`(Playwright)에 있습니다. 실행 방법은 [루트 README](../../README.md#브라우저-시나리오-appse2e)에 있습니다.
- CI는 `pnpm lint`, `pnpm --filter web build`, `pnpm --filter web test`, `api:gen` 결과 비교를 실행합니다.

## shadcn/ui와 Storybook

### 컴포넌트 추가

```bash
pnpm --filter web exec shadcn add dialog
pnpm --filter web format
```

shadcn CLI는 세미콜론 없이 코드를 만들어서 Biome 포맷과 맞지 않습니다. 추가한 뒤 꼭 `format`을 실행합니다. `src/components/ui/`, `src/hooks/`, `src/lib/highlighter.tsx`, `src/lib/api.gen.ts`는 Biome lint에서 빠져 있습니다(`biome.json`).

### Storybook

```bash
pnpm --filter web storybook   # http://localhost:6006
```

| 항목 | 설정 |
|---|---|
| 프레임워크 | `@storybook/nextjs-vite` (App Router 모드) |
| 애드온 | `addon-docs`(문서 페이지 자동 생성), `addon-a11y`(접근성 검사), `addon-themes`(라이트·다크 전환) |
| story 위치 | `src/**/*.stories.@(ts\|tsx)`, 컴포넌트 옆에 둠 |
| title | shadcn 컴포넌트는 `"UI/<이름>"` (예: `button.stories.tsx`) |

앱과 같은 폰트와 `globals.css`를 씁니다(`.storybook/preview.ts`).

## Docker 이미지

로컬 `compose.yaml`은 web을 띄우지 않습니다. 운영 이미지는 루트 `Dockerfile`의 `web` 타깃으로 만듭니다.

```bash
docker build --target web \
  --build-arg API_URL=http://api:4000 \
  --build-arg NEXT_PUBLIC_NAVER_MAP_CLIENT_ID=... \
  -t we-here-web:local .
```

- `API_URL`, `NEXT_PUBLIC_NAVER_MAP_CLIENT_ID`, `NEXT_PUBLIC_RELEASE`는 빌드할 때 결과물에 들어가므로 빌드 인자로 넘기고, 바꾸면 다시 빌드합니다.
- 컨테이너는 `node apps/web/server.js`로 포트 3000에서 뜹니다.
- 자동 배포는 [루트 README](../../README.md#배포)에 있습니다.

## 로컬 개발 팁

- **두 사람으로 테스트하기**: 토큰이 브라우저의 `localStorage`에 있으므로, 일반 창에서 방을 만들고 시크릿 창이나 다른 브라우저에서 초대 링크를 엽니다.
- **다른 기기에서 내 자리 열기**: 설정의 "개인 링크 복사"로 받은 `#t=` 링크를 엽니다.
- **휴대폰으로 확인하기**: `http://192.168.x.x:3000`처럼 LAN 주소로 열면 https가 아니라서 사진 올리기가 "사진은 https 주소에서만 올릴 수 있어요"로 막히고, 네이버 지도도 등록하지 않은 주소라 대체 지도로 바뀝니다. 업로드와 지도는 PC의 `localhost`에서 확인하거나 HTTPS 주소로 엽니다.
- **AI 오류·지연 화면**: api의 `LLM_FAKE_SCENARIO`, `LLM_FAKE_DELAY_MS`로 만듭니다([api README](../api/README.md#로컬-개발-팁)).

## 트러블슈팅

### `API_URL is not set: cp apps/web/.env.example apps/web/.env`

`apps/web/.env`가 없거나 `API_URL`이 비어 있습니다. 위 명령으로 만들고 개발 서버를 다시 시작합니다.

### 방이 계속 "연결이 안 돼서 다시 시도하는 중이에요…"

web이 api에 닿지 못하는 상태입니다. api가 떠 있는지(`curl http://localhost:4000/health`), `API_URL`이 맞는지 확인합니다. `API_URL`을 고쳤다면 개발 서버를 다시 시작합니다.

### "이 기기에선 열 수 없는 방이에요"

이 브라우저에 그 방의 토큰이 없습니다. 다른 브라우저나 시크릿 창에서 열었거나, 사이트 데이터를 지웠을 때 나옵니다. 내 개인 링크나 초대 링크로 엽니다.

### 지도에 "네이버 지도를 불러오지 못했어요"가 나온다

Client ID가 틀렸거나, 연 주소가 NCP의 Web 서비스 URL에 등록되어 있지 않습니다. `http://localhost:3000`이 아니라 `127.0.0.1`이나 LAN 주소로 열어도 이렇게 됩니다. 키를 바꿨다면 개발 서버를 다시 시작합니다.
