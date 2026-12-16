---
title: 구조
---

# 구조

이 저장소에는 서버 코드가 없습니다. 레코드는 `data/` 아래 JSON 파일이고, 스크립트가 그 파일을
검증한 뒤 정적 파일로 바꿉니다. API, 홈페이지, 이 문서 사이트, 릴리스 파일이 모두 같은 `data/`에서
나옵니다.

## 전체 흐름

```mermaid
flowchart TB
  data["data/<br>레코드 JSON"]
  schema["schema/<br>JSON Schema"]
  tiers["scripts/tiers.json<br>출처 등급"]
  docsmd["docs/<br>문서 md"]
  site["site/<br>로고 · 문서 CSS·JS"]
  web["web/<br>홈페이지(Astro)"]

  validate["validate.ts<br>checks.ts"]
  status["data/_verify/<br>status.json"]
  api["api.ts<br>docs.ts · openapi.ts"]
  dump["dump.ts"]
  docsgen["docs_md.ts"]

  dist["dist/api/"]
  vercel["Vercel<br>koreapoliticsapi.vercel.app"]
  rel["dist/*.json<br>manifest.json"]
  gh["GitHub 릴리스"]

  data --> validate
  schema --> validate
  tiers --> validate
  validate --> status
  data --> docsgen
  status --> docsgen
  docsgen --> docsmd
  data --> api
  schema --> api
  docsmd --> api
  site --> api
  status --> api
  api --> dist --> vercel
  dist --> web --> dist
  data --> dump --> rel --> gh
  assemblyapi["열린국회정보<br>현역 의원 명단"] --> affil["affiliations.ts"] --> data
  wiki["위키백과<br>국회 의석 변동 표"] --> pchg["party_changes.ts"] --> data
```

- 검증을 통과한 레코드만 `develop`과 `main`에 들어갑니다. 그래서 API와 릴리스를 만드는 스크립트는
  레코드를 다시 검사하지 않습니다
- API(`/v1/`)와 릴리스 파일은 같은 레코드를 같은 이름으로 내보냅니다. 어떤 레코드를 어떤 이름으로
  내보낼지는 `scripts/bundle.ts` 한 곳에서 정합니다
- `main`에 들어가면 Vercel이 `deno task api`와 `deno task web`으로 `dist/api/`를 만들어 올리고, `v`로 시작하는 태그를
  달면 GitHub Actions가 `deno task dump`로 릴리스 파일을 올립니다. 자세한 순서는
  [만들고 내보내기](/docs/pipeline)에 있습니다

## 폴더

| 폴더 | 들어 있는 것 |
| --- | --- |
| `data/` | 레코드. 타입마다 폴더 하나, 레코드마다 파일 하나입니다. `data/_verify/status.json`은 검증기가 쓰는 타입별 green·yellow 개수입니다 |
| `schema/` | 타입마다 JSON Schema(2020-12) 하나. 공통 정의는 `common.json`에 있습니다 |
| `scripts/` | 검증, 빌드, 테스트 스크립트(Deno, TypeScript)와 출처 등급표 `tiers.json` |
| `docs/` | 이 문서 사이트의 페이지. `reference.json`은 필드 설명, `sidebar.json`은 왼쪽 메뉴 순서입니다 |
| `site/` | 로고(`logo.png`)와 문서 사이트의 CSS·JS(`site/docs/assets/`). `dist/api/`에 그대로 복사합니다 |
| `web/` | 홈페이지. Astro 프로젝트이고 `deno task web`이 빌드해서 `dist/api/`에 넣습니다 |
| `.github/` | GitHub Actions 워크플로 3개, 이슈·PR 양식 |
| `dist/` | 빌드 결과. 커밋하지 않습니다 |

## 스크립트

| 파일 | 하는 일 | 실행 |
| --- | --- | --- |
| `checks.ts` | 파일 시스템 없이 할 수 있는 검사. 경로와 id가 맞는지, 날짜, 출처 등급, 레코드끼리의 참조와 기간 | `validate.ts`가 씀 |
| `validate.ts` | `data/` 전체를 스키마와 `checks.ts`로 검사하고 `status.json`과 맞는지 봅니다 | `deno task validate`, `deno task status` |
| `bundle.ts` | `data/`를 읽어 타입별로 묶고, 철회된 레코드를 빼고, 내보낼 이름을 정합니다. `SCHEMA_VERSION`도 여기 있습니다 | `api.ts`, `dump.ts`가 씀 |
| `api.ts` | `dist/api/`에 정적 API, 홈페이지용 `site-data/`, 문서 사이트, `openapi.json`을 씁니다 | `deno task api` |
| `docs.ts` | `docs/*.md`와 `schema/`, `reference.json`으로 문서 사이트 HTML과 검색 색인을 만듭니다 | `api.ts`가 씀 |
| `docs_md.ts` | 데이터에서 숫자를 세는 페이지(`docs/codes.md`, `docs/coverage.md`)를 다시 씁니다 | `deno task docs` |
| `openapi.ts` | `schema/`를 OpenAPI 3.1 문서로 옮깁니다 | `api.ts`가 씀 |
| `dump.ts` | 타입마다 JSON 배열 하나와 `manifest.json`(sha256)을 `dist/`에 씁니다 | `deno task dump <태그>` |
| `affiliations.ts` | 국회 열린국회정보에서 현역 의원의 오늘 소속을 받아 `data/affiliations/<대수>.json`을 다시 씁니다. `.env`의 `ASSEMBLY_API_KEY`가 필요합니다 | `deno task affiliations` |
| `party_changes.ts` | 한국어 위키백과 각 국회 문서의 의석 변동 표에서 당적 변동을 읽어 `data/party_changes/<대수>.json`을 다시 씁니다. 임기 파일과 맞지 않는 행은 넣지 않고 찍기만 합니다 | `deno task party_changes` |
| `seats.ts` | 임기 파일과 당적 변동으로 국회의 날짜별 의석을 계산합니다 | `validate.ts`, `api.ts`, `party_changes.ts`가 씀 |
| `links.ts` | 레코드의 출처 주소를 모두 열어 보고 응답이 없는 주소를 적습니다 | `deno task links` |
| `romanize.ts` | 국어 로마자 표기법으로 사람 id를 만듭니다 | 레코드를 만들 때 |
| `tiers.json` | 사이트 주소별 출처 등급(T1, T2, 안 씀, 막음) | `validate.ts`, `links.ts`가 읽음 |

`*_test.ts`는 `deno task test`가 돌리는 테스트입니다. `deno task ci`는 포맷, 린트, 테스트, 검증을
차례로 돌리고, GitHub Actions의 validate 체크도 같은 일을 합니다.

## 빌드 결과

`deno task api`가 만드는 `dist/api/`는 이렇게 생겼습니다.

```text
dist/api/
├── index.json                      API 버전 목록
├── openapi.json
├── v1/
│   ├── index.json                  타입별 개수와 목록 주소
│   ├── terms/index.json            타입 전체 목록 {count, results}
│   └── terms/president/16/2004-03-12/index.json   레코드 하나
├── site-data/                      홈페이지만 쓰는 파일
│   ├── people.json                 이름 검색 색인
│   ├── person/<id>.json            사람 한 명의 임기·사진 묶음
│   ├── summary.json
│   ├── seats.json                  지금 의석 (현재 소속 기준)
│   ├── history.json                역대 국회 의석과 자리별 의원
│   ├── reference.json              필드 설명 (docs/reference.json 복사)
│   └── status.json
├── docs/<페이지>/index.html         문서 사이트
├── index.html, _astro/            홈페이지 (web/ 빌드 결과)
├── logo.png                        site/ 복사
```

레코드 하나의 주소는 `data/<타입>/` 아래 파일 경로에서 `.json`을 뗀 것입니다. 파일은
`.../index.json`으로 저장하고, `vercel.json`의 rewrite가 `/v1/terms/president/16/2004-03-12`를
그 파일로 잇습니다. `/docs/...`도 같은 방식으로 `index.html`을 찾습니다. 모든 응답에
`Access-Control-Allow-Origin: *`와 캐시 헤더가 붙습니다.

## 기술 스택

| 영역 | 쓰는 것 |
| --- | --- |
| 데이터 | JSON 파일, JSON Schema 2020-12 |
| 스크립트·테스트 | Deno 2.9, TypeScript, Ajv(스키마 검증), marked(문서 md) |
| 홈페이지 | Astro 7(빌드 때 HTML로 그림), CSS, 브라우저용 JS 모듈 |
| 문서 사이트 | 빌드한 HTML, CSS, 바닐라 JS. 그림만 Mermaid(CDN) |
| 배포 | Vercel(정적 파일), GitHub 릴리스 |
| CI | GitHub Actions |

## 로컬에서 돌려 보기

Deno 2.9 이상이 있으면 검증과 API는 돌릴 수 있습니다. 홈페이지까지 만들려면 Node 22 이상과 npm도 있어야 합니다.

```bash
git clone https://github.com/Seungpyo1007/KoreaPoliticsAPI.git
cd KoreaPoliticsAPI
deno task ci                     # 포맷, 린트, 테스트, 전체 검증
deno task api                    # dist/api/ 만들기
npm ci --prefix web              # 처음 한 번, 홈페이지 빌드 도구 설치
deno task web                    # 홈페이지를 빌드해서 dist/api/에 넣기
cd dist/api && python3 -m http.server 8765
```

`http://localhost:8765/`이 홈페이지, `/docs/intro`가 이 문서, `/v1/index.json`이 API입니다. 로컬 서버에는
`vercel.json`의 rewrite가 없어서 레코드는 `/v1/terms/president/16/2004-03-12/index.json`처럼 파일
경로로 열어야 합니다. 홈페이지는 처음부터 파일 경로로 요청하므로 로컬에서도 그대로 돕니다.

## 홈페이지와 문서 사이트

둘 다 빌드 결과물이고 서버에서 따로 도는 것은 없습니다.

- 홈페이지는 `web/`의 Astro 프로젝트입니다. `deno task web`은 `deno task api`가 만든 `dist/api/`를 읽어서
  출처 상태 표, 타입 목록, 합계 같은 고정된 부분을 HTML로 미리 그립니다. 그래서 `api` 다음에
  돌려야 합니다
- 의석 반원, 인물 검색, 레코드 열람처럼 움직이는 부분은 브라우저에서 `/v1/`과 `/site-data/`를
  `fetch`해서 그립니다. 화면에 나오는 숫자와 레코드는 모두 실제 API 파일입니다
- `web/`에서 `npm run dev`를 돌리면 `dist/api/`를 그대로 띄운 개발 서버가 뜹니다
- 문서 사이트는 빌드 때 HTML로 다 만들어 둡니다. 검색은 `docs/search.json` 하나를 내려받아 브라우저에서
  찾습니다. 그림이 있는 페이지만 Mermaid 스크립트를 불러옵니다
