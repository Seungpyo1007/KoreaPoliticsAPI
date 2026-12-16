// Writes the static API into dist/api: the same records as the release dump, one list per type
// at /v1/<type>/index.json and one file per record at /v1/<type>/<id>/index.json.
// A record's id is its path under the type folder without .json, so a term is
// /v1/terms/assembly/nec-0bd970c0/2024-05-30/ and term.office leads to /v1/offices/<office>/.
//
//   deno task api

import { assemblyTerms, replay } from "./seats.ts";
import type { Json, Kind } from "./checks.ts";
import { type Entry, LICENSE, NAMES, readData, records, SCHEMA_VERSION } from "./bundle.ts";
import { readSources, writeDocs } from "./docs.ts";
import { openapi } from "./openapi.ts";

const OUT = "dist/api";
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// Every file the API serves, keyed by its path under OUT.
export function build(groups: Map<Kind, Entry[]>): Map<string, Json> {
  const out = new Map<string, Json>();
  const collections: Record<string, { count: number; url: string }> = {};
  for (const [kind, name] of Object.entries(NAMES) as [Kind, string][]) {
    const entries = groups.get(kind) ?? [];
    const list = records(kind, entries);
    out.set(`v1/${name}/index.json`, { count: list.length, results: list });
    collections[name] = { count: list.length, url: `/v1/${name}/index.json` };
    // ruling_periods is a single list with no ids of its own.
    if (kind === "ruling_periods") continue;
    for (const e of entries) {
      if (e.data.withdrawn === true) continue;
      const bad = e.parts.find((p) => !SEGMENT.test(p));
      if (bad !== undefined) {
        throw new Error(`${name}/${e.parts.join("/")}: "${bad}" is not URL-safe`);
      }
      out.set(`v1/${name}/${e.parts.join("/")}/index.json`, e.data);
    }
  }
  out.set("v1/index.json", {
    version: "v1",
    schema_version: SCHEMA_VERSION,
    license: LICENSE,
    collections,
  });
  out.set("index.json", {
    name: "KoreaPoliticsAPI",
    source: "https://github.com/Seungpyo1007/KoreaPoliticsAPI",
    license: LICENSE,
    versions: { v1: "/v1/index.json" },
  });
  return out;
}

// The homepage's own lookups under /site-data/: a slim name index for the search box, one bundle
// per person with their terms already named, and the verification counts. Not part of v1.
export function site(groups: Map<Kind, Entry[]>, status: Json = {}): Map<string, Json> {
  const out = new Map<string, Json>();
  const live = (k: Kind) => (groups.get(k) ?? []).filter((e) => e.data.withdrawn !== true);
  const offices = new Map(live("office").map((e) => [`${e.data.type}/${e.data.id}`, e.data]));
  const parties = new Map(live("party").map((e) => [e.data.id, e.data]));
  // The colour a party used on a date: the latest entry whose `from` is not after it.
  const colorOn = (party: Json | undefined, day: string): string | null => {
    const cs = (party?.colors ?? []) as Json[];
    const ok = cs.filter((c) => !c.from || c.from <= day)
      .sort((x, y) => (x.from ?? "").localeCompare(y.from ?? ""));
    return ok.length ? ok[ok.length - 1].hex : null;
  };
  const byType: Record<string, number> = {};
  const terms = new Map<string, Json[]>();
  for (const e of live("term")) {
    const t = e.data;
    const o = offices.get(t.office) ?? {};
    const row = {
      office: t.office,
      title: officeTitle(o),
      starts_on: t.starts_on,
      ends_on: t.ends_on,
      how: t.how,
      party: t.party_id ? parties.get(t.party_id)?.name ?? null : t.party_name ?? null,
      party_color: t.party_id ? colorOn(parties.get(t.party_id), t.starts_on) : null,
      path: e.parts.join("/"),
    };
    terms.set(t.person_id, [...(terms.get(t.person_id) ?? []), row]);
    const type = String(t.office).split("/")[0];
    byType[type] = (byType[type] ?? 0) + 1;
  }
  const counts = (k: Kind, field: string) =>
    new Map(live(k).map((e) => [e.data.person_id, (e.data[field] ?? []).length]));
  const extra = {
    committees: counts("committee", "memberships"),
    outside_posts: counts("outside_post", "posts"),
    overseas_trips: counts("overseas_trip", "trips"),
  };
  // Only licences that allow showing the photo. `unconfirmed` keeps the record but not the picture.
  const shown = new Set(["permitted", "kogl-1", "cc-by", "cc-by-sa", "public-domain"]);
  const photos = new Map(
    live("photo").filter((e) => shown.has(e.data.license)).map((e) => [e.data.person_id, {
      url: e.data.source_url,
      license: e.data.license,
      attribution: e.data.attribution,
      source: e.data.source_urls?.[0] ?? null,
    }]),
  );
  const index: Json[] = [];
  for (const e of live("person")) {
    const p = e.data;
    const ts = (terms.get(p.id) ?? []).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    index.push([p.id, p.name, p.birth_year, p.name_hanja ?? null, ts.length]);
    out.set(`site-data/person/${p.id}.json`, {
      person: {
        id: p.id,
        name: p.name,
        name_hanja: p.name_hanja ?? null,
        name_en: p.name_en ?? null,
        birth_year: p.birth_year,
        links: p.links ?? {},
      },
      photo: photos.get(p.id) ?? null,
      terms: ts,
      committees: extra.committees.get(p.id) ?? 0,
      outside_posts: extra.outside_posts.get(p.id) ?? 0,
      overseas_trips: extra.overseas_trips.get(p.id) ?? 0,
    });
  }
  index.sort((a, b) => a[1].localeCompare(b[1], "ko") || (a[2] ?? 0) - (b[2] ?? 0));
  out.set("site-data/people.json", { count: index.length, results: index });
  out.set("site-data/status.json", status);
  out.set("site-data/summary.json", {
    people: index.length,
    terms: Object.values(byType).reduce((x, y) => x + y, 0),
    terms_by_type: byType,
    assemblies: live("assembly")
      .map((e) => ({ number: e.data.number, starts_on: e.data.starts_on, seats: e.data.seats }))
      .sort((x, y) => x.number - y.number),
  });
  const seats = seating(live("affiliation"), live("assembly"), parties, colorOn);
  if (seats) out.set("site-data/seats.json", seats);
  const periods = (groups.get("ruling_periods") ?? []).flatMap((e) => e.data.periods ?? []);
  const senate = new Set(
    live("office").filter((e) => /참의원/.test(e.data.note ?? "")).map((e) =>
      `${e.data.type}/${e.data.id}`
    ),
  );
  out.set(
    "site-data/history.json",
    seatHistory(
      live("assembly"),
      // 제5대 참의원 seats are not part of the 민의원 count the results and seats give
      live("term").filter((e) => !senate.has(e.data.office)),
      live("affiliation"),
      parties,
      periods,
      colorOn,
      live("party_change"),
      {
        people: new Map(live("person").map((e) => [e.data.id, e.data])),
        offices: new Map(live("office").map((e) => [`${e.data.type}/${e.data.id}`, e.data])),
        interim: live("interim_legislature").map((e) => e.data),
      },
    ),
  );
  return out;
}

// The homepage hemicycle: today's seats of the newest assembly that has an affiliation list,
// one block per party from left to right. The biggest party takes the left end and the
// second biggest the right end, so the order says nothing about left and right in politics.
// Smaller parties fill the middle by size, then independents, then empty seats.
export function seating(
  affiliations: Entry[],
  assemblies: Entry[],
  parties: Map<string, Json>,
  colorOn: (party: Json | undefined, day: string) => string | null,
): Json | null {
  const latest = affiliations.map((e) => e.data)
    .sort((a, b) => Number(b.id) - Number(a.id) || b.as_of.localeCompare(a.as_of))[0];
  if (!latest) return null;
  const asm = assemblies.find((e) => e.data.id === latest.id)?.data;
  if (!asm) return null;
  const groups = new Map<string, { party_id: string | null; name: string; count: number }>();
  for (const m of latest.members) {
    const key = m.party_id ?? "";
    const name = m.party_id ? parties.get(m.party_id)?.name ?? m.party_name : m.party_name;
    const g = groups.get(key) ?? { party_id: m.party_id, name, count: 0 };
    g.count++;
    groups.set(key, g);
  }
  const named = [...groups.values()].filter((g) => g.party_id !== null)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
  const order = [named[0], ...named.slice(2), groups.get(""), named[1]]
    .filter((g): g is NonNullable<typeof g> => g !== undefined);
  return {
    assembly: asm.number,
    as_of: latest.as_of,
    seats: asm.seats,
    majority: Math.floor(asm.seats / 2) + 1,
    vacant: asm.seats - latest.members.length,
    source: latest.source_urls[0],
    blocks: order.map((g) => ({
      ...g,
      color: g.party_id ? colorOn(parties.get(g.party_id), latest.as_of) : null,
    })),
  };
}

// Every assembly's seats right after its general election, plus today's, for the homepage's
// assembly picker. From 14대 on the counts come from the elected terms of that election (term
// records name each member). Earlier elections have no election ids on their terms, so they
// use the assembly record's results table; 5대 keeps only the 민의원. Each party is tagged by
// the ruling periods on election day: 여당, 연립 여당 (partner_ids), 야당, or nothing when the
// president had no party. `eras` follows the ruling party through the whole term.
export function seatHistory(
  assemblies: Entry[],
  terms: Entry[],
  affiliations: Entry[],
  parties: Map<string, Json>,
  periods: Json[],
  colorOn: (party: Json | undefined, day: string) => string | null,
  changes: Entry[] = [],
  extra: { people?: Map<string, Json>; offices?: Map<string, Json>; interim?: Json[] } = {},
): Json[] {
  const termData = terms.map((e) => e.data);
  const changesOf = new Map(changes.map((e) => [e.data.id, e.data.changes]));
  // Who sat in each seat, so a dot on the hemicycle can name its member:
  // [person id, name, name in hanja, seat, how, starts_on, ends_on, [[day, party id], ...]].
  // The party list starts on the member's first day and has an entry per change.
  const member = (t: Json, timeline: [string, string | null][]) => {
    const p = extra.people?.get(t.person_id);
    const parties = timeline.filter(([d]) => t.ends_on === null || d < t.ends_on);
    return [
      t.person_id,
      p?.name ?? t.person_id,
      p?.name_hanja ?? null,
      extra.offices?.get(t.office)?.name ?? null,
      t.how ?? null,
      t.starts_on,
      t.ends_on,
      parties.map(([d, id], i) => [i === 0 && d < t.starts_on ? t.starts_on : d, id]),
    ];
  };
  const members = (a: Json) => {
    const r = replay(a, termData, changesOf.get(a.id) ?? []);
    return assemblyTerms(a, termData).map((t) => member(t, r.timelines.get(t.person_id) ?? []))
      .sort((x, y) =>
        String(x[5]).localeCompare(String(y[5])) || String(x[1]).localeCompare(String(y[1]), "ko")
      );
  };
  // Seats day by day: who sits from the terms, which party from the election party replayed
  // through party_changes. A step is kept only when some party's count moves.
  const steps = (a: Json) => {
    const r = replay(a, termData, changesOf.get(a.id) ?? []);
    const out: Json[] = [];
    let last = "";
    for (const s of r.snapshots) {
      const counts = [...s.counts.entries()]
        .map(([id, n]) => [id || null, n] as [string | null, number])
        .sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0])));
      const key = JSON.stringify(counts);
      if (key === last) continue;
      last = key;
      out.push({ date: s.date, filled: counts.reduce((t, c) => t + c[1], 0), counts });
    }
    return out;
  };
  const stepParties = (list: Json[]) => {
    const ids = new Set<string>();
    for (const s of list) for (const [id] of s.counts) if (id) ids.add(id);
    return Object.fromEntries(
      [...ids].sort().map((id) => {
        const first = list.find((s: Json) => s.counts.some((c: Json) => c[0] === id)).date;
        return [id, { name: nameOf(id), color: colorOn(parties.get(id), first) }];
      }),
    );
  };
  const today = new Date().toISOString().slice(0, 10);
  const alive = (p: Json, day: string) =>
    !p.period ||
    (p.period.starts_on <= day && (p.period.ends_on === null || day < p.period.ends_on));
  // A results table names parties only. Several records share old names (민주당, 한국국민당),
  // so a record whose period covers the day beats one with no period at all.
  const byName = (name: string, day: string) => {
    const found = [...parties.values()].filter((p) => p.name === name && alive(p, day));
    const dated = found.filter((p) => p.period);
    if (dated.length === 1) return dated[0];
    return found.length === 1 ? found[0] : undefined;
  };
  const rulingOn = (day: string) =>
    periods.find((r) => r.starts_on <= day && (r.ends_on === null || day < r.ends_on));
  const nameOf = (id: string) => parties.get(id)?.name ?? id;
  const tally = (
    rows: { party_id: string | null; name: string; appointed?: boolean }[],
    day: string,
  ) => {
    const r = rulingOn(day);
    const groups = new Map<string, Json>();
    for (const row of rows) {
      const key = row.party_id ?? `name:${row.name}`;
      const g = groups.get(key) ??
        { party_id: row.party_id, name: row.name, count: 0, appointed: row.appointed ?? false };
      g.count++;
      groups.set(key, g);
    }
    return [...groups.values()].map((g) => {
      const independent = g.party_id === null && g.name === "무소속";
      const side = g.appointed
        ? "대통령 추천"
        : independent
        ? "무소속"
        : !g.party_id || !r?.party_id
        ? null
        : g.party_id === r.party_id
        ? "여당"
        : (r.partner_ids ?? []).includes(g.party_id)
        ? "연립 여당"
        : "야당";
      const { appointed: _, ...rest } = g;
      return { ...rest, color: g.party_id ? colorOn(parties.get(g.party_id), day) : null, side };
    }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
  };
  const eras = (from: string, to: string) =>
    periods.filter((r) => r.starts_on < to && (r.ends_on === null || r.ends_on > from)).map((r) => {
      const starts_on = r.starts_on > from ? r.starts_on : from;
      return {
        starts_on,
        ends_on: r.ends_on === null || r.ends_on > to ? to : r.ends_on,
        president: r.president,
        party_id: r.party_id,
        party: r.party_id ? nameOf(r.party_id) : null,
        partners: (r.partner_ids ?? []).map(nameOf),
        color: r.party_id ? colorOn(parties.get(r.party_id), starts_on) : null,
      };
    });
  const elected = new Map<string, Json[]>();
  for (const e of terms) {
    if (e.data.how !== "elected" || !e.data.election_id) continue;
    elected.set(e.data.election_id, [...(elected.get(e.data.election_id) ?? []), e.data]);
  }
  const withSteps = (a: Json) => {
    const list = steps(a);
    if (!list.length) return {};
    const who = members(a);
    const named = stepParties(list);
    // a party a member passed through between two steps still needs its name and colour
    for (const m of who) {
      for (const [d, id] of m[7] as [string, string | null][]) {
        if (id && !named[id]) named[id] = { name: nameOf(id), color: colorOn(parties.get(id), d) };
      }
    }
    return { steps: list, step_parties: named, members: who };
  };
  // the body that stood in for the assembly in the gap after it, if any
  const interimAfter = (a: Json) => {
    const b = (extra.interim ?? []).find((x) => x.after_assembly === a.id);
    if (!b) return {};
    const { verified: _v, checked_at: _c, after_assembly: _a, ...rest } = b;
    return { interim: rest };
  };
  const out: Json[] = [];
  for (const a of assemblies.map((e) => e.data).sort((x, y) => x.number - y.number)) {
    const day = a.elections[0]?.date ?? a.starts_on;
    const ids = a.elections.map((x: Json) => x.election_id).filter(Boolean);
    let rows: { party_id: string | null; name: string; appointed?: boolean }[];
    let seats = a.seats;
    let source = "terms";
    if (ids.length) {
      rows = ids.flatMap((id: string) => elected.get(id) ?? []).map((t: Json) => ({
        party_id: t.party_id,
        name: t.party_id ? nameOf(t.party_id) : t.party_name ?? "무소속",
      }));
    } else {
      source = "results";
      const table = (a.results ?? []).filter((x: Json) => !x.chamber || x.chamber === "민의원");
      seats = table.find((x: Json) => x.party_name === "합계")?.seats ?? a.seats;
      // Under the Yushin constitution (9대, 10대) a third of the seats were filled on the
      // president's list by the 통일주체국민회의, whose row in the results carries that body's
      // name. Those members sat as 유신정우회, so they show under it, tagged 대통령 추천.
      const indirect = new Set(a.elections.map((x: Json) => x.kind).filter(Boolean));
      rows = table.filter((x: Json) => x.party_name !== "합계" && x.seats).flatMap((x: Json) => {
        if (indirect.has(x.party_name) && x.party_name === "통일주체국민회의") {
          const p = byName("유신정우회", a.starts_on);
          return Array.from({ length: x.seats }, () => ({
            party_id: p?.id ?? null,
            name: "유신정우회",
            appointed: true,
          }));
        }
        const p = x.party_name === "무소속" ? undefined : byName(x.party_name, day);
        return Array.from(
          { length: x.seats },
          () => ({ party_id: p?.id ?? null, name: x.party_name }),
        );
      });
    }
    out.push({
      assembly: a.number,
      when: "election",
      date: day,
      starts_on: a.starts_on,
      ends_on: a.ends_on,
      seats,
      filled: rows.length,
      source,
      president: rulingOn(day)?.president ?? null,
      blocks: tally(rows, day),
      eras: eras(a.starts_on, a.ends_on ?? today),
      ...withSteps(a),
      ...interimAfter(a),
    });
  }
  const latest = affiliations.map((e) => e.data)
    .sort((a, b) => Number(b.id) - Number(a.id) || b.as_of.localeCompare(a.as_of))[0];
  const asm = latest && assemblies.find((e) => e.data.id === latest.id)?.data;
  if (latest && asm) {
    const rows = latest.members.map((m: Json) => ({
      party_id: m.party_id,
      name: m.party_id ? nameOf(m.party_id) : m.party_name,
    }));
    out.push({
      assembly: asm.number,
      when: "now",
      date: latest.as_of,
      starts_on: asm.starts_on,
      ends_on: asm.ends_on,
      seats: asm.seats,
      filled: rows.length,
      source: "affiliations",
      president: rulingOn(latest.as_of)?.president ?? null,
      blocks: tally(rows, latest.as_of),
      eras: eras(asm.starts_on, asm.ends_on ?? today),
      // today's members, each with the term they sit on and today's party
      members: latest.members.map((m: Json) => {
        const t = assemblyTerms(asm, termData).find((x) =>
          x.person_id === m.person_id && x.starts_on <= latest.as_of &&
          (x.ends_on === null || latest.as_of < x.ends_on)
        );
        const row = member(
          t ?? { person_id: m.person_id, starts_on: asm.starts_on, ends_on: null },
          [[latest.as_of, m.party_id]],
        );
        row[7] = [[latest.as_of, m.party_id]];
        return row;
      }),
    });
  }
  return out;
}

// How a term's seat reads on screen: 서울 종로구 국회의원, 종로구청장, 서울특별시장, 제16대 대통령.
export function officeTitle(o: Json): string {
  const name: string = o.name ?? "";
  switch (o.type) {
    case "assembly":
      return `${name} 국회의원`;
    case "local-head": {
      const tail = name.endsWith("구") ? "청장" : name.endsWith("군") ? "수" : "장";
      return `${o.sido ? o.sido + " " : ""}${name}${tail}`;
    }
    case "metro-head":
      return name.endsWith("도") ? `${name}지사` : `${name}장`;
    default:
      return name;
  }
}

async function copyDir(from: string, to: string) {
  await Deno.mkdir(to, { recursive: true });
  for await (const e of Deno.readDir(from)) {
    if (e.isDirectory) await copyDir(`${from}/${e.name}`, `${to}/${e.name}`);
    else await Deno.copyFile(`${from}/${e.name}`, `${to}/${e.name}`);
  }
}

if (import.meta.main) {
  const groups = await readData();
  const status = JSON.parse(await Deno.readTextFile("data/_verify/status.json"));
  const files = new Map([...build(groups), ...site(groups, status)]);
  // field notes for the homepage's record viewer
  files.set("site-data/reference.json", JSON.parse(await Deno.readTextFile("docs/reference.json")));
  await Deno.remove(OUT, { recursive: true }).catch(() => {});
  let bytes = 0;
  for (const [path, body] of files) {
    const text = new TextEncoder().encode(JSON.stringify(body) + "\n");
    await Deno.mkdir(`${OUT}/${path.split("/").slice(0, -1).join("/")}`, { recursive: true });
    await Deno.writeFile(`${OUT}/${path}`, text);
    bytes += text.length;
  }
  await copyDir("site", OUT);
  const src = await readSources();
  const docs = await writeDocs(OUT, groups, src);
  await Deno.writeTextFile(
    `${OUT}/openapi.json`,
    JSON.stringify(openapi(src, groups), null, 2) + "\n",
  );
  console.log(`${OUT}: ${files.size} files, ${(bytes / 1e6).toFixed(1)} MB, ${docs} docs files`);
}
