# KoreaPoliticsAPI

[DEMOCRACY](https://github.com/Seungpyo1007/DEMOCRACY) 앱을 만들면서 직접 확인한 정치 데이터를 따로
떼어 놓은 저장소입니다. 누가 언제 국회의원이었고 그때 어느 당이었는지는 국회나 선관위 API에 다 있을
것 같지만 막상 써 보니 아니었는데, 같은 사람의 생년이 자료마다 다르고 이름만 같은 다른 정당이 한 줄에
섞여 있고 임기 날짜가 서로 겹치기도 합니다. 그런 곳을 하나씩 대조해서 고친 결과를 출처 주소와 같이
JSON으로 적어 뒀습니다. 레코드 하나가 파일 하나입니다.

## 지금 있는 것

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
- 사진 주소와 라이선스 3,400여 건. 사진 파일은 없습니다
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

## 폴더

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
  events/<date>_<slug>.json
  offices/<type>/<code>.json
  terms/<type>/<code>/<starts-on>.json
  pledges/<election-id>/<type>/<code>.json
  tips/<id>.json
  _verify/status.json
schema/      타입별 JSON Schema
scripts/     검증기
```

## 출처를 보는 기준

값에는 전부 `source_urls`가 붙어 있고 출처에서 확인하지 못한 값은 채우지 않고 `null`로 둡니다.
국회, 선관위, 정부와 지자체, 정당 공식 사이트는 하나만 있어도 인정하지만 언론 보도나 위키백과는
서로 다른 곳 두 개가 있어야 하고 하나뿐이면 yellow로 표시해 둡니다. 블로그는 근거로 쓰지 않고
나무위키와 커뮤니티 글은 주소를 넣는 순간 CI가 막습니다. 어느 사이트가 어느 등급인지는
`scripts/tiers.json`에, 타입별로 yellow가 몇 개 남았는지는 `data/_verify/status.json`에 있습니다.

## 받는 법

[Releases](https://github.com/Seungpyo1007/KoreaPoliticsAPI/releases)에 날짜 태그(`v2026.11.04`
같은)로 올라옵니다. 타입별로 JSON 배열 하나씩이고 파일별 sha256이 적힌 `manifest.json`이 같이 들어
있으며, 필드 이름을 바꾸거나 없앨 때는 manifest의 `schema_version`을 올립니다. 릴리스 전 상태가
필요하면 `develop` 브랜치의 `data/`를 보면 됩니다.

## 라이선스

코드(`schema/`, `scripts/`)는 [MIT](LICENSE), 데이터(`data/`)는 [CC BY 4.0](LICENSE-DATA)입니다.
가져다 쓸 때 "Data from KoreaPoliticsAPI"와 레코드에 적힌 원 출처를 같이 밝혀 주세요. 사진은 주소만
적어 둔 것이라 사진의 저작권과 초상권은 원 권리자에게 그대로 있습니다. 선거공보 공약은 본문을 실어도
되는지 아직 확인하지 못해서 제목만 넣었습니다.

## 틀린 곳을 찾았다면

이슈로 알려 주세요. 권리 침해나 개인정보 문제라면 이슈 대신 rush94434@gmail.com 으로 보내 주시고요.
확인한 뒤 다음 릴리스에서 뺍니다.
