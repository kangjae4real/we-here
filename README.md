# we-here

프론트엔드(Next.js)와 백엔드(NestJS)를 한 저장소에서 관리하는 모노레포입니다. 패키지 관리는 pnpm workspace, 작업 실행은 Turborepo가 맡습니다.

| 영역 | 스택 |
|---|---|
| 모노레포 | pnpm 11 workspace, Turborepo 2.11 |
| `apps/web` | Next.js 16 (App Router, Turbopack, React Compiler), React 19, Tailwind CSS v4, shadcn/ui (Base UI), Motion, Storybook 10, Biome |
| `apps/api` | NestJS 12 (ESM), Vitest, oxlint, Prettier |
| `apps/e2e` | Playwright (iPhone Safari, Android Chrome) 브라우저 e2e와 운영 스모크 테스트 |

## 시작하기

### 1. 요구 사항

- **Node.js 24.22.3** (루트 `.node-version`). 최소 버전은 24.15.0입니다(루트 `package.json`의 `engines.node`).
- **pnpm 11.25.0** (루트 `package.json`의 `packageManager`)

`pnpm-workspace.yaml`에 `engineStrict: true`가 있어서 Node 24.15.0 미만에서는 `pnpm install`이 실패합니다(api의 `@nestjs/schematics`가 `^24.15.0`을 요구). 버전 관리자(fnm, nvm, mise 등)는 루트의 `.node-version`을 읽습니다. `Dockerfile`과 CI도 같은 버전을 쓰므로, 로컬과 컨테이너에 같은 의존성이 설치됩니다.

```bash
fnm use --install-if-missing          # fnm, mise는 .node-version을 바로 읽음
nvm install "$(cat .node-version)"    # nvm은 .nvmrc만 읽으므로 버전을 넘김
```

Node 24에 포함된 corepack을 켜두면, 저장소 안에서 `pnpm`을 실행할 때 `packageManager`에 적힌 버전이 자동으로 사용됩니다.

```bash
corepack enable
```

### 2. 의존성 설치

반드시 **저장소 루트**에서 설치합니다. 모든 앱의 의존성이 루트의 `pnpm-lock.yaml` 하나로 관리됩니다.

```bash
git clone https://github.com/kangjae4real/we-here.git
cd we-here
pnpm install
```

### 3. 개발 서버 실행

DB(Postgres)와 api는 Docker 컨테이너로, web은 호스트에서 띄웁니다. 로컬에 Postgres를 설치할 필요 없이 Docker만 있으면 됩니다.

```bash
docker compose up -d --build                 # Postgres + api. 처음에는 이미지 빌드로 몇 분 걸림
cp apps/web/.env.example apps/web/.env       # 처음 한 번 (API_URL=http://localhost:4000)
pnpm dev                                     # web + Storybook
```

| 서비스 | 주소 | 실행 위치 |
|---|---|---|
| web (Next.js) | http://localhost:3000 | 호스트 (`pnpm dev`) |
| Storybook | http://localhost:6006 | 호스트 (`pnpm dev`) |
| api (NestJS) | http://localhost:4000 | 컨테이너 |
| Postgres | `127.0.0.1:5432` | 컨테이너 |

Turborepo의 터미널 UI에서 web과 Storybook의 로그가 각각 따로 표시됩니다. `Ctrl+C`를 누르면 둘 다 종료되고, 컨테이너는 `docker compose stop`을 할 때까지 계속 떠 있습니다. Storybook은 시작할 때 브라우저 탭을 자동으로 엽니다.

### web이 api를 찾는 방법

브라우저는 api를 직접 부르지 않습니다. web의 `/api/v1/*` 요청을 Next 서버가 `apps/web/.env`의 `API_URL`로 넘깁니다(`next.config.ts`의 `rewrites`). 그래서 api에는 CORS 설정이 없고, api 주소를 바꿀 때는 `API_URL`만 고친 뒤 web 개발 서버를 다시 시작합니다.

```bash
curl http://localhost:4000/health          # api 직접 호출: {"status":"ok","checks":{"db":"ok"}}
curl http://localhost:3000/api/v1/health   # web을 거쳐서: 같은 응답
```

`API_URL`이 없으면 `next dev`와 `next build`가 `API_URL is not set` 오류로 멈춥니다. Storybook은 `API_URL` 없이도 뜹니다. web의 환경 변수는 [`apps/web/.env.example`](apps/web/.env.example)에 설명이 있습니다.

## Docker 환경

루트의 `compose.yaml` 하나가 Postgres(`db`)와 api 프로덕션 이미지(`api`)를 띄웁니다. web은 컨테이너로 띄우지 않습니다. 이미지는 루트 `Dockerfile`의 `api` 타깃으로 만듭니다.

```bash
docker compose up -d --build     # 띄우기. api 소스를 바꿨다면 --build로 이미지를 다시 만듦
docker compose logs -f api
docker compose stop              # 멈추기 (데이터 유지)
docker compose down              # 컨테이너 삭제. DB 볼륨은 남고, -v를 붙이면 DB까지 삭제
```

- **api 설정:** 호스트에서 띄울 때와 같은 파일을 씁니다. `apps/api/.env.example`을 기본값으로 읽고, `apps/api/.env`가 있으면 그 값이 이깁니다. `DATABASE_URL`(컨테이너 안의 `db`)과 `PORT`(4000)만 compose가 고정합니다. `.env`를 바꾸면 `docker compose up -d api`로 컨테이너를 다시 만듭니다.
- **api 코드를 고치면서 개발할 때:** 컨테이너 api는 소스를 바꿔도 다시 빌드하지 않습니다. `docker compose stop api`로 멈추고 호스트에서 `pnpm --filter api dev`(watch 모드)로 띄웁니다. 같은 포트(4000)라 web 설정은 그대로입니다. 자세한 순서는 [`apps/api/README.md`](apps/api/README.md#실행)에 있습니다.
- **DB만 필요할 때:** `docker compose up -d db`. api e2e 테스트도 이 DB를 씁니다.
- **서버에 올릴 때:** 같은 `compose.yaml`을 씁니다. `apps/api/.env`에 `NODE_ENV=production`, `API_DOCS=off`, 새로 만든 `THUMB_SIGNING_SECRET`(32자 이상), 실제 `GEOCODER`·`LLM_*` 값을 넣고 `docker compose up -d --build --remove-orphans`를 실행합니다. 프로젝트 이름이 예전 `compose.prod.yaml`과 같은 `we-here`라서 기존 DB 볼륨을 그대로 쓰고, `--remove-orphans`가 예전 web 컨테이너를 지웁니다.
  - **예전 `compose.prod.yaml`에서 옮길 때 주의:** 새 `compose.yaml`은 셸 환경 변수와 루트 `.env`를 읽지 않습니다. 예전처럼 `THUMB_SIGNING_SECRET=... docker compose ...`로 넘기던 값을 `apps/api/.env`로 옮기지 않으면, api가 오류 없이 저장소에 있는 개발용 서명 키와 가짜 AI·장소 이름으로 뜨고 Swagger도 열립니다.
- **web 이미지:** `Dockerfile`의 `web` 타깃이 Next standalone 서버(`node apps/web/server.js`, 포트 3000)를 만듭니다. `API_URL`과 `NEXT_PUBLIC_NAVER_MAP_CLIENT_ID`는 빌드할 때 결과물에 들어가므로 `--build-arg`로 넘기고, 값을 바꾸면 다시 빌드합니다.
  ```bash
  docker build --target web --build-arg API_URL=http://api:4000 \
    --build-arg NEXT_PUBLIC_NAVER_MAP_CLIENT_ID=... -t we-here-web:local .
  ```
- **운영 서버(OCI):** Caddy(HTTPS) → web → api → Postgres 구성입니다. 배포는 GitHub Actions가 자동으로 합니다([배포](#배포)). 서버 쪽 설정(`deploy.sh`, 수동 롤백, 오류 조회)은 OCI 운영 저장소의 `deploy/we-here/README.md`에 있습니다.

처음 빌드할 때는 의존성을 모두 내려받느라 몇 분 걸립니다. 이후에는 BuildKit 캐시를 재사용해서 `pnpm-lock.yaml`이 바뀌지 않으면 의존성 내려받기를 건너뜁니다.

> 예전 `compose.dev.yaml`(프로젝트 이름 `we-here-dev`)로 띄운 컨테이너가 남아 있으면 포트 3000·4000·5432를 잡고 있어서 `docker compose up`이 `port is already allocated`로 실패합니다. 파일이 없어졌으니 `docker compose -p we-here-dev down`으로 내립니다. 그때 쌓은 로컬 DB는 새 구성으로 옮겨지지 않으니, 필요 없으면 `docker compose -p we-here-dev down -v`로 볼륨까지 지웁니다.

## 디렉토리 구조

```
we-here/
├── apps/
│   ├── web/                      # Next.js 프론트엔드
│   │   ├── .storybook/           # Storybook 설정 (main.ts, preview.ts)
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── app/              # App Router (layout, page, globals.css, fonts.ts)
│   │   │   ├── components/ui/    # shadcn/ui 컴포넌트 + story
│   │   │   ├── features/         # 화면 기능: entry(첫 화면·방 만들기·참여), room(방 화면), ui(공용 UI·motion 프리셋)
│   │   │   └── lib/utils.ts      # cn() 유틸
│   │   ├── biome.json            # lint/format 설정
│   │   ├── components.json       # shadcn/ui CLI 설정
│   │   └── next.config.ts
│   ├── api/                      # NestJS 백엔드
│   │   ├── src/                  # main.ts, app.ts, 기능별 controller/service, core(순수 로직), contract(OpenAPI)
│   │   ├── test/                 # HTTP e2e 테스트 (*.e2e-spec.ts)
│   │   ├── eval/                 # 실제 AI 모델로 채팅 답변 평가 (*.eval.ts)
│   │   ├── migrations/           # SQL 마이그레이션
│   │   ├── nest-cli.json
│   │   ├── oxlint.json
│   │   └── vitest.config*.ts
│   └── e2e/                      # Playwright 브라우저 테스트
│       ├── tests/                # 시나리오 (초대, 사진, 지도, 채팅, 나가기)
│       ├── smoke/                # 배포 직후 운영 사이트 스모크 테스트
│       ├── fixtures/             # 테스트 사진과 생성 스크립트 (make-photos.mjs)
│       └── playwright*.config.ts
├── .github/workflows/            # ci.yml, deploy.yml, chat-eval.yml
├── contract/openapi.json         # api가 코드에서 만드는 OpenAPI 문서. web 클라이언트(api:gen)의 원본
├── compose.yaml                  # Postgres + api 컨테이너 (web은 호스트에서 실행)
├── Dockerfile                    # api, web 이미지 (타깃별)
├── package.json                  # 루트 스크립트 (turbo 호출)
├── pnpm-workspace.yaml           # workspace 범위, allowBuilds
├── pnpm-lock.yaml                # 모든 앱이 공유하는 lockfile
└── turbo.json                    # Turborepo 작업 정의
```

## Turborepo 구성

### pnpm workspace

`pnpm-workspace.yaml`은 `apps/*` 아래의 모든 폴더를 workspace 패키지로 등록합니다. 패키지 이름은 각 앱 `package.json`의 `name`인 `web`과 `api`입니다.

```yaml
packages:
  - "apps/*"
allowBuilds:
  esbuild: false
  sharp: false
  unrs-resolver: false
```

`allowBuilds`는 설치할 때 패키지의 빌드 스크립트(postinstall 등)를 실행할지 정하는 pnpm 11 설정입니다. 지금 등록된 세 패키지는 미리 빌드된 바이너리를 쓰기 때문에 모두 `false`로 둡니다.

> 각 앱 폴더 안에 `pnpm-workspace.yaml`이나 `pnpm-lock.yaml`을 두지 마세요. pnpm이 그 앱을 별도 workspace로 인식해서, 의존성이 루트 lockfile에 반영되지 않습니다.

### 작업(task) 정의

`turbo.json`에 정의된 작업은 다음과 같습니다. turbo는 각 패키지에서 같은 이름의 `package.json` 스크립트를 찾아 실행하고, 스크립트가 없는 패키지는 건너뜁니다.

| 작업 | 설정 | 실행되는 앱 |
|---|---|---|
| `build` | 의존 패키지를 먼저 빌드(`^build`), `.env*`와 `API_URL` 변경도 캐시 키에 포함, 결과물 `.next/**` 캐시 | web, api |
| `lint` | 의존 패키지의 lint를 먼저 실행(`^lint`) | web(Biome), api(oxlint) |
| `check-types` | 의존 패키지를 먼저 실행(`^check-types`) | 현재 없음 (스크립트를 정의한 앱이 없음) |
| `dev` | 캐시 안 함, 계속 실행되는 작업(`persistent`), `API_URL` 전달 | web, api (루트 `pnpm dev`는 web만) |
| `storybook` | 캐시 안 함, 계속 실행되는 작업(`persistent`) | web |

`"ui": "tui"` 설정 때문에 여러 작업을 동시에 실행하면 작업별로 로그 창이 나뉜 터미널 UI가 뜹니다. 로그를 한 줄로 이어서 보고 싶으면 `--ui=stream`을 붙입니다.

### 특정 앱만 실행하기

```bash
# turbo로 실행 (캐시, 작업 의존성 적용)
pnpm exec turbo run dev --filter=web     # Next만 실행 (Storybook 제외)
pnpm exec turbo run build --filter=api

# pnpm으로 앱의 스크립트를 바로 실행
pnpm --filter web storybook
pnpm --filter api test
```

## 스크립트

### 루트

| 명령 | 내용 |
|---|---|
| `pnpm dev` | `turbo run dev storybook --filter=web`: web 개발 서버와 Storybook을 함께 실행 (api는 컨테이너) |
| `pnpm build` | `turbo run build`: web, api 빌드 (web은 `API_URL` 필요) |
| `pnpm lint` | `turbo run lint`: web(Biome), api(oxlint) 검사 |
| `pnpm check-types` | `turbo run check-types`: 현재는 실행되는 작업이 없음 |
| `pnpm format` | Prettier로 모든 `ts`/`tsx`/`md` 파일 포맷 (web 파일도 포함) |

### web (`apps/web`)

| 명령 | 내용 |
|---|---|
| `dev` | `next dev` (포트 3000) |
| `build` / `start` | 프로덕션 빌드 / 실행 |
| `lint` | `biome check` |
| `test` | `node --test`로 `src/**/*.test.mjs` 실행 (채팅 스트림 파서, 업로드 배치·해시 같은 순수 로직) |
| `api:gen` | `contract/openapi.json`으로 API 클라이언트 `src/lib/api.gen.ts`를 만듭니다(swagger-typescript-api). api 계약을 바꾼 뒤 실행해 함께 커밋합니다 |
| `format` | `biome format --write` |
| `storybook` | `storybook dev -p 6006` |
| `build-storybook` | 정적 Storybook을 `storybook-static/`에 빌드 |

### api (`apps/api`)

[`apps/api/README.md`](apps/api/README.md#스크립트)를 보세요.

### e2e (`apps/e2e`)

| 명령 | 내용 |
|---|---|
| `test:local` | api와 web을 빌드한 뒤 Playwright 시나리오 실행. 로컬에서는 이것을 씁니다 |
| `test` | 빌드 없이 시나리오만 실행 (CI가 빌드한 뒤 부름) |
| `smoke` | `SMOKE_URL`의 사이트에 스모크 테스트 실행 (배포 직후 CI가 부름) |
| `check-types` | `tsc` 타입 검사 |

## 테스트

| 무엇을 | 명령 | 필요한 것 |
|---|---|---|
| web 순수 로직 | `pnpm --filter web test` | 없음 |
| api 단위 | `pnpm --filter api test` | 없음 |
| api HTTP e2e | `pnpm --filter api test:e2e` | Postgres |
| 브라우저 시나리오 | `pnpm --filter e2e test:local` | Postgres |
| 채팅 답변 평가 | `pnpm --filter api eval:chat` | `apps/api/.env`의 실제 LLM 설정 (실행마다 몇 센트) |

Postgres는 `docker compose up -d db`로 띄웁니다.

### 브라우저 시나리오 (`apps/e2e`)

```bash
docker compose up -d db
pnpm --filter e2e exec playwright install chromium webkit   # 처음 한 번
pnpm --filter e2e test:local
```

- 아래 시나리오를 iPhone 15(Safari)와 Pixel 7(Chrome)에서 각각 실행합니다. 대부분 두 사람(브라우저 두 개)이 함께 움직입니다.

  | 파일 | 시나리오 |
  |---|---|
  | `tests/invite.spec.ts` | 방 만들기 → 초대 링크로 참여 → 둘 다 방으로 들어감. 꽉 찬 방의 초대 링크는 그렇다고 알려 줌 |
  | `tests/photos.spec.ts` | 둘이 사진을 올림 → 상대도 올린 사진을 알려 줌 → 리플레이에 마주칠 뻔한 순간이 나옴 |
  | `tests/chat.spec.ts` | 둘 다 AI에 동의해야 채팅이 열림 → 두 사람이 같은 답과 근거를 봄 |
  | `tests/map.spec.ts` | 지도의 사진 점을 누르면 강조되고 누가·언제·어디서 찍었는지 카드가 뜸. 다시 누르거나 닫거나 탭을 바꾸면 사라짐. 숫자 묶음을 누르면 사진이 낱개로 보일 때까지 확대됨 |
  | `tests/leave.spec.ts` | 상대 자리를 비우면 상대에게 안내 화면이 나오고 초대가 다시 열림 |

- `test:local`은 api를 포트 4100(가짜 LLM, 가짜 장소 이름), web을 포트 3100으로 띄웁니다. 지도 키 없이 빌드해서 대체 지도로 돕니다. DB는 개발용 `wehere`를 쓰고, 바꾸려면 `E2E_DATABASE_URL`을 넘깁니다.
- 테스트 중 페이지 오류가 나거나 브라우저 오류 보고(`/client-errors`)가 생기면 실패합니다.
- 테스트 사진은 `apps/e2e/fixtures/`에 들어 있습니다. 다시 만들려면 `node apps/e2e/fixtures/make-photos.mjs`.
- 실패한 테스트의 스크린샷과 trace는 `apps/e2e/test-results/`에 남습니다. trace는 `pnpm --filter e2e exec playwright show-trace <trace.zip>`으로 엽니다. CI에서는 HTML 리포트를 `playwright-report` artifact로 올립니다.

### 채팅 답변 평가

채팅 프롬프트(`apps/api/src/core/chat.ts`의 `RULES`)를 바꾸면 실제 모델에 질문 15개를 던져 사실, 형식, 주제 밖 질문, 프롬프트 공격 처리를 검사합니다. 자세한 내용은 [`apps/api/README.md`](apps/api/README.md#채팅-답변-평가)에 있습니다.

## 배포

`develop`에 병합하면 GitHub Actions가 운영 서버(OCI)에 자동으로 배포합니다.

1. **CI** (`ci.yml`): lint, web 빌드·테스트, api 단위·e2e 테스트, 브라우저 시나리오가 모두 통과해야 다음으로 갑니다.
2. **배포** (`deploy.yml`의 `deploy`): arm64 러너에서 api·web 이미지를 만들어 SSH로 서버에 보냅니다. 서버의 `deploy.sh`가 새 이미지로 바꾸고, 정상(healthy)이 되지 않으면 바로 이전 이미지로 되돌립니다. 끝나면 `/api/v1/health`를 확인합니다.
3. **스모크 테스트** (`deploy.yml`의 `smoke`): 운영 사이트에서 iPhone 브라우저 두 개로 방 만들기 → 참여 → 둘 다 나가기를 합니다(`apps/e2e/smoke/prod.spec.ts`). 실패하면 이전 이미지로 자동 롤백합니다. 그사이 더 새 배포가 올라갔으면 되돌리지 않습니다.

- `Actions → Deploy → Run workflow`로 `develop`을 다시 배포할 수 있습니다.
- 필요한 저장소 설정
  - Secrets: `OCI_SSH_KEY`(서버에서 `deploy.sh`만 실행할 수 있는 키), `OCI_HOST`, `OCI_KNOWN_HOSTS`, `EVAL_LLM_API_KEY`(채팅 평가, 없으면 평가를 건너뜀)
  - Variables: `SITE_URL`, `NAVER_MAP_CLIENT_ID`, `EVAL_LLM_MODEL`(선택)

### 브라우저 오류 수집

web은 화면 오류, 처리되지 않은 오류, API 5xx·네트워크 실패를 `POST /api/v1/client-errors`로 보냅니다. api는 이를 `client_errors` 테이블에 14일 보관합니다. 주소는 경로만 보내서 초대 비밀값은 남지 않습니다. 배포 버전(`NEXT_PUBLIC_RELEASE`, 커밋 sha)이 함께 기록되어 어느 배포에서 난 오류인지 알 수 있습니다. 운영에서 조회하는 명령은 OCI 운영 저장소의 `deploy/we-here/README.md`에 있습니다.

## web

### 주요 설정

- **`next.config.ts`**: `cacheComponents`, `partialPrefetching`, `reactCompiler`를 켜두었습니다. `rewrites`가 `/api/v1/*`를 `API_URL`로 프록시합니다([web이 api를 찾는 방법](#web이-api를-찾는-방법)). CSS는 Turbopack 로더인 `@tailwindcss/turbopack`이 처리하므로 PostCSS 설정 파일이 없습니다.
- **경로 별칭**: `@/*`는 `src/*`를 가리킵니다 (`tsconfig.json`).
- **폰트**: `src/app/fonts.ts`에서 `next/font`로 Geist(`--font-sans`)와 Geist Mono(`--font-geist-mono`)를 정의합니다. `layout.tsx`와 Storybook이 이 파일을 함께 import하므로, 폰트를 바꿀 때는 여기만 수정하면 됩니다.
- **테마**: `src/app/globals.css`에 shadcn/ui 색상 토큰(라이트 `:root`, 다크 `.dark`)이 있습니다. 다크 모드는 `<html>`에 `dark` 클래스가 붙으면 적용됩니다. `@theme inline`에는 we-here 디자인 토큰(`--color-bg`, `--color-ink`, `--color-sub`, `--color-butter`, 참여자 색 `--color-a`·`--color-b`, 히트맵 `--color-heat-1~3` 등)이 있어서 `bg-bg`, `text-sub`, `bg-a`처럼 Tailwind 유틸리티로 씁니다. 라이트 `:root`의 shadcn/ui 토큰도 같은 팔레트로 맞춰 두었고, 숫자 폭을 맞출 때는 `tnum` 유틸리티를 씁니다.
- **애니메이션**: `motion` 패키지를 씁니다. 공용 프리셋(`spring`, `press` 등)은 `src/features/ui/motion.ts`에 모여 있고, `layout.tsx`의 `MotionProvider`가 OS의 동작 줄이기 설정을 모든 motion 컴포넌트에 적용합니다(`reducedMotion="user"`).
- **lint/format**: Biome을 사용합니다 (`biome.json`).

### shadcn/ui

`components.json` 설정 기준으로 Base UI 기반의 `base-nova` 스타일을 씁니다. 컴포넌트는 `src/components/ui/`에 소스 코드로 추가되며, 그 파일을 직접 수정해서 쓰는 방식입니다.

**컴포넌트 추가하기**

```bash
pnpm --filter web exec shadcn add dialog
pnpm --filter web format
```

shadcn CLI는 세미콜론 없이 코드를 생성하기 때문에 Biome 포맷과 맞지 않습니다. 추가한 뒤에는 꼭 `format`을 실행하세요. 안 하면 `pnpm lint`가 실패합니다.

**컴포넌트 커스텀 방식**

- **base 수정**: 전체 디자인을 바꾸려면 `src/components/ui/*.tsx`의 variant(`cva`)를 직접 수정합니다.
- **조합 컴포넌트**: 여러 컴포넌트를 묶은 프로젝트 전용 컴포넌트는 `src/components/<이름>/`에 만듭니다.
- **덮어쓰기 주의**: `shadcn add --overwrite`를 실행하면 `ui/` 안의 컴포넌트 파일이 원본으로 덮어써집니다. 같은 폴더의 story 파일은 그대로 남습니다.

### Storybook

| 항목 | 설정 |
|---|---|
| 프레임워크 | `@storybook/nextjs-vite` (`next/font`, `next/image`, `next/navigation` 지원) |
| CSS | `@tailwindcss/vite` 플러그인 (`.storybook/main.ts`의 `viteFinal`) |
| 애드온 | `addon-docs` (모든 컴포넌트에 문서 페이지 자동 생성), `addon-a11y` (접근성 검사), `addon-themes` (라이트/다크 전환) |
| story 위치 | `src/**/*.stories.@(ts\|tsx)` |
| 기타 | App Router 모드(`nextjs.appDirectory: true`), 앱과 같은 폰트와 `globals.css` 적용 |

**story 작성 규칙**

- story는 컴포넌트 옆에 둡니다 (예: `src/components/ui/button.stories.tsx`).
- title은 shadcn 컴포넌트면 `"UI/<이름>"`, 직접 만든 조합 컴포넌트면 `"Components/<이름>"`으로 짓습니다.
- 예시는 `src/components/ui/button.stories.tsx`를 참고하세요.

툴바의 테마 버튼으로 라이트/다크를 바꿀 수 있습니다. 폰트는 Google Fonts CDN에서 불러오므로, 오프라인이면 대체 폰트로 보입니다.

## api

실행, 테스트, 환경 변수, API 문서는 [`apps/api/README.md`](apps/api/README.md)에 정리되어 있습니다.

## 브랜치와 커밋

- PR과 `develop`/`main` push마다 GitHub Actions(`.github/workflows/ci.yml`)가 `.node-version`의 Node에서 `pnpm lint`, web 빌드·테스트, api 단위·e2e 테스트, 브라우저 시나리오, `docker compose build`(api 이미지)를 실행합니다. 채팅 프롬프트를 고친 PR에는 채팅 답변 평가(`chat-eval.yml`)도 돕니다.
- 작업 브랜치는 `develop`에서 만들고, PR도 `develop`으로 올립니다.
- 커밋 메시지는 `chore: ...`, `docs: ...` 같은 Conventional Commits 형식을 따릅니다.

## 트러블슈팅

### `pnpm install`에서 `ERR_PNPM_IGNORED_BUILDS`가 난다

새로 추가한 의존성에 빌드 스크립트가 있는데, 실행해도 되는지 아직 정하지 않았다는 뜻입니다. pnpm이 루트 `pnpm-workspace.yaml`의 `allowBuilds`에 `<패키지>: set this to true or false`라는 줄을 자동으로 추가해 둡니다. 이 값을 `true`(실행) 또는 `false`(실행 안 함)로 바꾼 뒤 다시 설치하세요.

### `EADDRINUSE: address already in use` (포트 3000, 4000 또는 6006)

이전에 띄운 서버가 아직 떠 있는 경우입니다. 포트 4000이면 api 컨테이너가 떠 있는 상태에서 `pnpm --filter api dev`를 한 것이니 `docker compose stop api`를 먼저 합니다. 그 밖에는 포트를 잡고 있는 프로세스를 찾아 종료합니다.

```bash
lsof -nP -iTCP:6006 -sTCP:LISTEN   # PID 확인
kill <PID>
```

### `pnpm lint`가 `apps/web/.omc/` 파일 때문에 실패한다

Claude Code 플러그인(oh-my-claudecode)이 만드는 상태 파일입니다. git은 루트 `.gitignore`로 이 폴더를 무시하지만, Biome은 루트 `.gitignore`를 읽지 않아서 검사 대상에 포함됩니다. 이 폴더는 지워도 됩니다.

```bash
rm -rf apps/web/.omc
```
