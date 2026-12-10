// Who sits in an assembly and under which party, day by day. Terms say who sits (elections,
// by-elections, list successions, resignations) and the party each member was elected under.
// party_changes say when members or whole parties moved afterwards. The validator, the import
// script and the API all replay the same way, so a change the validator accepts is the one the
// homepage shows.

import type { Json } from "./checks.ts";

export interface Change {
  date: string;
  person_id: string | null;
  from_party_id: string | null;
  to_party_id: string | null;
  [key: string]: unknown;
}

export interface Snapshot {
  date: string;
  // party id (or "" for independents) to the number of members sitting under it at the end of the day
  counts: Map<string, number>;
}

export interface Replay {
  problems: { index: number; message: string }[];
  snapshots: Snapshot[];
  // each sitting member's party at the end of a day
  partyOn(day: string): Map<string, string | null>;
  // each member's party from the first day they sit: [day, party id or null], one entry per change
  timelines: Map<string, [string, string | null][]>;
}

// Assembly terms that belong to this assembly: they start inside it.
export function assemblyTerms(asm: Json, terms: Json[]): Json[] {
  return terms.filter((t) =>
    String(t.office).startsWith("assembly/") && t.withdrawn !== true &&
    t.starts_on >= asm.starts_on && (asm.ends_on === null || t.starts_on < asm.ends_on)
  );
}

// A member counts as sitting from the first day of the term up to and including its last day,
// because tables often date a move on the day a member resigns.
const sits = (t: Json, day: string) =>
  t.starts_on <= day && (t.ends_on === null || day <= t.ends_on);
const open = (t: Json, day: string) =>
  t.starts_on <= day && (t.ends_on === null || day < t.ends_on);

export function replay(asm: Json, terms: Json[], changes: Change[]): Replay {
  const mine = assemblyTerms(asm, terms);
  const problems: Replay["problems"] = [];
  const days = new Set<string>([asm.starts_on]);
  for (const t of mine) {
    days.add(t.starts_on);
    if (t.ends_on && (asm.ends_on === null || t.ends_on < asm.ends_on)) days.add(t.ends_on);
  }
  // a move made between the election and the first sitting counts from the first sitting
  const on = (c: Change) => c.date < asm.starts_on ? asm.starts_on : c.date;
  changes.forEach((c) => days.add(on(c)));
  const order = [...days].sort();
  // party per person; a member re-entering on a new term starts from that term's party
  const party = new Map<string, string | null>();
  const seen = new Map<string, Json>();
  // a list successor of a party that has already merged sits in the party it merged into
  const merged = new Map<string, string | null>();
  const follow = (p: string | null) => {
    for (let k = 0; p !== null && merged.has(p) && k < 20; k++) p = merged.get(p)!;
    return p;
  };
  const history: { date: string; party: Map<string, string | null> }[] = [];
  const byDay = new Map<string, number[]>();
  changes.forEach((c, i) => byDay.set(on(c), [...(byDay.get(on(c)) ?? []), i]));
  for (let k = 0; k < changes.length - 1; k++) {
    if (changes[k].date > changes[k + 1].date) {
      problems.push({ index: k + 1, message: "changes must be in date order" });
    }
  }
  for (const day of order) {
    for (const t of mine) {
      if (t.starts_on === day && seen.get(t.person_id) !== t) {
        seen.set(t.person_id, t);
        party.set(t.person_id, follow(t.party_id));
      }
    }
    const sitting = (id: string) => mine.some((t) => t.person_id === id && sits(t, day));
    for (const i of byDay.get(day) ?? []) {
      const c = changes[i];
      if (c.person_id) {
        if (!sitting(c.person_id)) {
          problems.push({ index: i, message: `${c.person_id} has no assembly term on ${day}` });
          continue;
        }
        const now = party.get(c.person_id) ?? null;
        if (now !== c.from_party_id) {
          problems.push({
            index: i,
            message: `${c.person_id} is in ${now ?? "무소속"} on ${day}, not ${
              c.from_party_id ?? "무소속"
            }`,
          });
          continue;
        }
        party.set(c.person_id, c.to_party_id);
      } else {
        const moved = [...party.entries()].filter(([id, p]) =>
          p === c.from_party_id && sitting(id)
        );
        if (c.from_party_id === null || moved.length === 0) {
          problems.push({
            index: i,
            message: `no sitting member of ${c.from_party_id} moves on ${day}`,
          });
          continue;
        }
        for (const [id] of moved) party.set(id, c.to_party_id);
        merged.set(c.from_party_id, c.to_party_id);
      }
    }
    history.push({ date: day, party: new Map(party) });
  }
  const partyOn = (day: string) => {
    let h = history[0];
    for (const x of history) if (x.date <= day) h = x;
    const out = new Map<string, string | null>();
    for (const t of mine) if (open(t, day)) out.set(t.person_id, h?.party.get(t.person_id) ?? null);
    return out;
  };
  const snapshots = order.filter((d) => asm.ends_on === null || d < asm.ends_on).map((date) => {
    const counts = new Map<string, number>();
    for (const p of partyOn(date).values()) counts.set(p ?? "", (counts.get(p ?? "") ?? 0) + 1);
    return { date, counts };
  });
  const timelines = new Map<string, [string, string | null][]>();
  for (const h of history) {
    for (const [id, p] of h.party) {
      const list = timelines.get(id) ?? [];
      if (list.length === 0 || list[list.length - 1][1] !== p) list.push([h.date, p]);
      timelines.set(id, list);
    }
  }
  return { problems, snapshots, partyOn, timelines };
}
