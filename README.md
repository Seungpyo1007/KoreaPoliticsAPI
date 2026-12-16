<p align="center">
  <img src="site/logo.png" width="160" alt="DEMOCRACY 앱 아이콘">
</p>

<h1 align="center">KoreaPoliticsAPI</h1>

<p align="center">
  <a href="https://github.com/Seungpyo1007/KoreaPoliticsAPI/actions/workflows/validate.yml?query=branch%3Adevelop"><img src="https://github.com/Seungpyo1007/KoreaPoliticsAPI/actions/workflows/validate.yml/badge.svg?branch=develop" alt="validate"></a>
  <a href="https://github.com/Seungpyo1007/KoreaPoliticsAPI/releases/latest"><img src="https://img.shields.io/github/v/release/Seungpyo1007/KoreaPoliticsAPI?color=2F5D50" alt="최신 릴리스"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-blue" alt="코드: MIT"></a>
  <a href="LICENSE-DATA"><img src="https://img.shields.io/badge/data-CC%20BY%204.0-blue" alt="데이터: CC BY 4.0"></a>
</p>

<p align="center">한국어 | <a href="README.en.md">English</a></p>

[DEMOCRACY](https://github.com/Seungpyo1007/DEMOCRACY) 앱을 만들면서 직접 확인한 정치 데이터를 따로
떼어 놓은 저장소입니다. 누가 언제 국회의원이었고 그때 어느 당이었는지는 국회나 선관위 API에 다 있을
것 같지만 막상 써 보니 아니었는데, 같은 사람의 생년이 자료마다 다르고 이름만 같은 다른 정당이 한 줄에
섞여 있고 임기 날짜가 서로 겹치기도 합니다. 그런 곳을 하나씩 대조해서 고친 결과를 출처 주소와 같이
JSON으로 적어 뒀습니다. 레코드 하나가 파일 하나입니다.

## What's in it

2026년 11월 기준입니다.

- 정치인 4,400여 명. 국회의원은 한자·영문 이름과 성별이, 현직 국회의원은 SNS 주소도 들어 있습니다
- 제헌 국회부터 22대까지 국회의원과 국회의장단, 그리고 임기 6,200여 건
- 1995년 제1회 지방선거부터 시·도지사와 구청장·시장·군수 임기 2,300여 건. 재보궐선거와 중간에 물러난 경우도 넣었고, 통합되거나 없어진 자치단체는 옛 코드로 자리를 따로 뒀습니다
- 1948년부터 대통령과 국무총리. 권한대행과 총리 서리도 있습니다
- 정당 163개. 이름을 바꾼 정당은 따로 두고 앞뒤를 이어 놨습니다
- 대수별 국회 22개 (개원일, 의원정수, 정당별 득표율과 의석, 정당별 시·도 의석)
- 국회의원 위원회 경력(제헌 국회부터), 겸직 결정(20~22대), 직무상 국외활동 신고(21·22대), 연구단체(16~22대)
- 선거공보 공약 제목: 20~22대 국회의원 당선인, 제9회 지방선거 단체장 당선인, 20·21대 대통령 당선인
- 헌법 개정, 탄핵소추, 국회 해산 같은 연표 19건
- 1948년 이승만 취임부터의 여당 기간
- 사진 주소와 라이선스 3,500여 건. 사진 파일은 없고, 홈페이지는 라이선스가 확인된 사진만 원본 주소에서 불러와 흑백으로 보여 줍니다
- 앱 로딩 화면에 쓰는 용어 풀이 16개

법안, 표결, 출석, 선거구별 개표는 없습니다. 이건 국회와 선관위 API에서 바로 받는 편이 정확합니다.

레코드는 이렇게 생겼습니다. 서울시장 임기입니다.

```json
{
  "office": "metro-head/11",
  "person_id": "o-sehun-1961",
  "party_id": "gungminui-him",
  "starts_on": "2026-07-01",
  "ends_on": null,
  "how": "elected",
  "election_id": "20260603",
  "source_urls": ["https://www.data.go.kr/data/15000864/openapi.do"],
  "verified": false,
  "checked_at": "2026-11-01"
}
```

## Layout

```text
data/
  people/<id>.json
  photos/<person-id>.json
  committees/<person-id>.json
  outside_posts/<person-id>.json
  overseas_trips/<person-id>.json
  research_groups/<assembly>-<n>.json
  parties/<id>.json
  ruling_periods.json
  assemblies/<number>.json
  affiliations/<number>.json
  party_changes/<number>.json
  interim_legislatures/<id>.json
  events/<date>_<slug>.json
  offices/<type>/<code>.json
  terms/<type>/<code>/<starts-on>.json
  pledges/<election-id>/<type>/<code>.json
  tips/<id>.json
  _verify/status.json
schema/      타입별 JSON Schema
scripts/     검증기
```

스크립트별 역할과 빌드·배포 흐름은 [구조](https://koreapoliticsapi.vercel.app/docs/architecture), 타입끼리의 관계는 [데이터 모델](https://koreapoliticsapi.vercel.app/docs/data-model), 지금 모양으로 정한 이유는 [설계 결정](https://koreapoliticsapi.vercel.app/docs/decisions)에 있습니다.

## Sources

값에는 전부 `source_urls`가 붙어 있고 출처에서 확인하지 못한 값은 채우지 않고 `null`로 둡니다.
국회, 선관위, 정부와 지자체, 정당 공식 사이트는 하나만 있어도 인정하지만 언론 보도나 위키백과는
서로 다른 곳 두 개가 있어야 하고 하나뿐이면 yellow로 표시해 둡니다. 블로그는 근거로 쓰지 않고
나무위키와 커뮤니티 글은 주소를 넣는 순간 CI가 막습니다. 어느 사이트가 어느 등급인지는
`scripts/tiers.json`에, 타입별로 yellow가 몇 개 남았는지는 `data/_verify/status.json`에 있습니다.

## Download

[Releases](https://github.com/Seungpyo1007/KoreaPoliticsAPI/releases)에 날짜 태그(`v2026.11.04`
같은)로 올라옵니다. 타입별로 JSON 배열 하나씩이고 파일별 sha256이 적힌 `manifest.json`이 같이 들어
있으며, 필드 이름을 바꾸거나 없앨 때는 manifest의 `schema_version`을 올립니다. 릴리스 전 상태가
필요하면 `develop` 브랜치의 `data/`를 보면 됩니다.

## Static API

`main`에 들어간 데이터를 https://koreapoliticsapi.vercel.app 에서 JSON으로 바로 받을 수 있습니다. 첫 화면은 이 API로 인물을 찾고 요청을 직접 보내 보는 소개 페이지이고, 주소 규칙, 타입별 필드 설명, 자리 코드표, 데이터 범위, 변경 기록은 [문서](https://koreapoliticsapi.vercel.app/docs/intro)에 있습니다. 릴리스 덤프와 같은 레코드이고, 철회(`withdrawn`)된 레코드와 `data/_verify` 같은 내부 파일은 나가지 않습니다.

| 경로 | 내용 |
|---|---|
| `/v1/index.json` | `schema_version`, 라이선스, 타입별 개수와 목록 주소 |
| `/v1/<type>/index.json` | 타입 전체 목록 `{ "count": N, "results": [...] }` |
| `/v1/<type>/<id>/index.json` | 레코드 하나 |
| `/openapi.json` | API 전체를 적은 OpenAPI 3.1 명세. Swagger, Postman, 코드 생성기에 바로 넣을 수 있음 |

`<type>`은 `people`, `photos`, `committees`, `outside_posts`, `overseas_trips`, `research_groups`, `parties`, `ruling_periods`, `offices`, `terms`, `pledges`, `tips`, `assemblies`, `affiliations`, `party_changes`, `interim_legislatures`, `events`입니다. `ruling_periods`는 목록만 있습니다.

`<id>`는 `data/<type>/` 아래 파일 경로에서 `.json`을 뗀 것이라 자리·임기·공약은 id에 `/`가 들어갑니다.

- 사람 `/v1/people/gwak-sangeon-1971`
- 사진 `/v1/photos/gwak-sangeon-1971` (사람 id와 같음)
- 자리 `/v1/offices/assembly/nec-0bd970c0`. 임기의 `office` 값을 그대로 붙이면 됩니다
- 임기 `/v1/terms/assembly/nec-0bd970c0/2024-05-30`
- 공약 `/v1/pledges/20240410/assembly/nec-0bd970c0`

끝의 `index.json`은 생략해도 됩니다. 모든 응답에 `Access-Control-Allow-Origin: *`가 붙어 있어서 브라우저에서 바로 불러도 됩니다. 정해진 시점의 데이터를 고정해서 써야 하면 릴리스 덤프를 받는 편이 맞습니다.

`/site-data/`에 있는 파일은 소개 페이지가 쓰는 이름 목록과 인물별 묶음입니다. API의 일부가 아니라서 형식이 예고 없이 바뀔 수 있습니다.

로컬에서는 `deno task api`로 `dist/api/`에 만들어 볼 수 있습니다. 소개 페이지는 `web/`의 Astro 프로젝트이고, `npm ci --prefix web` 다음 `deno task web`으로 빌드해서 `dist/api/`에 넣습니다.

## License

코드(`schema/`, `scripts/`, `site/`, `web/`)는 [MIT](LICENSE), 데이터(`data/`)는 [CC BY 4.0](LICENSE-DATA)입니다.
가져다 쓸 때 "Data from KoreaPoliticsAPI"와 레코드에 적힌 원 출처를 같이 밝혀 주세요. 사진은 주소만
적어 둔 것이라 사진의 저작권과 초상권은 원 권리자에게 그대로 있습니다. 선거공보 공약은 본문을 실어도
되는지 아직 확인하지 못해서 제목만 넣었습니다.

## Corrections

이슈로 알려 주세요. 권리 침해나 개인정보 문제라면 이슈 대신 rush94434@gmail.com 으로 보내 주시고요.
확인한 뒤 다음 릴리스에서 뺍니다.
