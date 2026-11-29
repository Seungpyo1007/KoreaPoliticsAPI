---
title: 내려받기
---

# 내려받기

[GitHub 릴리스](https://github.com/Seungpyo1007/KoreaPoliticsAPI/releases)에 날짜 태그로
올라옵니다. `v2026.11.30`처럼 붙고, 같은 날 또 내면 `v2026.11.30.2`가 됩니다.

## 들어 있는 파일

- 타입별 JSON 배열 하나씩 (`people.json`, `terms.json` 등)
- `manifest.json`: 파일별 sha256, `schema_version`, 라이선스

API와 같은 레코드이고, 철회된 레코드는 빠져 있습니다.

```bash
curl -LO https://github.com/Seungpyo1007/KoreaPoliticsAPI/releases/latest/download/people.json
```

## API와 뭐가 다른가

| | API | 릴리스 파일 |
|---|---|---|
| 받는 단위 | 레코드 하나 또는 타입 목록 | 타입 전체 |
| 바뀌는 때 | `main`에 들어갈 때마다 | 릴리스 낼 때 |
| 고정 | 안 됨 | 태그로 고정 |

분석이나 앱 빌드처럼 특정 시점의 데이터로 고정해야 하면 릴리스 파일을 받으세요.

## 릴리스 전 데이터

`develop` 브랜치의 `data/`에 다음 릴리스에 들어갈 데이터가 있습니다. 레코드 하나가 파일
하나입니다.
