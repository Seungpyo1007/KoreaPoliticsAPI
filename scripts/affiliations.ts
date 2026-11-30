// Writes data/affiliations/<assembly>.json: the party each sitting member of the current
// assembly belongs to today, from the Assembly's member API (열린국회정보 국회의원 인적사항).
// Terms keep the party a member was elected under; this file follows mergers, defections and
// by-elections. Run it again whenever the seats change, then commit the result.
//
//   deno task affiliations          needs ASSEMBLY_API_KEY in .env

import type { Json } from "./checks.ts";
import { readData } from "./bundle.ts";

const API = "https://open.assembly.go.kr/portal/openapi/nwvrqwxyaytdsfvhu";
const SOURCE =
  "https://open.assembly.go.kr/portal/data/service/selectServicePage.do/OOWY4R001216HX11439";
const NO_PARTY = "무소속";

async function members(key: string): Promise<Json[]> {
  const rows: Json[] = [];
  for (let page = 1;; page++) {
    const url = `${API}?KEY=${key}&Type=json&pIndex=${page}&pSize=300`;
    // The API answers "Bad Request." to clients without a browser-like user agent.
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`member API answered ${res.status}`);
    const body = await res.json();
    const table = body.nwvrqwxyaytdsfvhu;
    if (!table) throw new Error(`member API: ${JSON.stringify(body.RESULT ?? body)}`);
    const total = table[0].head[0].list_total_count;
    rows.push(...table[1].row);
    if (rows.length >= total) return rows;
  }
}

// Which party record a name means on a day. Several parties have shared a name over the years,
// so the one whose period covers the day wins.
export function partyFor(name: string, day: string, parties: Json[]): string | null {
  if (name === NO_PARTY) return null;
  const named = parties.filter((p) => p.name === name);
  const live = named.filter((p) =>
    !p.period ||
    (p.period.starts_on <= day && (p.period.ends_on === null || day < p.period.ends_on))
  );
  if (live.length !== 1) {
    throw new Error(`party ${name} matches ${live.length} records on ${day}`);
  }
  return live[0].id;
}

if (import.meta.main) {
  const key = Deno.env.get("ASSEMBLY_API_KEY");
  if (!key) throw new Error("ASSEMBLY_API_KEY is not set");
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const groups = await readData();
  const data = (k: Parameters<typeof groups.get>[0]) => (groups.get(k) ?? []).map((e) => e.data);
  const current = data("assembly").filter((a) => a.ends_on === null);
  if (current.length !== 1) throw new Error(`${current.length} assemblies are open`);
  const asm = current[0];
  const byMona = new Map(
    data("person").filter((p) => p.external_ids?.assembly_mona_cd)
      .map((p) => [p.external_ids.assembly_mona_cd, p.id]),
  );
  const parties = data("party");
  const rows = await members(key);
  const list = rows.map((r) => {
    const person_id = byMona.get(r.MONA_CD);
    if (!person_id) throw new Error(`no person with assembly_mona_cd ${r.MONA_CD} (${r.HG_NM})`);
    return { person_id, party_id: partyFor(r.POLY_NM, today, parties), party_name: r.POLY_NM };
  }).sort((a, b) => a.person_id.localeCompare(b.person_id));
  const rec = {
    id: asm.id,
    as_of: today,
    members: list,
    source_urls: [SOURCE],
    verified: false,
    checked_at: today,
  };
  const path = `data/affiliations/${asm.id}.json`;
  await Deno.mkdir("data/affiliations", { recursive: true });
  await Deno.writeTextFile(path, JSON.stringify(rec, null, 2) + "\n");
  const count = new Map<string, number>();
  for (const m of list) count.set(m.party_name, (count.get(m.party_name) ?? 0) + 1);
  console.log(`${path}: ${list.length} members`);
  for (const [name, n] of [...count].sort((a, b) => b[1] - a[1])) console.log(`  ${name} ${n}`);
}
