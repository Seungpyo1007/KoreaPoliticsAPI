import { assertEquals } from "@std/assert";
import { checkPartyChanges, type Rec } from "./checks.ts";
import { type Change, replay } from "./seats.ts";

const asm = {
  id: "13",
  number: 13,
  starts_on: "1988-05-30",
  ends_on: "1992-05-30",
  elections: [{ date: "1988-04-26" }],
};
const term = (
  person_id: string,
  party_id: string | null,
  starts_on = "1988-05-30",
  ends_on = "1992-05-30",
) => ({
  person_id,
  party_id,
  office: "assembly/x-13",
  starts_on,
  ends_on,
});
const terms = [
  term("a", "dj"),
  term("b", "dj"),
  term("c", "tm"),
  term("d", "gh"),
  term("e", null, "1988-05-30", "1990-03-01"),
  term("f", "tm", "1990-04-01"),
];
const move = (
  date: string,
  person_id: string | null,
  from: string | null,
  to: string | null,
): Change => ({
  date,
  person_id,
  from_party_id: from,
  to_party_id: to,
});
const counts = (m: Map<string, number>) => Object.fromEntries([...m].sort());

Deno.test("a merger moves every sitting member of each party and later successors follow it", () => {
  const r = replay(asm, terms, [
    move("1990-02-15", "b", "dj", null),
    move("1990-02-15", null, "dj", "mj"),
    move("1990-02-15", null, "tm", "mj"),
  ]);
  assertEquals(r.problems, []);
  const at = (d: string) => counts(r.snapshots.filter((s) => s.date <= d).at(-1)!.counts);
  assertEquals(at("1990-01-01"), { "": 1, dj: 2, gh: 1, tm: 1 });
  assertEquals(at("1990-02-15"), { "": 2, gh: 1, mj: 2 });
  // e leaves, then f comes in on the merged party's list
  assertEquals(at("1990-03-01"), { "": 1, gh: 1, mj: 2 });
  assertEquals(at("1990-04-01"), { "": 1, gh: 1, mj: 3 });
});

Deno.test("a move has to start from the member's party on that day", () => {
  const r = replay(asm, terms, [
    move("1989-01-01", "a", "tm", "gh"),
    move("1989-02-01", "z", "dj", "gh"),
    move("1989-03-01", null, "xx", "gh"),
  ]);
  assertEquals(r.problems.map((p) => p.index), [0, 1, 2]);
});

Deno.test("the validator replays party changes and keeps them inside the assembly", () => {
  const recs: Rec[] = [
    { path: "data/assemblies/13.json", kind: "assembly", data: asm },
    ...terms.map((t, i) => ({ path: `t${i}`, kind: "term" as const, data: t })),
    {
      path: "data/party_changes/13.json",
      kind: "party_change",
      data: {
        id: "13",
        changes: [
          move("1987-01-01", "a", "dj", "gh"),
          move("1989-01-01", "c", "tm", "tm"),
          move("1989-02-01", "d", "dj", "tm"),
        ],
      },
    },
  ];
  assertEquals(checkPartyChanges(recs).map((p) => p.message), [
    "changes[0] on 1987-01-01 is outside assembly 13",
    "changes[1] moves to the same party",
    "changes[2]: d is in gh on 1989-02-01, not dj",
  ]);
});
