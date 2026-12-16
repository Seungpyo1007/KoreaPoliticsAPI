// Writes data/party_changes/<assembly>.json: members and whole parties that changed party during
// an assembly, read from the 의석 변동 table of each assembly's Korean Wikipedia article.
// Only party moves are taken (A → B). Who sits when comes from the term records, so deaths,
// resignations and by-elections in the table are skipped. Each move is kept only when its member
// sits that day, its parties exist that day and it starts from the party the replay already has
// the member in; the rest are printed for checking by hand.
//
//   deno task party_changes          all assemblies
//   deno task party_changes 15 16    some of them

import type { Json } from "./checks.ts";
import { readData } from "./bundle.ts";
import { type Change, replay } from "./seats.ts";

const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const TITLE = (n: number) => n === 1 ? "대한민국 제헌 국회" : `대한민국 제${n}대 국회`;
const PAGE = (n: number) =>
  `https://ko.wikipedia.org/wiki/${encodeURIComponent(TITLE(n).replaceAll(" ", "_"))}`;

async function wikitext(n: number): Promise<string> {
  const url = `https://ko.wikipedia.org/w/index.php?title=${
    encodeURIComponent(TITLE(n))
  }&action=raw`;
  const res = await fetch(url, { headers: { "User-Agent": "KoreaPoliticsAPI/1.0 (data import)" } });
  if (!res.ok) throw new Error(`${TITLE(n)}: ${res.status}`);
  return await res.text();
}

// ---------- wikitable ----------

export function section(text: string): string | null {
  const m = /^==+\s*(?:의석 변동|당적 변동)[^=\n]*==+\s*$/m.exec(text);
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const end = /^==[^=]/m.exec(rest);
  return end ? rest.slice(0, end.index) : rest;
}

export function clean(cell: string): string {
  return cell
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replaceAll("&nbsp;", " ")
    .replaceAll("'''", "")
    .replaceAll("''", "")
    .trim();
}

type Cell = { text: string; rowspan: number; colspan: number };

function cellsOf(line: string): Cell[] {
  return line.slice(1).split(/\|\||!!/).map((p) => {
    const m = /^\s*((?:[a-z]+\s*=\s*"?[^|\["]*"?\s*)+)\|(?!\|)([\s\S]*)$/.exec(p);
    let text = p;
    const attrs: Record<string, string> = {};
    if (m && !m[1].includes("[[")) {
      for (const a of m[1].matchAll(/([a-z]+)\s*=\s*"?([^\s"]+)"?/g)) attrs[a[1]] = a[2];
      text = m[2];
    }
    const num = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : 1);
    return { text, rowspan: num(attrs.rowspan), colspan: num(attrs.colspan) };
  });
}

// Rows of the first table in the section with rowspan and colspan spread out.
export function rows(sec: string): string[][] {
  const raw: Cell[][] = [];
  let cur: Cell[] | null = null;
  for (const line of sec.split("\n").map((l) => l.trimEnd())) {
    if (line.startsWith("{|")) continue;
    if (line.startsWith("|}")) break;
    if (line.startsWith("|-")) {
      if (cur) raw.push(cur);
      cur = [];
    } else if (line.startsWith("!")) continue;
    else if (line.startsWith("|") && cur) cur.push(...cellsOf(line));
    else if (cur && cur.length) cur[cur.length - 1].text += "\n" + line;
  }
  if (cur) raw.push(cur);
  const grid: string[][] = [];
  const carry = new Map<number, { text: string; left: number }>();
  for (const r of raw.filter((r) => r.length)) {
    const row: string[] = [];
    const pending = [...r];
    let ci = 0;
    while (pending.length || carry.has(ci)) {
      const held = carry.get(ci);
      if (held) {
        row.push(held.text);
        if (held.left <= 1) carry.delete(ci);
        else carry.set(ci, { text: held.text, left: held.left - 1 });
        ci++;
        continue;
      }
      const c = pending.shift()!;
      for (let k = 0; k < c.colspan; k++) {
        row.push(c.text);
        if (c.rowspan > 1) carry.set(ci, { text: c.text, left: c.rowspan - 1 });
        ci++;
      }
    }
    grid.push(row);
  }
  return grid;
}

export function dateOf(s: string): string | null {
  const m = /(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/.exec(clean(s));
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
}

export interface Move {
  date: string;
  names: string[];
  from: string;
  to: string;
  reason: string;
}

// Party moves of a table: rows whose party cell reads "A → B" and whose name cell is not a
// succession ("A → B" between people).
export function moves(grid: string[][]): Move[] {
  const out: Move[] = [];
  let last: string | null = null;
  for (const row of grid) {
    if (row.length < 5) continue;
    const date: string | null = dateOf(row[0]) ?? last;
    last = date;
    const name = clean(row[1]);
    const aff = clean(row[2]).replaceAll("\n", " ");
    const m = /(.+?)\s*(?:→|->|⇒)\s*(.+)/.exec(aff);
    if (!date || !m || name.includes("→")) continue;
    out.push({
      date,
      names: name.split("\n").map((x) => x.trim()).filter(Boolean),
      from: m[1].trim().replace(/[\]\s]+$/, ""),
      to: m[2].trim().replace(/[\]\s]+$/, ""),
      reason: clean(row[4]).replace(/\s+/g, " "),
    });
  }
  return out;
}

// ---------- matching ----------

const dayBefore = (d: string) => new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10);

// The party record a name means on a day. Tables and party records often disagree on founding
// and merger dates by days or weeks, so when no dated record covers the day the dated record
// nearest to it (within 60 days) wins over an undated one of the same name.
export function partyByName(name: string, day: string, parties: Json[]): string | null | undefined {
  if (name === "무소속") return null;
  const same = parties.filter((p) => p.name === name);
  const dated = same.filter((p) => p.period);
  const covers = dated.filter((p) =>
    p.period.starts_on <= day && (p.period.ends_on === null || day < p.period.ends_on)
  );
  if (covers.length === 1) return covers[0].id;
  const gap = (p: Json) => {
    const t = Date.parse(day);
    const s = Date.parse(p.period.starts_on);
    const e = p.period.ends_on ? Date.parse(p.period.ends_on) : Infinity;
    return t < s ? s - t : t >= e ? t - e : 0;
  };
  const near = dated.filter((p) => gap(p) <= 60 * 864e5).sort((a, b) => gap(a) - gap(b));
  if (near.length) return near[0].id;
  const undated = same.filter((p) => !p.period);
  return undated.length === 1 ? undated[0].id : undefined;
}

if (import.meta.main) {
  const groups = await readData();
  const data = (k: Parameters<typeof groups.get>[0]) =>
    (groups.get(k) ?? []).map((e) => e.data).filter((d) => d.withdrawn !== true);
  const parties = data("party");
  const terms = data("term");
  const names = new Map(data("person").map((p) => [p.id, p.name]));
  const partyNames = new Map(parties.map((p) => [p.id, p.name]));
  const wanted = Deno.args.length ? Deno.args.map(Number) : data("assembly").map((a) => a.number);
  let kept = 0, dropped = 0;
  for (const asm of data("assembly").sort((a, b) => a.number - b.number)) {
    if (!wanted.includes(asm.number)) continue;
    const sec = section(await wikitext(asm.number));
    const found = sec ? moves(rows(sec)) : [];
    const mine = terms.filter((t) =>
      String(t.office).startsWith("assembly/") && t.starts_on >= asm.starts_on &&
      (asm.ends_on === null || t.starts_on < asm.ends_on)
    );
    const rejected: string[] = [];
    let list: (Change & { reason: string; from_name: string; to_name: string })[] = [];
    const first = asm.starts_on;
    for (
      const m of found.flatMap((m) =>
        // "신한국당·민주당 → 한나라당": a merger of several parties at once
        !m.names.length && /[·,]/.test(m.from)
          ? m.from.split(/[·,]/).map((f) => ({ ...m, from: f.trim() }))
          : [m]
      )
    ) {
      const from = partyByName(m.from, dayBefore(m.date), parties);
      const to = partyByName(m.to, m.date, parties);
      const why = (s: string) =>
        rejected.push(`${m.date} ${m.names.join(",") || "(정당)"} ${m.from} → ${m.to}: ${s}`);
      if (asm.ends_on !== null && m.date >= asm.ends_on) {
        why("국회 임기가 끝난 뒤");
        continue;
      }
      if (from === undefined || to === undefined) {
        why(`정당 기록 없음 (${from === undefined ? m.from : m.to})`);
        continue;
      }
      if (from === to) {
        why("같은 정당 기록으로 옮김");
        continue;
      }
      if (!m.names.length) {
        list.push({
          date: m.date,
          person_id: null,
          from_party_id: from,
          to_party_id: to,
          from_name: m.from,
          to_name: m.to,
          reason: m.reason,
        });
        continue;
      }
      for (const nm of m.names) {
        const day = m.date < first ? first : m.date;
        const ids = [
          ...new Set(
            mine.filter((t) =>
              names.get(t.person_id) === nm && t.starts_on <= day &&
              (t.ends_on === null || day <= t.ends_on)
            ).map((t) => t.person_id),
          ),
        ];
        if (ids.length !== 1) {
          why(`${nm}: 그날 의원 ${ids.length}명`);
          continue;
        }
        list.push({
          date: m.date,
          person_id: ids[0],
          from_party_id: from,
          to_party_id: to,
          from_name: m.from,
          to_name: m.to,
          reason: m.reason,
        });
      }
    }
    list.sort((a, b) => a.date.localeCompare(b.date));
    // drop moves the replay cannot follow, one at a time from the earliest, until it runs clean
    for (;;) {
      const r = replay(asm, terms, list);
      if (!r.problems.length) break;
      const p = r.problems[0];
      const c = list[p.index];
      // the member is in a party of the same name under another record (renamed, refounded):
      // follow the replay's record instead of dropping the move
      const m = /is in (\S+) on/.exec(p.message);
      if (
        c.person_id && m && m[1] !== "무소속" && partyNames.get(m[1]) === c.from_name &&
        c.from_party_id !== m[1]
      ) {
        c.from_party_id = m[1];
        continue;
      }
      if (!c.person_id && /no sitting member/.test(p.message)) {
        const held = new Set([...r.partyOn(c.date).values()]);
        const alt = [...held].find((id) =>
          id && partyNames.get(id) === c.from_name && id !== c.from_party_id
        );
        if (alt) {
          c.from_party_id = alt;
          continue;
        }
      }
      rejected.push(
        `${c.date} ${c.person_id ?? "(정당)"} ${c.from_name} → ${c.to_name}: ${p.message}`,
      );
      list = list.filter((_, i) => i !== p.index);
    }
    kept += list.length;
    dropped += rejected.length;
    console.log(`${asm.number}대: ${list.length} kept, ${rejected.length} left out`);
    for (const r of rejected) console.log(`  ${r}`);
    const path = `data/party_changes/${asm.id}.json`;
    if (!list.length) {
      await Deno.remove(path).catch(() => {});
      continue;
    }
    const rec = {
      id: asm.id,
      changes: list.map((c) => ({
        date: c.date,
        person_id: c.person_id,
        from_party_id: c.from_party_id,
        to_party_id: c.to_party_id,
        from_name: c.from_name,
        to_name: c.to_name,
        reason: c.reason,
      })),
      source_urls: [PAGE(asm.number)],
      verified: false,
      checked_at: today,
    };
    await Deno.mkdir("data/party_changes", { recursive: true });
    await Deno.writeTextFile(path, JSON.stringify(rec, null, 2) + "\n");
  }
  console.log(`total: ${kept} kept, ${dropped} left out`);
}
