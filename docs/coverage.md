---
title: 데이터 범위
---

<!-- deno task docs로 데이터에서 만드는 파일입니다. 고칠 곳은 scripts/docs.ts -->

# 데이터 범위

타입마다 레코드가 몇 건이고 언제부터 언제까지 들어 있는지 정리했습니다. 숫자는 이 문서를 만들 때의 데이터에서 바로 셉니다.

## 타입별 개수

| 타입 | 레코드 | green | yellow |
| --- | ---: | ---: | ---: |
| [사람](/docs/reference/people) `people` | 4,495 | 4,469 | 26 |
| [임기](/docs/reference/terms) `terms` | 8,705 | 8,705 | 0 |
| [자리](/docs/reference/offices) `offices` | 4,685 | 4,685 | 0 |
| [정당](/docs/reference/parties) `parties` | 184 | 91 | 93 |
| [사진](/docs/reference/photos) `photos` | 3,554 | 3,554 | 0 |
| [위원회 경력](/docs/reference/committees) `committees` | 2,834 | 2,834 | 0 |
| [겸직](/docs/reference/outside_posts) `outside_posts` | 273 | 273 | 0 |
| [국외활동](/docs/reference/overseas_trips) `overseas_trips` | 204 | 204 | 0 |
| [연구단체](/docs/reference/research_groups) `research_groups` | 456 | 456 | 0 |
| [공약](/docs/reference/pledges) `pledges` | 987 | 987 | 0 |
| [국회](/docs/reference/assemblies) `assemblies` | 22 | 22 | 0 |
| [현재 소속](/docs/reference/affiliations) `affiliations` | 1 | 1 | 0 |
| [당적 변동](/docs/reference/party_changes) `party_changes` | 20 | 0 | 20 |
| [국회 대행 기구](/docs/reference/interim_legislatures) `interim_legislatures` | 3 | 1 | 2 |
| [여당 기간](/docs/reference/ruling_periods) `ruling_periods` | 40 | 0 | 1 |
| [연표](/docs/reference/events) `events` | 19 | 19 | 0 |
| [용어 풀이](/docs/reference/tips) `tips` | 16 | 16 | 0 |

green, yellow는 [출처와 검증](/docs/sources) 기준입니다. 원본 레코드 단위라 API 레코드 수와 조금 다를 수 있습니다.

## 임기

| 자리 종류 | 임기 | 첫 시작일 | 마지막 시작일 |
| --- | ---: | --- | --- |
| 국회의원 선거구 `assembly` | 6,077 | 1948-05-31 | 2026-08-31 |
| 국회의장 `speaker` | 48 | 1948-05-31 | 2026-06-05 |
| 국회부의장 `deputy-speaker` | 90 | 1948-05-31 | 2026-06-05 |
| 시·도지사 `metro-head` | 156 | 1995-07-01 | 2026-07-01 |
| 구청장·시장·군수 `local-head` | 2,222 | 1995-07-01 | 2026-07-01 |
| 대통령 `president` | 34 | 1948-07-24 | 2025-06-04 |
| 국무총리 `prime-minister` | 78 | 1948-07-31 | 2026-07-01 |

국회는 1~22대 22개가 있습니다.

## 국회의원 활동

| 자료 | 건수 | 대수 |
| --- | ---: | --- |
| 위원회 경력 `committees` | 27,494 | 1~22대 |
| 겸직 `outside_posts` | 619 | 20~22대 |
| 국외활동 `overseas_trips` | 436 | 21~22대 |
| 연구단체 `research_groups` | 456 | 16~22대 |

## 공약

| 선거일 | 자리 | 당선인 |
| --- | --- | ---: |
| 2016-04-13 | 국회의원 선거구 | 238 |
| 2020-04-15 | 국회의원 선거구 | 253 |
| 2022-03-09 | 대통령 | 1 |
| 2024-04-10 | 국회의원 선거구 | 254 |
| 2025-06-03 | 대통령 | 1 |
| 2026-06-03 | 구청장·시장·군수 | 224 |
| 2026-06-03 | 시·도지사 | 16 |

공약은 선거공보의 제목만 있습니다.

## 사진

| 라이선스 | 건수 |
| --- | ---: |
| `unconfirmed` | 212 |
| `kogl-1` | 13 |
| `permitted` | 3,262 |
| `cc-by` | 29 |
| `cc-by-sa` | 23 |
| `public-domain` | 15 |

사람 4,495명 중 3,554명(79%)이 사진 레코드를 갖고 있습니다.
