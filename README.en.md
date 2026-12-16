<p align="center">
  <img src="site/logo.png" width="160" alt="DEMOCRACY app icon">
</p>

<h1 align="center">KoreaPoliticsAPI</h1>

<p align="center">
  <a href="https://github.com/Seungpyo1007/KoreaPoliticsAPI/actions/workflows/validate.yml?query=branch%3Adevelop"><img src="https://github.com/Seungpyo1007/KoreaPoliticsAPI/actions/workflows/validate.yml/badge.svg?branch=develop" alt="validate"></a>
  <a href="https://github.com/Seungpyo1007/KoreaPoliticsAPI/releases/latest"><img src="https://img.shields.io/github/v/release/Seungpyo1007/KoreaPoliticsAPI?color=2F5D50" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-blue" alt="Code: MIT"></a>
  <a href="LICENSE-DATA"><img src="https://img.shields.io/badge/data-CC%20BY%204.0-blue" alt="Data: CC BY 4.0"></a>
</p>

<p align="center"><a href="README.md">한국어</a> | English</p>

This repository holds the political data I checked by hand while building the
[DEMOCRACY](https://github.com/Seungpyo1007/DEMOCRACY) app, split out on its own. You would think
the National Assembly and National Election Commission (선관위) APIs already tell you who was a
member of the National Assembly and which party they belonged to at the time, but in practice they
don't: the same person's birth year differs between sources, different parties that merely share a
name end up on the same row, and term dates overlap. I compared those cases one by one and wrote the
corrected results down as JSON together with their source URLs. One record is one file.

The data covers South Korean politics only. This page is a translation of the Korean README, and the
Korean version is updated first.

## What's in it

As of November 2026.

- About 4,400 politicians. Members of the National Assembly have their names in hanja and English
  and their gender; sitting members also have their social media addresses
- Members of the National Assembly and its speakers and deputy speakers (국회의장단) from the
  Constituent Assembly (제헌 국회) through the 22nd, with about 6,200 terms
- About 2,300 terms of metropolitan mayors and governors (시·도지사) and district, city and county
  heads (구청장·시장·군수) from the 1st local elections in 1995. By-elections (재보궐선거) and
  people who left office early are included, and local governments that were merged or abolished
  keep their own office under their old code
- Presidents and prime ministers since 1948, including acting presidents (권한대행) and acting prime
  ministers (총리 서리)
- 163 parties. A party that changed its name is a separate record, linked to the one before and
  after it
- 22 National Assemblies, one per term (대수): opening date, number of seats, and each party's vote
  share and seats, plus each party's seats by province (시·도)
- Committee history of members of the National Assembly (from the Constituent Assembly), concurrent
  post decisions (겸직, 20th–22nd), official overseas trip reports (21st and 22nd), and research
  groups (연구단체, 16th–22nd)
- Pledge titles from election bulletins (선거공보): winners of the 20th–22nd National Assembly
  elections, head-of-government winners of the 9th local elections, and the winners of the 20th and
  21st presidential elections
- 19 timeline events such as constitutional amendments, impeachment motions and dissolutions of the
  National Assembly
- Ruling party (여당) periods since Syngman Rhee took office in 1948
- About 3,500 photo addresses with their licences. There are no photo files; the homepage loads only
  photos with a confirmed licence from their original address and shows them in greyscale
- 16 glossary entries used on the app's loading screen

Bills, votes, attendance and results by constituency (선거구) are not included. Those are more
accurate straight from the National Assembly and National Election Commission APIs.

A record looks like this. It is a term of the Mayor of Seoul.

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
schema/      JSON Schema per type
scripts/     validator
```

What each script does and how the build and deploy run are in
[Architecture](https://koreapoliticsapi.vercel.app/docs/architecture), how the types connect is in
[Data model](https://koreapoliticsapi.vercel.app/docs/data-model), and the reasons behind the current
design are in [Design decisions](https://koreapoliticsapi.vercel.app/docs/decisions) (all in Korean).

## Sources

Every value carries `source_urls`, and a value that could not be confirmed at its source is left as
`null` rather than filled in. One official source is enough (the National Assembly, the National
Election Commission, central and local government, or a party's official site), but news reports and
Wikipedia need two different sites, and a value with only one is marked yellow. Blogs are not used
as evidence, and CI blocks Namuwiki (나무위키) and community posts the moment their address is
added. Which site belongs to which tier is in `scripts/tiers.json`, and how many yellow values
remain per type is in `data/_verify/status.json`.

## Download

Snapshots are published on [Releases](https://github.com/Seungpyo1007/KoreaPoliticsAPI/releases)
with date tags (like `v2026.11.04`). Each type is one JSON array, shipped with a `manifest.json`
listing the sha256 of each file, and `schema_version` in the manifest goes up whenever a field is
renamed or removed. If you need the state before a release, look at `data/` on the `develop` branch.

## Static API

Data merged into `main` is available as JSON at https://koreapoliticsapi.vercel.app. The front page
is an introduction where you can search for people with this API and send requests yourself, and the
address rules, field descriptions for each type, office code tables, data coverage and the changelog
are in the [docs](https://koreapoliticsapi.vercel.app/docs/intro) (in Korean). These are the same
records as the release snapshots; withdrawn (`withdrawn`) records and internal files such as
`data/_verify` are not published.

| Path                         | Contents                                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| `/v1/index.json`             | `schema_version`, licence, and the count and list URL for each type                      |
| `/v1/<type>/index.json`      | Every record of a type, as `{ "count": N, "results": [...] }`                            |
| `/v1/<type>/<id>/index.json` | One record                                                                               |
| `/openapi.json`              | OpenAPI 3.1 description of the whole API, ready for Swagger, Postman or a code generator |

`<type>` is one of `people`, `photos`, `committees`, `outside_posts`, `overseas_trips`,
`research_groups`, `parties`, `ruling_periods`, `offices`, `terms`, `pledges`, `tips`, `assemblies`,
`affiliations`, `party_changes`, `interim_legislatures`, `events`. `ruling_periods` only has the
list.

`<id>` is the file path under `data/<type>/` without `.json`, so the ids of offices, terms and
pledges contain `/`.

- Person `/v1/people/gwak-sangeon-1971`
- Photo `/v1/photos/gwak-sangeon-1971` (same as the person id)
- Office `/v1/offices/assembly/nec-0bd970c0`. Append a term's `office` value as is
- Term `/v1/terms/assembly/nec-0bd970c0/2024-05-30`
- Pledge `/v1/pledges/20240410/assembly/nec-0bd970c0`

The trailing `index.json` can be left out. Every response carries `Access-Control-Allow-Origin: *`,
so you can call it straight from a browser. If you need the data fixed at a particular point in
time, download a release snapshot instead.

Files under `/site-data/` are the name list and per-person bundles the introduction page uses. They
are not part of the API, and their format may change without notice.

Locally, `deno task api` builds everything into `dist/api/`. The introduction page is an Astro
project in `web/`; after `npm ci --prefix web`, `deno task web` builds it into `dist/api/`.

## License

The code (`schema/`, `scripts/`, `site/`, `web/`) is [MIT](LICENSE) and the data (`data/`) is
[CC BY 4.0](LICENSE-DATA). When you use it, please credit "Data from KoreaPoliticsAPI" together with
the original source written in each record. Photos are recorded by address only, so their copyright
and portrait rights stay with the original rights holders. For election bulletin pledges, I have not
yet confirmed whether the full text may be republished, so only the titles are included.

## Corrections

Please report them as an issue. For rights infringement or personal data problems, email
rush94434@gmail.com instead of opening an issue. Once confirmed, the data is removed in the next
release.
