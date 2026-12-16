import { assertEquals, assertThrows } from "@std/assert";
import type { Kind } from "./checks.ts";
import { type Entry, NAMES } from "./bundle.ts";
import { build, officeTitle, seatHistory, seating, site } from "./api.ts";

const groups = new Map<Kind, Entry[]>([
  ["person", [
    { parts: ["a-1970"], data: { id: "a-1970" } },
    { parts: ["b-1980"], data: { id: "b-1980", withdrawn: true } },
  ]],
  ["term", [{ parts: ["assembly", "nec-1", "2024-05-30"], data: { office: "assembly/nec-1" } }]],
  ["ruling_periods", [{ parts: [], data: { periods: [{ starts_on: "2022-05-10" }] } }]],
]);

Deno.test("api lists and details leave withdrawn records out", () => {
  const out = build(groups);
  assertEquals(out.get("v1/people/index.json"), { count: 1, results: [{ id: "a-1970" }] });
  assertEquals(out.get("v1/people/a-1970/index.json"), { id: "a-1970" });
  assertEquals(out.has("v1/people/b-1980/index.json"), false);
});

Deno.test("api ids keep the path under the type folder", () => {
  const out = build(groups);
  assertEquals(out.get("v1/terms/assembly/nec-1/2024-05-30/index.json"), {
    office: "assembly/nec-1",
  });
});

Deno.test("api ships ruling periods as a list only", () => {
  const out = build(groups);
  assertEquals(out.get("v1/ruling_periods/index.json"), {
    count: 1,
    results: [{ starts_on: "2022-05-10" }],
  });
  assertEquals([...out.keys()].filter((k) => k.startsWith("v1/ruling_periods/")).length, 1);
});

Deno.test("api index counts every type, empty ones too", () => {
  const index = build(groups).get("v1/index.json");
  assertEquals(index.schema_version, 1);
  assertEquals(index.collections.people, { count: 1, url: "/v1/people/index.json" });
  assertEquals(index.collections.tips, { count: 0, url: "/v1/tips/index.json" });
  assertEquals(Object.keys(index.collections).length, Object.keys(NAMES).length);
});

Deno.test("api rejects ids that are not URL-safe", () => {
  const bad = new Map<Kind, Entry[]>([["tip", [{ parts: ["a b"], data: {} }]]]);
  assertThrows(() => build(bad));
});

Deno.test("office titles read the way the seat is called", () => {
  assertEquals(
    officeTitle({ type: "local-head", name: "종로구", sido: "서울특별시" }),
    "서울특별시 종로구청장",
  );
  assertEquals(
    officeTitle({ type: "local-head", name: "가평군", sido: "경기도" }),
    "경기도 가평군수",
  );
  assertEquals(
    officeTitle({ type: "local-head", name: "포천시", sido: "경기도" }),
    "경기도 포천시장",
  );
  assertEquals(officeTitle({ type: "metro-head", name: "경상남도" }), "경상남도지사");
  assertEquals(officeTitle({ type: "metro-head", name: "서울특별시" }), "서울특별시장");
  assertEquals(officeTitle({ type: "president", name: "제16대 대통령" }), "제16대 대통령");
});

Deno.test("site bundles a person's terms in date order with names filled in", () => {
  const g = new Map<Kind, Entry[]>([
    ["person", [{ parts: ["a-1970"], data: { id: "a-1970", name: "가", birth_year: 1970 } }]],
    ["office", [{
      parts: ["metro-head", "11"],
      data: { id: "11", type: "metro-head", name: "서울특별시" },
    }]],
    ["party", [{ parts: ["p"], data: { id: "p", name: "어느당" } }]],
    ["term", [
      {
        parts: ["metro-head", "11", "2010-07-01"],
        data: {
          office: "metro-head/11",
          person_id: "a-1970",
          party_id: null,
          party_name: "무소속",
          starts_on: "2010-07-01",
          ends_on: null,
          how: "elected",
        },
      },
      {
        parts: ["metro-head", "11", "2006-07-01"],
        data: {
          office: "metro-head/11",
          person_id: "a-1970",
          party_id: "p",
          starts_on: "2006-07-01",
          ends_on: "2010-06-30",
          how: "elected",
        },
      },
    ]],
  ]);
  const out = site(g);
  const p = out.get("site-data/person/a-1970.json");
  assertEquals(p.terms.map((t: { starts_on: string; party: string }) => [t.starts_on, t.party]), [[
    "2006-07-01",
    "어느당",
  ], ["2010-07-01", "무소속"]]);
  assertEquals(p.terms[0].title, "서울특별시장");
  assertEquals(out.get("site-data/people.json").results, [["a-1970", "가", 1970, null, 2]]);
});

Deno.test("site shows a photo only when its licence allows it", () => {
  const person = (id: string) => ({ parts: [id], data: { id, name: id, birth_year: 1970 } });
  const photo = (person_id: string, license: string, extra = {}) => ({
    parts: [person_id],
    data: {
      person_id,
      license,
      source_url: `https://upload.wikimedia.org/${person_id}.jpg`,
      attribution: "누군가, CC BY 4.0",
      source_urls: [`https://commons.wikimedia.org/wiki/File:${person_id}.jpg`],
      ...extra,
    },
  });
  const g = new Map<Kind, Entry[]>([
    ["person", ["a", "b", "c", "d"].map(person)],
    ["photo", [
      photo("a", "cc-by"),
      photo("b", "unconfirmed"),
      photo("c", "public-domain", { withdrawn: true, withdrawn_reason: "요청" }),
    ]],
  ]);
  const out = site(g);
  assertEquals(out.get("site-data/person/a.json").photo, {
    url: "https://upload.wikimedia.org/a.jpg",
    license: "cc-by",
    attribution: "누군가, CC BY 4.0",
    source: "https://commons.wikimedia.org/wiki/File:a.jpg",
  });
  for (const id of ["b", "c", "d"]) {
    assertEquals(out.get(`site-data/person/${id}.json`).photo, null);
  }
});

Deno.test("seats put the biggest party left, the second right and the rest between", () => {
  const aff: Entry = {
    parts: ["22"],
    data: {
      id: "22",
      as_of: "2026-11-30",
      source_urls: ["https://open.assembly.go.kr/x"],
      members: [
        ...Array(3).fill({ party_id: "big", party_name: "큰당" }),
        ...Array(2).fill({ party_id: "two", party_name: "둘째당" }),
        { party_id: "small", party_name: "작은당" },
        { party_id: null, party_name: "무소속" },
      ],
    },
  };
  const asm: Entry = { parts: ["22"], data: { id: "22", number: 22, seats: 8 } };
  const parties = new Map([
    ["big", { name: "큰당", colors: [{ hex: "#111111" }] }],
    ["two", { name: "둘째당", colors: [{ hex: "#222222" }] }],
    ["small", { name: "작은당", colors: [] }],
  ]);
  const color = (p: { colors: { hex: string }[] } | undefined) => p?.colors[0]?.hex ?? null;
  const out = seating([aff], [asm], parties, color);
  assertEquals(out.blocks.map((b: { name: string }) => b.name), [
    "큰당",
    "작은당",
    "무소속",
    "둘째당",
  ]);
  assertEquals([out.vacant, out.majority, out.blocks[0].color], [1, 5, "#111111"]);
});

Deno.test("seat history counts elected terms, falls back to results and tags 여당 and 연립 여당", () => {
  const parties = new Map([
    ["gm", { id: "gm", name: "국민회의", colors: [{ hex: "#00AA00" }] }],
    ["jm", { id: "jm", name: "자민련", colors: [] }],
    ["hn", { id: "hn", name: "한나라당", colors: [] }],
  ]);
  const color = (p: { colors: { hex: string }[] } | undefined) => p?.colors[0]?.hex ?? null;
  const periods = [
    { starts_on: "1990-01-01", ends_on: "1998-02-25", party_id: null, president: "갑" },
    {
      starts_on: "1998-02-25",
      ends_on: null,
      party_id: "gm",
      partner_ids: ["jm"],
      president: "을",
    },
  ];
  const asm = (n: number, extra: object): Entry => ({
    parts: [String(n)],
    data: {
      id: String(n),
      number: n,
      starts_on: `${1990 + n}-05-30`,
      ends_on: null,
      seats: 5,
      ...extra,
    },
  });
  const old = asm(1, {
    elections: [{ date: "1991-04-01" }, { kind: "통일주체국민회의", date: "1991-04-02" }],
    results: [
      { chamber: "민의원", party_name: "합계", seats: 4 },
      { chamber: "민의원", party_name: "통일주체국민회의", seats: 1 },
      { chamber: "민의원", party_name: "무소속", seats: 2 },
      { chamber: "민의원", party_name: "한나라당", seats: 1 },
      { chamber: "참의원", party_name: "한나라당", seats: 9 },
    ],
  });
  const recent = asm(10, { elections: [{ date: "2000-04-13", election_id: "e" }] });
  const term = (party_id: string | null, how = "elected"): Entry => ({
    parts: [],
    data: { election_id: "e", how, party_id, party_name: party_id ? undefined : "무소속" },
  });
  const terms = [
    term("gm"),
    term("gm"),
    term("jm"),
    term("hn"),
    term(null),
    term("hn", "succession"),
  ];
  const out = seatHistory([recent, old], terms, [], parties, periods, color);
  assertEquals(out.map((h) => [h.assembly, h.source, h.seats, h.filled]), [
    [1, "results", 4, 4],
    [10, "terms", 5, 5],
  ]);
  assertEquals(
    out[0].blocks.map((b: { name: string; side: string | null }) => [b.name, b.side]),
    [["무소속", "무소속"], ["유신정우회", "대통령 추천"], ["한나라당", null]],
  );
  assertEquals(
    out[1].blocks.map((
      b: { name: string; count: number; side: string },
    ) => [b.name, b.count, b.side]),
    [["국민회의", 2, "여당"], ["무소속", 1, "무소속"], ["자민련", 1, "연립 여당"], [
      "한나라당",
      1,
      "야당",
    ]],
  );
  assertEquals(out[1].eras[0].partners, ["자민련"]);
});
