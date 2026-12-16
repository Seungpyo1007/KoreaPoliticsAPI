---
title: 데이터 모델
---

# 데이터 모델

타입은 15개이고, 가운데에 사람(`people`), 자리(`offices`), 임기(`terms`), 정당(`parties`)이 있습니다.
필드 하나하나는 [타입별 레퍼런스](/docs/reference)에 있고, 이 페이지는 타입끼리 어떻게 이어지는지를
봅니다.

## 관계도

화살표는 레코드가 다른 레코드를 가리키는 방향입니다. 점선은 국회 대수 숫자로 이어지는 것입니다.

```mermaid
flowchart LR
  terms -- "person_id" --> people
  terms -- "office" --> offices
  terms -- "party_id" --> parties
  pledges -- "candidate.person_id" --> people
  pledges -- "office" --> offices
  photos -- "person_id" --> people
  committees -- "person_id" --> people
  outside_posts -- "person_id" --> people
  overseas_trips -- "person_id" --> people
  research_groups -- "members[].person_id" --> people
  ruling_periods -- "party_id, partner_ids" --> parties
  affiliations -- "members[].person_id" --> people
  affiliations -- "members[].party_id" --> parties
  affiliations -- "id" --> assemblies
  party_changes -- "changes[].person_id" --> people
  party_changes -- "changes[].from_party_id, to_party_id" --> parties
  party_changes -- "id" --> assemblies
  interim_legislatures -- "after_assembly" --> assemblies
  offices -- "successor" --> offices
  parties -- "predecessor" --> parties
  research_groups -. "assembly" .-> assemblies
  events -. "assembly" .-> assemblies
```

`tips`는 다른 타입과 이어지지 않는 용어 풀이와 한 줄 문구입니다.

| 화살표 | 뜻 |
| --- | --- |
| `term.person_id` → 사람 | 그 자리에 있던 사람 |
| `term.office` → 자리 | `<자리 종류>/<id>` 모양. 예: `president/16`, `assembly/nec-0bd970c0` |
| `term.party_id` → 정당 | 당선된 선거일의 소속 정당. 모르면 `null`이고 국회 표기는 `party_name`에 둡니다 |
| `office.successor` → 자리 | 통합되거나 없어진 자치단체가 이어진 자리 |
| `party.predecessor` → 정당 | 이름을 바꾸기 전 정당. 이름이 바뀌면 파일을 새로 만들고 이 필드로 잇습니다 |
| `ruling_periods[].party_id` → 정당 | 대통령의 소속 정당. 무소속 기간은 `null` |
| `ruling_periods[].partner_ids` → 정당 | 연립 여당. 김대중 정부의 자유민주연합처럼 함께 정부를 꾸린 정당이 있던 기간에만 있음 |
| `affiliation.members[]` → 사람·정당 | 지금 국회 의원의 오늘 소속. 파일 이름이 국회 대수이고, 무소속은 `party_id`가 `null` |
| `party_change.changes[]` → 사람·정당 | 국회 임기 중 당적 변동. 한 사람의 입당·탈당이면 `person_id`가 있고, 합당이나 당명 변경처럼 정당 전체가 옮기면 `null` |
| `interim_legislature.after_assembly` → 국회 | 이 기구 바로 앞에 해산된 국회. 기구의 기간은 그 국회가 끝난 날부터 다음 국회가 열린 날 사이에 있어야 합니다 |
| 사진·위원회 경력·겸직·국외활동 → 사람 | 한 사람에 파일 하나. 파일 이름이 사람 id입니다 |
| `research_group.members[].person_id` → 사람 | 연구단체 회원. 국회 자료에서 사람을 하나로 못 정하면 `null` |
| `pledge.candidate.person_id`, `pledge.office` | 선거 하나, 자리 하나의 당선인 공약 제목 |

`events.assembly`, `research_groups.assembly`, 위원회 경력의 `assembly`는 국회 대수 숫자입니다.
참조 검사는 하지 않지만 `assemblies`의 `number`와 같은 값입니다.

## 자리와 임기

자리는 안 바뀌는 틀이고, 임기는 어떤 사람이 그 자리에 있던 기간 하나입니다. 같은 자리를 여러 번
맡으면 임기가 여러 개 생기고, 한 사람이 국회의원을 하다가 시장이 되면 자리가 다른 임기가 이어집니다.

```text
data/offices/president/16.json                      자리: 제16대 대통령
data/terms/president/16/2003-02-25.json             임기: 노무현 (how: elected)
data/terms/president/16/2004-03-12.json             임기: 고건 (권한대행, how: acting)
```

권한대행 임기는 원래 임기와 겹쳐도 됩니다. 노무현의 임기는 그대로 2008-02-25까지 이어지고, 고건의
임기는 직무가 정지된 2004-03-12부터 2004-05-14까지입니다.

국회의원 선거구는 선거마다 다시 그어지므로 대수마다 자리를 따로 둡니다. 비례대표와 전국구는 대수마다
자리 하나에 의원 여럿이 임기로 들어가고, 임기 파일 이름 뒤에 사람 id가 붙습니다. id 모양은
[자리 코드표](/docs/codes)에 있습니다.

## 당선 때 정당과 지금 소속

임기의 `party_id`는 당선된 날의 정당이라 그 뒤에 바뀌지 않습니다. 위성정당이 합당하거나 의원이
탈당해도 임기 파일은 그대로입니다. 지금 국회의 오늘 소속은 `affiliations/<대수>.json` 하나에 따로
둡니다. `deno task affiliations`가 국회 열린국회정보의 현역 의원 명단을 받아 국회 의원 코드
(`external_ids.assembly_mona_cd`)로 사람을 찾고, 정당 이름을 그날 있던 정당 레코드로 바꿔서 이 파일을
다시 씁니다. 홈페이지 첫 화면의 의석 반원도 이 파일로 그립니다.

지난 국회의 날짜별 의석은 `party_changes/<대수>.json`에 둡니다. 누가 앉아 있는지는 임기 파일이
정하고(당선, 보궐선거, 비례 승계, 사퇴), 어느 정당인지는 당선 때 정당에서 시작해 이 파일의 변동을
날짜순으로 적용해서 구합니다. 1990년 3당 합당처럼 정당 전체가 옮기는 변동은 그날 그 정당에 있던
의원 전부를 옮기고, 그 뒤에 그 정당 명부로 승계한 의원도 합쳐진 정당으로 들어갑니다.
`deno task party_changes`가 한국어 위키백과 각 국회 문서의 의석 변동 표를 읽어 이 파일을 다시 씁니다.
사람이나 정당 레코드를 못 찾았거나, 출발 정당이 그날 그 의원의 정당과 다른 행은 넣지 않고 화면에
찍기만 합니다. `site-data/history.json`의 `steps`가 이 계산 결과입니다. 같은 파일의 `members`는 그
국회에 앉았던 의원마다 임기와 날짜별 정당을 담아서, 반원의 점 하나가 누구인지 알려 줍니다.

국회가 해산되어 없던 세 기간은 `interim_legislatures/<id>.json`에 둡니다. 국가재건최고회의,
비상국무회의, 국가보위입법회의처럼 그동안 국회 권한을 대신 행사한 기구입니다. 선거로 뽑지 않아서
정당별 의석은 없고 구성원 수만 있습니다. 출처마다 시작일이나 인원이 다르면 `note`에 적습니다.

## 레코드 공통 규칙

- **id = 경로**: 레코드 id는 `data/<타입>/` 아래 파일 경로에서 `.json`을 뗀 것이고, API 주소도
  그대로입니다. 레코드 안의 값(`id`, `type`, `starts_on` 등)은 경로와 같아야 검증을 통과합니다
- **출처**: 레코드마다 `source_urls`가 있고, 경력·학력 같은 항목은 항목마다 따로 붙습니다.
  출처에 없는 값은 `null`입니다. 등급과 green·yellow는 [출처와 검증](/docs/sources)에 있습니다
- **`checked_at`, `verified`**: 출처를 마지막으로 확인한 날과 사람이 직접 열어 본 레코드인지 표시
- **`withdrawn`**: 틀린 레코드는 지우지 않고 `withdrawn: true`와 이유를 적습니다. API와 릴리스에는
  나가지 않지만 id는 다른 대상에 다시 쓰지 않습니다
- **기간**: `starts_on`은 그날을 포함하고 `ends_on`은 포함하지 않습니다. 아직 끝나지 않았으면 `null`

## 검증기가 타입을 넘나들며 보는 것

레코드 하나만 봐서는 알 수 없는 것들이라, PR에서 바뀐 파일이 하나뿐이어도 전체를 다시 봅니다.

- 위 관계도의 참조가 실제로 있는 레코드를 가리키는지 (`term.office`, `term.person_id`,
  `term.party_id`, `office.successor`, `party.predecessor`, `ruling_periods`, 사람 묶음 타입, 연구단체
  회원, 공약, 현재 소속)
- 한 자리의 임기가 겹치지 않는지. 권한대행은 겹쳐도 됩니다
- 임기가 그 선거일보다 먼저 시작하지 않는지, 임기의 정당이 그 선거일에 있던 정당인지
- `period`가 있는 자리(없어진 자치단체)의 임기가 그 기간 안에 있는지
- 국회 대행 기구의 기간이 앞 국회가 끝난 날과 다음 국회가 열린 날 사이에 있는지
- 여당 기간이 빈틈없이 이어지는지, 연립 여당이 그 기간 내내 있던 정당이고 대통령 소속 정당과 다른지
- 현재 소속 명단이 `as_of` 날 임기 중인 국회의원과 똑같은지. 빠진 사람, 임기가 없는 사람, 두 번
  나온 사람이 있거나 그날 없던 정당이면 걸립니다. 보궐선거나 사퇴로 임기가 바뀌면
  `deno task affiliations`를 다시 돌려야 합니다
- 당적 변동이 그 국회 기간 안에 있는지(선거일과 개원 사이 포함), 그날 임기 중인 의원인지, 출발 정당이
  임기 파일과 앞선 변동을 차례로 적용한 그날 정당과 같은지. 정당 전체 변동은 그날 옮길 의원이 있어야
  합니다
