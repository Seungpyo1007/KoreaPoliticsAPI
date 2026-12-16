---
title: 만들고 내보내기
---

# 만들고 내보내기

레코드 하나가 PR로 들어와서 API와 릴리스 파일에 실리기까지의 순서입니다. 무엇을 어떻게 써야 하는지는
저장소의 [CONTRIBUTING.md](https://github.com/Seungpyo1007/KoreaPoliticsAPI/blob/develop/CONTRIBUTING.md)에
있습니다.

## 브랜치

```mermaid
flowchart TB
  work["data/* · feat/* · fix/* · chore/*"] -- "PR" --> develop
  develop -- "release/날짜 PR" --> main
  main -- "태그 vYYYY.MM.DD" --> release["GitHub 릴리스"]
  main -- "자동 배포" --> vercel["Vercel"]
  main -- "PR로 되돌려 합침" --> develop
```

- `develop`이 기본 브랜치이고, 작업 브랜치는 여기서 따서 여기로 PR을 보냅니다
- `main`은 릴리스만 담습니다. `develop`을 `release/YYYY-MM-DD` 브랜치로 따서 `main`에 PR로 넣고,
  넣은 뒤에는 `main`을 다시 `develop`으로 합치는 PR을 엽니다
- 두 브랜치 모두 직접 push가 막혀 있습니다. PR은 `validate` 체크를 통과하고 base가 최신이어야 병합됩니다

## 검사: validate

`.github/workflows/validate.yml`이 PR과 `main`·`develop` push마다 돕니다.

1. `deno fmt --check`, `deno lint`
2. `deno task test`: 스크립트 테스트, 스키마 테스트, 문서 테스트. 문서 테스트는 README 두 개의 숫자,
   데이터에서 만드는 문서가 최신인지, 이 설계 문서가 스크립트와 타입을 빠짐없이 다루는지도 봅니다
3. 레코드 검증. PR은 바뀐 레코드만 하나씩 보고(`--changed`), 레코드끼리의 참조와 기간은 언제나
   전체를 봅니다. push는 전부 봅니다

## 릴리스: release

`main`에 `v`로 시작하는 태그를 push하면 `.github/workflows/release.yml`이 돕니다.

1. 태그가 `main` 위의 커밋인지 확인합니다. 다른 브랜치에 단 태그는 실패합니다
2. `deno task validate`로 전체를 다시 검증합니다
3. `deno task dump <태그>`가 타입별 JSON 15개와 `manifest.json`을 만듭니다
4. `gh release create`로 16개 파일을 릴리스에 올립니다

태그 이름은 날짜이고, 같은 날 다시 내면 `.2`, `.3`을 붙입니다. 데이터가 바뀌지 않은 `main` 반영
(문서만 고친 경우 등)에는 태그를 달지 않습니다.

## 배포: Vercel

Vercel은 `main`만 배포합니다(`vercel.json`의 `git.deploymentEnabled`). 빌드 명령은 `deno task api`와 `deno task web`이고
`dist/api/`를 그대로 올립니다. 설치 단계에서 Deno와 함께 `npm ci --prefix web`으로 Astro를 받습니다. 그래서 `develop`에 들어간 변경은 `main`에 들어갈 때까지 사이트에 보이지
않습니다.

## 주간 링크 검사: links

`.github/workflows/links.yml`이 매주 월요일 `deno task links`로 출처 주소를 모두 열어 봅니다. 응답이 없는
주소가 있으면 "죽은 출처 링크" 이슈 하나에 목록을 적고, 다음 검사에서 모두 살아나면 그 이슈를 닫습니다.

## 릴리스 전에 할 일

1. 국회의원 의석이 바뀌었으면(보궐선거, 사퇴, 합당, 탈당) `deno task affiliations`로 현재 소속을 다시 받고,
   `deno task party_changes 22`로 지금 국회의 당적 변동도 다시 받습니다
2. 레코드를 바꿨으면 `deno task status`로 `data/_verify/status.json`을 다시 씁니다
3. `deno task docs`로 [자리 코드표](/docs/codes)와 [데이터 범위](/docs/coverage)를 다시 씁니다
4. 건수가 바뀌었으면 `README.md`, `README.en.md`, `docs/intro.md`의 숫자를 같이 고칩니다
5. [변경 기록](/docs/changelog)에 이번 태그를 적습니다
6. `deno task ci`가 통과하는지 봅니다
