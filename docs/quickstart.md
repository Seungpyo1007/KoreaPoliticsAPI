---
title: 빠른 시작
---

# 빠른 시작

API는 미리 만들어 둔 JSON 파일이라 주소만 알면 바로 받을 수 있습니다. 키, 가입, 요청 제한이
없습니다.

## 사람 한 명 받기

고건 전 국무총리의 레코드입니다.

```bash
curl https://koreapoliticsapi.vercel.app/v1/people/go-geon-1938
```

```json
{
  "id": "go-geon-1938",
  "name": "고건",
  "birth_year": 1938,
  "name_hanja": "高建",
  ...
}
```

사람 id는 이름 로마자와 출생연도로 정해집니다. id를 모르면 목록에서 찾습니다.

## 목록에서 찾기

```bash
curl https://koreapoliticsapi.vercel.app/v1/people
```

목록은 `{ "count": N, "results": [...] }` 모양이고 `results`에 레코드 전체가 들어 있습니다. 사람
목록은 경력과 학력까지 다 들어 있어서 10MB 가까이 됩니다. 자주 쓰면 한 번 받아 두고 재사용하세요.

## 그 사람의 임기 찾기

임기는 자리마다 따로 있어서 사람 id로 바로 받는 주소는 없습니다. 임기 목록을 받아서
`person_id`로 거르면 됩니다.

```js
const res = await fetch("https://koreapoliticsapi.vercel.app/v1/terms");
const { results } = await res.json();
const terms = results.filter((t) => t.person_id === "go-geon-1938");
```

```python
import json, urllib.request

url = "https://koreapoliticsapi.vercel.app/v1/terms"
terms = json.load(urllib.request.urlopen(url))["results"]
mine = [t for t in terms if t["person_id"] == "go-geon-1938"]
```

임기의 `office` 값은 `president/3`처럼 자리 종류와 코드로 되어 있어서 `/v1/offices/` 뒤에 그대로
붙이면 그 자리 레코드가 나옵니다.

:::tip
목록 전체가 필요하면 API보다 [릴리스 파일](/docs/download)이 편합니다. 타입별 파일 하나로 받을 수
있습니다.
:::

## 다음으로 볼 것

- [주소 규칙](/docs/api): 주소 모양과 응답 형식
- [타입별 레퍼런스](/docs/reference): 타입마다 필드 설명과 예시
