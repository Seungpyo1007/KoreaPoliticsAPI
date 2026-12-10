// Checks that need no file system, so the tests can feed them records directly.

import { replay } from "./seats.ts";

export type Tier = "T1" | "T2" | "T3" | "banned";
export type Tiers = Record<Tier, string[]>;
export type Status = "green" | "yellow" | "red";
export type Kind =
  | "person"
  | "photo"
  | "committee"
  | "outside_post"
  | "overseas_trip"
  | "research_group"
  | "party"
  | "ruling_periods"
  | "office"
  | "term"
  | "pledge"
  | "tip"
  | "assembly"
  | "affiliation"
  | "party_change"
  | "interim_legislature"
  | "event";

// deno-lint-ignore no-explicit-any
export type Json = any;

export interface Rec {
  path: string;
  kind: Kind;
  data: Json;
}

export interface Problem {
  path: string;
  message: string;
}

const BLOCKED =
  /\.(jpe?g|png|gif|webp|heic|bmp|tiff?|svg|pdf|hwpx?|docx?|xlsx?|pptx?|zip|7z|rar)$/i;
// The DEMOCRACY app icon used by the README and the homepage. Exact paths only, so any
// other image (a photo above all) is still rejected.
const ALLOWED = new Set(["site/logo.png"]);

// Which kind a path under data/ holds, and the parts of the path the record must agree with.
export function classify(path: string): { kind: Kind; parts: string[] } | null {
  const p = path.split("/");
  if (p[0] !== "data") return null;
  const rest = p.slice(1);
  const base = (s: string) => s.replace(/\.json$/, "");
  if (!rest.at(-1)!.endsWith(".json")) return null;
  if (rest.length === 1 && rest[0] === "ruling_periods.json") {
    return { kind: "ruling_periods", parts: [] };
  }
  if (rest.length === 2) {
    const kinds: Record<string, Kind> = {
      people: "person",
      photos: "photo",
      committees: "committee",
      outside_posts: "outside_post",
      overseas_trips: "overseas_trip",
      research_groups: "research_group",
      parties: "party",
      tips: "tip",
      assemblies: "assembly",
      affiliations: "affiliation",
      party_changes: "party_change",
      interim_legislatures: "interim_legislature",
      events: "event",
    };
    const kind = kinds[rest[0]];
    return kind ? { kind, parts: [base(rest[1])] } : null;
  }
  if (rest.length === 3 && rest[0] === "offices") {
    return { kind: "office", parts: [rest[1], base(rest[2])] };
  }
  if (rest.length === 4 && rest[0] === "terms") {
    return { kind: "term", parts: [rest[1], rest[2], base(rest[3])] };
  }
  if (rest.length === 4 && rest[0] === "pledges") {
    return { kind: "pledge", parts: [rest[1], rest[2], base(rest[3])] };
  }
  return null;
}

export function checkFiles(paths: string[]): Problem[] {
  const out: Problem[] = [];
  for (const path of paths) {
    if (BLOCKED.test(path) && !ALLOWED.has(path)) {
      out.push({ path, message: "images and documents are not allowed in this repository" });
    } else if (path.startsWith("data/") && path !== "data/_verify/status.json" && !classify(path)) {
      out.push({ path, message: "unexpected file under data/" });
    }
  }
  return out;
}

// The file name and folders repeat values inside the record. They have to match.
export function checkPath(rec: Rec, parts: string[]): string[] {
  const d = rec.data;
  const want: [string, unknown, string][] = [];
  switch (rec.kind) {
    case "person":
    case "party":
    case "tip":
    case "assembly":
    case "affiliation":
    case "party_change":
    case "interim_legislature":
    case "research_group":
      want.push(["id", d.id, parts[0]]);
      break;
    case "event":
      want.push(["id", d.id, parts[0]], ["date", d.date, parts[0].slice(0, 10)]);
      break;
    case "photo":
    case "committee":
    case "outside_post":
    case "overseas_trip":
      want.push(["person_id", d.person_id, parts[0]]);
      break;
    case "office":
      want.push(["type", d.type, parts[0]], ["id", d.id, parts[1]]);
      break;
    case "term": {
      // Offices with several seats name each term <starts-on>_<person-id>.
      const [starts, person] = parts[2].split("_");
      want.push(["office", d.office, `${parts[0]}/${parts[1]}`], [
        "starts_on",
        d.starts_on,
        starts,
      ]);
      if (person !== undefined) want.push(["person_id", d.person_id, person]);
      break;
    }
    case "pledge":
      want.push(["election_id", d.election_id, parts[0]], [
        "office",
        d.office,
        `${parts[1]}/${parts[2]}`,
      ]);
      break;
  }
  return want
    .filter(([, got, path]) => got !== path)
    .map(([field, got, path]) => `${field} is ${JSON.stringify(got)} but the path says ${path}`);
}

const DATE_KEYS = new Set(["starts_on", "ends_on", "from", "to", "date", "checked_at"]);

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function checkDates(data: Json, today: string): string[] {
  const out: string[] = [];
  const walk = (v: Json, where: string) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        const at = where ? `${where}.${k}` : k;
        if (DATE_KEYS.has(k) && typeof x === "string") {
          if (!isRealDate(x)) out.push(`${at}: ${x} is not a real date`);
          else if (k === "checked_at" && x > today) out.push(`${at}: ${x} is in the future`);
        }
        walk(x, at);
      }
      const pairs = [["from", "to"], ["starts_on", "ends_on"]];
      for (const [a, b] of pairs) {
        if (typeof v[a] === "string" && typeof v[b] === "string" && v[a] > v[b]) {
          out.push(`${where || "record"}: ${a} ${v[a]} is after ${b} ${v[b]}`);
        }
      }
    }
  };
  walk(data, "");
  return out;
}

export function hostOf(url: string): string {
  let u = new URL(url);
  // An archived copy counts as the page it archived.
  const m = u.hostname === "web.archive.org" && u.pathname.match(/^\/web\/[^/]+\/(https?:\/\/.+)$/);
  if (m) u = new URL(m[1]);
  return u.hostname.replace(/^www\./, "");
}

export function tierOf(url: string, tiers: Tiers): Tier {
  const host = hostOf(url);
  let best: Tier = "T3";
  let len = 0;
  for (const tier of Object.keys(tiers) as Tier[]) {
    for (const d of tiers[tier]) {
      if ((host === d || host.endsWith(`.${d}`)) && d.length > len) {
        best = tier;
        len = d.length;
      }
    }
  }
  return best;
}

// One source list backs one fact. T1 alone is enough, or two T2 from different hosts.
export function factStatus(urls: string[], tiers: Tiers): Status {
  const t = urls.map((u) => tierOf(u, tiers));
  if (t.includes("banned")) return "red";
  if (t.includes("T1")) return "green";
  const t2 = new Set(urls.filter((_, i) => t[i] === "T2").map(hostOf));
  if (t2.size >= 2) return "green";
  if (t2.size === 1) return "yellow";
  return "red";
}

export function sourceLists(data: Json): { where: string; urls: string[] }[] {
  const out: { where: string; urls: string[] }[] = [];
  const walk = (v: Json, where: string) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        const at = where ? `${where}.${k}` : k;
        if (k === "source_urls" && Array.isArray(x)) out.push({ where: at, urls: x });
        else walk(x, at);
      }
    }
  };
  walk(data, "");
  return out;
}

export function recordStatus(data: Json, tiers: Tiers): { status: Status; problems: string[] } {
  const problems: string[] = [];
  let status: Status = "green";
  for (const { where, urls } of sourceLists(data)) {
    for (const u of urls) {
      if (tierOf(u, tiers) === "banned") {
        problems.push(`${where}: ${hostOf(u)} is not allowed as a source`);
      }
    }
    const s = factStatus(urls, tiers);
    if (s === "red" && !problems.some((p) => p.startsWith(`${where}:`))) {
      problems.push(`${where}: needs a T1 source or two T2 sources from different sites`);
    }
    if (s === "red" || (s === "yellow" && status === "green")) status = s;
  }
  if (data.verified === true && status !== "green") {
    problems.push(`verified is true but the record is ${status}`);
  }
  if (data.withdrawn === true && !data.withdrawn_reason) {
    problems.push("withdrawn records need withdrawn_reason");
  }
  return { status, problems };
}

export function checkRefs(recs: Rec[]): Problem[] {
  const ids = (kind: Kind) => new Set(recs.filter((r) => r.kind === kind).map((r) => r.data.id));
  const people = ids("person");
  const parties = ids("party");
  const assemblies = ids("assembly");
  const offices = new Set(
    recs.filter((r) => r.kind === "office").map((r) => `${r.data.type}/${r.data.id}`),
  );
  const out: Problem[] = [];
  const need = (path: string, field: string, value: unknown, set: Set<string>) => {
    if (typeof value === "string" && !set.has(value)) {
      out.push({ path, message: `${field} ${value} does not exist` });
    }
  };
  for (const r of recs) {
    const d = r.data;
    switch (r.kind) {
      case "party":
        need(r.path, "predecessor", d.predecessor, parties);
        break;
      case "office":
        if (typeof d.successor === "string") {
          need(r.path, "successor", `${d.type}/${d.successor}`, offices);
        }
        break;
      case "ruling_periods":
        d.periods.forEach((p: Json, i: number) => {
          need(r.path, `periods[${i}].party_id`, p.party_id, parties);
          (p.partner_ids ?? []).forEach((id: string, j: number) =>
            need(r.path, `periods[${i}].partner_ids[${j}]`, id, parties)
          );
        });
        break;
      case "photo":
      case "committee":
      case "outside_post":
      case "overseas_trip":
        need(r.path, "person_id", d.person_id, people);
        break;
      case "research_group":
        d.members.forEach((m: Json, i: number) =>
          need(r.path, `members[${i}].person_id`, m.person_id, people)
        );
        break;
      case "interim_legislature":
        need(r.path, "after_assembly", d.after_assembly, assemblies);
        break;
      case "party_change":
        need(r.path, "id", d.id, assemblies);
        d.changes.forEach((c: Json, i: number) => {
          need(r.path, `changes[${i}].person_id`, c.person_id, people);
          need(r.path, `changes[${i}].from_party_id`, c.from_party_id, parties);
          need(r.path, `changes[${i}].to_party_id`, c.to_party_id, parties);
        });
        break;
      case "affiliation":
        need(r.path, "id", d.id, assemblies);
        d.members.forEach((m: Json, i: number) => {
          need(r.path, `members[${i}].person_id`, m.person_id, people);
          need(r.path, `members[${i}].party_id`, m.party_id, parties);
        });
        break;
      case "term":
        need(r.path, "office", d.office, offices);
        need(r.path, "person_id", d.person_id, people);
        need(r.path, "party_id", d.party_id, parties);
        break;
      case "pledge":
        need(r.path, "office", d.office, offices);
        need(r.path, "candidate.person_id", d.candidate.person_id, people);
        need(r.path, "candidate.party_id", d.candidate.party_id, parties);
        break;
    }
  }
  return out;
}

const electionDay = (id: string) => `${id.slice(0, 4)}-${id.slice(4, 6)}-${id.slice(6, 8)}`;

// Terms of one office must not overlap, except an acting holder. A term never starts
// before the election that produced it, and its party existed on that day.
// An office that carries a period holds terms only inside it.
// Ruling periods are half-open and leave no gap.
export function checkTime(recs: Rec[]): Problem[] {
  const out: Problem[] = [];
  const byOffice = new Map<string, Rec[]>();
  const periods = new Map<string, Json>(
    recs.filter((r) => r.kind === "party" && r.data.period).map((r) => [r.data.id, r.data.period]),
  );
  const lifetimes = new Map<string, Json>(
    recs.filter((r) => r.kind === "office" && r.data.period).map((
      r,
    ) => [`${r.data.type}/${r.data.id}`, r.data.period]),
  );
  for (const r of recs.filter((r) => r.kind === "term")) {
    const d = r.data;
    const life = lifetimes.get(d.office);
    if (life) {
      const early = life.starts_on !== null && d.starts_on < life.starts_on;
      const late = life.ends_on !== null &&
        (d.starts_on >= life.ends_on || d.ends_on === null || d.ends_on > life.ends_on);
      if (early || late) {
        out.push({
          path: r.path,
          message: `office ${d.office} existed from ${life.starts_on} to ${life.ends_on}`,
        });
      }
    }
    if (d.election_id && d.starts_on < electionDay(d.election_id)) {
      out.push({
        path: r.path,
        message: `starts_on ${d.starts_on} is before election ${d.election_id}`,
      });
    }
    const p = d.party_id && periods.get(d.party_id);
    const day = d.election_id ? electionDay(d.election_id) : d.starts_on;
    if (p && (day < p.starts_on || (p.ends_on !== null && day >= p.ends_on))) {
      out.push({
        path: r.path,
        message: `party ${d.party_id} did not exist on ${day} (${p.starts_on} to ${p.ends_on})`,
      });
    }
    if (d.how === "acting") continue;
    byOffice.set(d.office, [...(byOffice.get(d.office) ?? []), r]);
  }
  const seats = new Map<string, number>(
    recs.filter((r) => r.kind === "office").map((
      r,
    ) => [`${r.data.type}/${r.data.id}`, r.data.seats ?? 1]),
  );
  for (const [office, terms] of byOffice) {
    const limit = seats.get(office) ?? 1;
    terms.sort((a, b) => a.data.starts_on.localeCompare(b.data.starts_on));
    const open: Rec[] = [];
    for (const t of terms) {
      // Terms are half-open, so one that ends the day the next starts does not overlap it.
      for (let i = open.length - 1; i >= 0; i--) {
        const end = open[i].data.ends_on;
        if (end !== null && end <= t.data.starts_on) open.splice(i, 1);
      }
      if (open.length >= limit) {
        const message = limit === 1
          ? `overlaps ${open[0].path}`
          : `more than ${limit} terms at once`;
        out.push({ path: t.path, message });
      }
      open.push(t);
    }
  }
  for (const r of recs.filter((r) => r.kind === "ruling_periods")) {
    const ps = r.data.periods;
    for (let i = 0; i < ps.length; i++) {
      const last = i === ps.length - 1;
      if (!last && ps[i].ends_on !== ps[i + 1].starts_on) {
        out.push({
          path: r.path,
          message: `periods[${i}] ends ${ps[i].ends_on} but periods[${i + 1}] starts ${
            ps[i + 1].starts_on
          }`,
        });
      }
      if (last && ps[i].ends_on !== null) {
        out.push({ path: r.path, message: "the last period should be open (ends_on null)" });
      }
      // A coalition partner shares power with the president's party, so it needs one, and it
      // has to exist from the first day of the period to the last.
      for (const id of ps[i].partner_ids ?? []) {
        const at = `periods[${i}].partner_ids`;
        if (ps[i].party_id === null || id === ps[i].party_id) {
          out.push({
            path: r.path,
            message: `${at} has ${id} but the period's party is ${ps[i].party_id}`,
          });
        }
        const life = periods.get(id);
        if (
          life && (ps[i].starts_on < life.starts_on ||
            (life.ends_on !== null && (ps[i].ends_on === null || ps[i].ends_on > life.ends_on)))
        ) {
          out.push({ path: r.path, message: `${at}: ${id} did not exist for the whole period` });
        }
      }
    }
  }
  out.push(...checkAffiliations(recs, periods));
  out.push(...checkPartyChanges(recs));
  out.push(...checkInterim(recs));
  for (const r of recs.filter((r) => r.kind === "party")) {
    const from = r.data.colors.map((c: Json) => c.from ?? "");
    if (from.some((f: string, i: number) => i > 0 && f <= from[i - 1])) {
      out.push({ path: r.path, message: "colors must be ordered by from, oldest first" });
    }
  }
  return out;
}

// Party changes replay over the assembly's terms: every move names a member sitting that day
// who is in the party it starts from, every whole-party move finds members to move, and the
// moves stay inside the assembly (or between its election and first sitting).
export function checkPartyChanges(recs: Rec[]): Problem[] {
  const out: Problem[] = [];
  const assemblies = new Map(
    recs.filter((r) => r.kind === "assembly").map((r) => [r.data.id, r.data]),
  );
  const terms = recs.filter((r) => r.kind === "term").map((r) => r.data);
  for (const r of recs.filter((r) => r.kind === "party_change")) {
    const asm = assemblies.get(r.data.id);
    if (!asm) continue;
    const first = asm.elections?.[0]?.date ?? asm.starts_on;
    r.data.changes.forEach((c: Json, i: number) => {
      if (c.date < first || (asm.ends_on !== null && c.date >= asm.ends_on)) {
        out.push({
          path: r.path,
          message: `changes[${i}] on ${c.date} is outside assembly ${asm.id}`,
        });
      }
      if (c.from_party_id === c.to_party_id) {
        out.push({ path: r.path, message: `changes[${i}] moves to the same party` });
      }
    });
    for (const p of replay(asm, terms, r.data.changes).problems) {
      out.push({ path: r.path, message: `changes[${p.index}]: ${p.message}` });
    }
  }
  return out;
}

// A body that made laws while no assembly sat has to fit in the gap after its assembly: from
// that assembly's end to the next one's start.
export function checkInterim(recs: Rec[]): Problem[] {
  const out: Problem[] = [];
  const list = recs.filter((r) => r.kind === "assembly").map((r) => r.data)
    .sort((a, b) => a.number - b.number);
  for (const r of recs.filter((r) => r.kind === "interim_legislature")) {
    const d = r.data;
    const i = list.findIndex((a) => a.id === d.after_assembly);
    if (i < 0) continue;
    const before = list[i], next = list[i + 1];
    if (d.starts_on >= d.ends_on) {
      out.push({
        path: r.path,
        message: `starts_on ${d.starts_on} is not before ends_on ${d.ends_on}`,
      });
    }
    if (before.ends_on === null || d.starts_on < before.ends_on) {
      out.push({
        path: r.path,
        message: `starts ${d.starts_on}, before assembly ${before.id} ends`,
      });
    }
    if (next && d.ends_on > next.starts_on) {
      out.push({ path: r.path, message: `ends ${d.ends_on}, after assembly ${next.id} starts` });
    }
    if (d.members === null && d.max_members === null) {
      out.push({ path: r.path, message: "members and max_members are both null" });
    }
  }
  return out;
}

// An affiliation snapshot lists exactly the members whose assembly term is open on as_of,
// each once, under a party that existed that day.
export function checkAffiliations(recs: Rec[], periods: Map<string, Json>): Problem[] {
  const out: Problem[] = [];
  const assemblies = new Map(
    recs.filter((r) => r.kind === "assembly").map((r) => [r.data.id, r.data]),
  );
  const terms = recs.filter((r) =>
    r.kind === "term" && r.data.withdrawn !== true && String(r.data.office).startsWith("assembly/")
  );
  for (const r of recs.filter((r) => r.kind === "affiliation")) {
    const d = r.data;
    const asm = assemblies.get(d.id);
    if (!asm) continue;
    const day = d.as_of;
    if (day < asm.starts_on || (asm.ends_on !== null && day >= asm.ends_on)) {
      out.push({
        path: r.path,
        message: `as_of ${day} is outside assembly ${d.id} (${asm.starts_on} to ${asm.ends_on})`,
      });
      continue;
    }
    const sitting = new Set(
      terms.filter((t) =>
        t.data.starts_on >= asm.starts_on && t.data.starts_on <= day &&
        (t.data.ends_on === null || t.data.ends_on > day)
      ).map((t) => t.data.person_id),
    );
    const seen = new Set<string>();
    d.members.forEach((m: Json, i: number) => {
      if (seen.has(m.person_id)) {
        out.push({ path: r.path, message: `members[${i}]: ${m.person_id} is listed twice` });
      }
      seen.add(m.person_id);
      if (!sitting.has(m.person_id)) {
        out.push({
          path: r.path,
          message: `members[${i}]: ${m.person_id} has no assembly term open on ${day}`,
        });
      }
      const p = m.party_id && periods.get(m.party_id);
      if (p && (day < p.starts_on || (p.ends_on !== null && day >= p.ends_on))) {
        out.push({
          path: r.path,
          message: `members[${i}]: party ${m.party_id} did not exist on ${day}`,
        });
      }
    });
    for (const id of sitting) {
      if (!seen.has(id)) {
        out.push({ path: r.path, message: `${id} sits on ${day} but is not in members` });
      }
    }
    if (d.members.length > asm.seats) {
      out.push({ path: r.path, message: `more members than the ${asm.seats} seats` });
    }
  }
  return out;
}
