---
title: 주소 규칙
---

# 주소 규칙

기본 주소는 `https://koreapoliticsapi.vercel.app`입니다. `main` 브랜치에 들어간 데이터가 그대로
나갑니다.

## 주소 세 가지

| 주소 | 내용 |
|---|---|
| `/v1/index.json` | `schema_version`, 라이선스, 타입별 개수와 목록 주소 |
| `/v1/<type>` | 타입 전체 목록 `{ "count": N, "results": [...] }` |
| `/v1/<type>/<id>` | 레코드 하나 |

끝에 `/index.json`을 붙여도 같은 응답이 나옵니다.

## 타입

`people`, `terms`, `offices`, `parties`, `photos`, `committees`, `outside_posts`,
`overseas_trips`, `research_groups`, `pledges`, `assemblies`, `affiliations`, `party_changes`, `interim_legislatures`, `ruling_periods`,
`events`, `tips`가 있습니다. 타입마다 필드는 [타입별 레퍼런스](/docs/reference)에 있습니다.

`ruling_periods`는 레코드가 하나뿐이라 목록 주소만 있습니다.

## id

`<id>`는 저장소 `data/<type>/` 아래 파일 경로에서 `.json`을 뗀 것입니다. 그래서 자리, 임기, 공약은
id 안에 `/`가 들어갑니다.

| 타입 | 예 |
|---|---|
| 사람 | `/v1/people/gwak-sangeon-1971` |
| 사진 | `/v1/photos/gwak-sangeon-1971` (사람 id와 같음) |
| 자리 | `/v1/offices/assembly/nec-0bd970c0` |
| 임기 | `/v1/terms/assembly/nec-0bd970c0/2024-05-30` |
| 공약 | `/v1/pledges/20240410/assembly/nec-0bd970c0` |

임기의 `office` 값을 `/v1/offices/` 뒤에 붙이면 그 자리 레코드가 됩니다. 사람 id 규칙은
[자주 묻는 질문](/docs/faq)에 있습니다.

## 응답

- 모든 응답은 `application/json; charset=utf-8`입니다.
- `Access-Control-Allow-Origin: *`가 붙어 있어서 브라우저에서 바로 불러도 됩니다.
- CDN에 한 시간, 브라우저에 5분 캐시됩니다.
- 없는 id는 404입니다.
- 철회(`withdrawn`)된 레코드는 목록에도 상세에도 나가지 않습니다.

:::note
`/site-data/` 아래 파일은 소개 페이지가 쓰는 묶음입니다. API의 일부가 아니라서 형식이 예고 없이
바뀔 수 있습니다.
:::

## 버전

필드 이름을 바꾸거나 없앨 때는 `/v1/index.json`의 `schema_version`을 올립니다. 필드나 값이 새로
생기는 것만으로는 올리지 않습니다. 특정 시점의 데이터로 고정해서 써야 하면
[릴리스 파일](/docs/download)을 받는 편이 맞습니다.
