// Builds the docs site under /docs/: pages from docs/*.md, one reference page per API type
// generated from schema/ plus the descriptions in docs/reference.json, and a search index.
// Laid out like a Docusaurus docs page. Assets live in site/docs/assets/.
import { Marked, type Tokens } from "marked";
import type { Json, Kind } from "./checks.ts";
import { type Entry, NAMES, records } from "./bundle.ts";

const REPO = "https://github.com/Seungpyo1007/KoreaPoliticsAPI";
const BASE = "https://koreapoliticsapi.vercel.app";

export interface Sources {
  pages: Record<string, string>; // slug -> markdown
  sidebar: { label: string; items: string[] }[];
  reference: Json;
  schemas: Record<string, Json>; // file name without .json -> schema
  status: Json; // data/_verify/status.json
}

export async function readSources(): Promise<Sources> {
  const pages: Record<string, string> = {};
  const schemas: Record<string, Json> = {};
  for await (const e of Deno.readDir("docs")) {
    if (e.name.endsWith(".md")) {
      pages[e.name.slice(0, -3)] = await Deno.readTextFile(`docs/${e.name}`);
    }
  }
  for await (const e of Deno.readDir("schema")) {
    schemas[e.name.slice(0, -5)] = JSON.parse(await Deno.readTextFile(`schema/${e.name}`));
  }
  return {
    pages,
    sidebar: JSON.parse(await Deno.readTextFile("docs/sidebar.json")),
    reference: JSON.parse(await Deno.readTextFile("docs/reference.json")),
    schemas,
    status: JSON.parse(await Deno.readTextFile("data/_verify/status.json")),
  };
}

const esc = (s: string) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );

export function slugify(text: string, seen: Map<string, number>): string {
  const base = text.toLowerCase().trim().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-") || "section";
  const n = seen.get(base) ?? 0;
  seen.set(base, n + 1);
  return n ? `${base}-${n}` : base;
}

// A little colour for JSON and shell snippets; anything else is printed as is.
export function highlight(code: string, lang: string): string {
  if (lang === "json") {
    return code.replace(
      /("(?:\\.|[^"\\])*")(\s*:)?|(-?\b\d+(?:\.\d+)?\b)|\b(true|false|null)\b|([^"\d]+?(?=["\d]|\btrue\b|\bfalse\b|\bnull\b|$))/gs,
      (m, str, colon, num, lit) => {
        if (str) {
          return `<span class="${colon ? "tk-key" : "tk-str"}">${esc(str)}</span>${colon ?? ""}`;
        }
        if (num) return `<span class="tk-num">${num}</span>`;
        if (lit) return `<span class="tk-num">${lit}</span>`;
        return esc(m);
      },
    );
  }
  if (["bash", "sh", "js", "python"].includes(lang)) {
    return code.split("\n").map((line) => {
      const c = line.search(lang === "js" ? /(^|\s)\/\// : /(^|\s)#/);
      const body = c >= 0 ? line.slice(0, c) : line;
      const tail = c >= 0 ? `<span class="tk-com">${esc(line.slice(c))}</span>` : "";
      return body.split(/("(?:\\.|[^"\\])*")/).map((p, i) =>
        i % 2 ? `<span class="tk-str">${esc(p)}</span>` : esc(p)
      )
        .join("") + tail;
    }).join("\n");
  }
  return esc(code);
}

const COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" ' +
  'd="M19 21H8V7h11m0-2H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2m-3-4H4a2 2 0 0 0-2 2v14h2V3h12V1z"/></svg>';

function codeBlock(code: string, lang: string) {
  return `<div class="codeblock">${lang ? `<span class="lang">${esc(lang)}</span>` : ""}` +
    `<button class="copy" type="button" aria-label="코드 복사">${COPY}</button>` +
    `<pre><code>${highlight(code, lang)}</code></pre></div>`;
}

interface Toc {
  depth: number;
  id: string;
  text: string;
}

const ADMONITION: Record<string, string> = { tip: "팁", note: "참고", caution: "주의" };

// Renders one markdown page. Collects h2/h3 for the "on this page" column.
export function renderMarkdown(md: string) {
  const toc: Toc[] = [];
  const seen = new Map<string, number>();
  let title = "";
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading(
        this: { parser: { parseInline: (t: Tokens.Generic[]) => string } },
        t: Tokens.Heading,
      ) {
        const inner = this.parser.parseInline(t.tokens);
        if (t.depth === 1) {
          title = t.text;
          return `<h1>${inner}</h1>\n`;
        }
        const id = slugify(t.text, seen);
        if (t.depth <= 3) toc.push({ depth: t.depth, id, text: t.text.replace(/`/g, "") });
        return `<h${t.depth} id="${esc(id)}">${inner}<a class="anchor" href="#${
          esc(id)
        }" aria-label="이 제목으로 바로 가는 링크">#</a></h${t.depth}>\n`;
      },
      code(t: Tokens.Code) {
        return codeBlock(t.text, (t.lang ?? "").trim());
      },
    },
  });
  const blocks: string[] = [];
  const body = md.replace(/^---\n[\s\S]*?\n---\n/, "").replace(
    /^:::(tip|note|caution)[ \t]*\n([\s\S]*?)\n:::[ \t]*$/gm,
    (_m, kind: string, inner: string) => {
      blocks.push(
        `<div class="admonition ${kind}"><p class="adm-title">${ADMONITION[kind]}</p>${new Marked({
          gfm: true,
        }).parse(inner) as string}</div>`,
      );
      return `\n<!--adm-${blocks.length - 1}-->\n`;
    },
  );
  const html = (marked.parse(body) as string).replace(/<!--adm-(\d+)-->/g, (_m, i) => blocks[+i]);
  const front = md.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";
  const navTitle = front.match(/^title:\s*(.+)$/m)?.[1].trim() ?? title;
  return { html, toc, title: title || navTitle, navTitle };
}

// ---- reference pages, generated from the JSON Schemas ----

type Node = Record<string, Json>;

function deref(schemas: Record<string, Json>, file: string, node: Node): [string, Node] {
  if (typeof node.$ref !== "string") return [file, node];
  const [target, pointer] = node.$ref.split("#");
  const f = target ? target.replace(/\.json$/, "") : file;
  let n: Json = schemas[f];
  for (const p of pointer.split("/").filter(Boolean)) n = n[p];
  return deref(schemas, f, n);
}

const REF_LABEL: Record<string, string> = {
  "common.json#/$defs/date": "date",
  "common.json#/$defs/checked_at": "date",
  "common.json#/$defs/url": "url",
  "common.json#/$defs/source_urls": "url[]",
  "common.json#/$defs/id": "id",
  "common.json#/$defs/office_ref": "office id",
  "common.json#/$defs/election_id": "election id",
  "person.json#/properties/id": "person id",
};

function typeLabel(schemas: Record<string, Json>, file: string, node: Node): string {
  if (typeof node.$ref === "string" && REF_LABEL[node.$ref]) return REF_LABEL[node.$ref];
  const [f, n] = deref(schemas, file, node);
  if (n.oneOf) {
    return [...new Set((n.oneOf as Node[]).map((o) => typeLabel(schemas, f, o)))].join(" | ");
  }
  if (n.enum) return "enum";
  if (n.type === "array") {
    const [, item] = deref(schemas, f, n.items ?? {});
    return item.properties ? "object[]" : `${typeLabel(schemas, f, n.items ?? {})}[]`;
  }
  return n.type ? String(n.type) : "any";
}

export interface FieldRow {
  path: string;
  depth: number;
  type: string;
  required: boolean;
  values: string[];
}

export function fieldRows(schemas: Record<string, Json>, file: string): FieldRow[] {
  const rows: FieldRow[] = [];
  const walk = (f: string, obj: Node, prefix: string, depth: number) => {
    const req = new Set((obj.required as string[]) ?? []);
    for (const [name, raw] of Object.entries((obj.properties ?? {}) as Record<string, Node>)) {
      const [rf, node] = deref(schemas, f, raw);
      const alts = node.oneOf
        ? (node.oneOf as Node[]).map((o) => deref(schemas, rf, o)[1])
        : [node];
      const values = alts.flatMap((a) => (a.enum as string[]) ?? []);
      const path = prefix + name;
      rows.push({ path, depth, type: typeLabel(schemas, f, raw), required: req.has(name), values });
      for (const a of alts) {
        if (a.type === "object" && a.properties) walk(rf, a, `${path}.`, depth + 1);
        if (a.type === "array") {
          const [itf, item] = deref(schemas, rf, a.items ?? {});
          if (item.properties) walk(itf, item, `${path}[].`, depth + 1);
        }
      }
    }
  };
  walk(file, schemas[file], "", 0);
  return rows;
}

// Meaning of one enum value, from the values map in docs/reference.json.
export function valueText(
  reference: Json,
  name: string,
  path: string,
  value: string,
): string | undefined {
  return reference.types[name]?.values?.[path]?.[value];
}

export function describe(reference: Json, name: string, path: string): string | undefined {
  return reference.types[name]?.fields?.[path] ??
    (path.includes(".") ? undefined : reference.common[path]);
}

// Shortens long arrays so the example stays readable.
function trim(v: Json): Json {
  if (Array.isArray(v)) return v.slice(0, 3).map(trim);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trim(x)]));
  }
  return v;
}

function referencePage(src: Sources, groups: Map<Kind, Entry[]>, name: string) {
  const t = src.reference.types[name];
  const kind = t.kind as Kind;
  const count = records(kind, groups.get(kind) ?? []).length;
  const toc: Toc[] = [];
  const seen = new Map<string, number>();
  const h2 = (text: string) => {
    const id = slugify(text, seen);
    toc.push({ depth: 2, id, text });
    return `<h2 id="${esc(id)}">${esc(text)}<a class="anchor" href="#${
      esc(id)
    }" aria-label="이 제목으로 바로 가는 링크">#</a></h2>`;
  };
  const link = (path: string) =>
    `<a href="${BASE}${path}" target="_blank" rel="noopener">열어 보기</a>`;
  let html = `<h1>${esc(t.title)} <code>${esc(name)}</code></h1><p>${esc(t.summary)}</p>`;
  html += h2("주소");
  html +=
    `<div class="endpoints"><div class="ep-head">레코드 <span class="count">${
      count.toLocaleString("en-US")
    }건</span></div>` +
    `<div class="endpoint"><span class="method">GET</span><span class="path">/v1/${name}</span>${
      link(`/v1/${name}`)
    }</div>` +
    (t.example
      ? `<div class="endpoint"><span class="method">GET</span><span class="path">/v1/${name}/{id}</span>${
        link(`/v1/${name}/${t.example}`)
      }</div>`
      : "") +
    `</div>`;
  if (t.example) html += `<p>예: <code>/v1/${esc(name)}/${esc(t.example)}</code></p>`;
  else html += `<p>레코드가 하나뿐이라 목록 주소만 있습니다.</p>`;

  html += h2("필드");
  const rows = fieldRows(src.schemas, kind);
  html +=
    `<table class="fields"><thead><tr><th>필드</th><th>타입</th><th></th><th>설명</th></tr></thead><tbody>` +
    rows.map((r) => {
      const d = esc(describe(src.reference, name, r.path) ?? "").replace(
        /`([^`]+)`/g,
        "<code>$1</code>",
      );
      const vals = r.values.length
        ? ` <span class="enum">${r.values.map((v) => `<code>${esc(v)}</code>`).join("")}</span>`
        : "";
      return `<tr${r.depth ? ` class="nest"` : ""}><td><code>${
        esc(r.path)
      }</code></td><td class="type">${esc(r.type)}</td><td class="req">${
        r.required ? "필수" : ""
      }</td><td>${d}${vals}</td></tr>`;
    }).join("") + `</tbody></table>`;
  html +=
    `<p>필수가 아닌 필드는 값이 없으면 아예 빠집니다. 필수인데 출처에서 확인하지 못한 값은 <code>null</code>입니다.</p>`;

  const enums = rows.filter((r) => r.values.length);
  if (enums.length) {
    html += h2("값");
    for (const r of enums) {
      html += `<p><code>${esc(r.path)}</code>에 들어가는 값입니다.</p>` +
        `<table><thead><tr><th>값</th><th>뜻</th></tr></thead><tbody>` +
        r.values.map((v) =>
          `<tr><td><code>${esc(v)}</code></td><td>${
            esc(valueText(src.reference, name, r.path, v) ?? "")
          }</td></tr>`
        ).join("") + `</tbody></table>`;
    }
  }

  const entries = groups.get(kind) ?? [];
  const sample = t.example
    ? entries.find((e) => e.parts.join("/") === t.example)?.data
    : entries[0]?.data;
  if (sample) {
    html += h2("예시");
    html += codeBlock(JSON.stringify(trim(sample), null, 2), "json");
    html += `<p>긴 배열은 앞의 3개만 보여 줍니다.</p>`;
  }
  return { html, toc, title: `${t.title} ${name}`, navTitle: t.title };
}

function referenceIndex(src: Sources, groups: Map<Kind, Entry[]>) {
  const cards = Object.entries(src.reference.types as Record<string, Json>).map(([name, t]) => {
    const n = records(t.kind as Kind, groups.get(t.kind as Kind) ?? []).length;
    return `<a class="card" href="/docs/reference/${name}"><b>${
      esc(t.title)
    }</b><code>/v1/${name}</code><span>${n.toLocaleString("en-US")}건</span></a>`;
  }).join("");
  return {
    html: `<h1>타입별 레퍼런스</h1><p>API 타입마다 주소, 필드, 실제 레코드 예시를 정리했습니다. ` +
      `필드 표는 저장소의 <code>schema/</code>에서 바로 만들어서 검증기와 항상 같습니다.</p><div class="cards">${cards}</div>`,
    toc: [] as Toc[],
    title: "타입별 레퍼런스",
    navTitle: "타입별 레퍼런스",
  };
}

// ---- pages built from data: id codes and coverage ----

function sections() {
  const toc: Toc[] = [];
  const seen = new Map<string, number>();
  const h2 = (text: string) => {
    const id = slugify(text, seen);
    toc.push({ depth: 2, id, text });
    return `<h2 id="${esc(id)}">${esc(text)}<a class="anchor" href="#${
      esc(id)
    }" aria-label="이 제목으로 바로 가는 링크">#</a></h2>`;
  };
  return { toc, h2 };
}

const n = (x: number) => x.toLocaleString("en-US");
const table = (head: string[], rows: string[][]) =>
  `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${
    rows.map((r) =>
      `<tr>${
        r.map((c) => `<td${/^[\d,]+$/.test(c) ? ' class="num"' : ""}>${c}</td>`).join("")
      }</tr>`
    ).join("")
  }</tbody></table>`;

// Notes that only restate the common rule are left out of the tables.
const ROUTINE = /^제9회 전국동시지방선거\(\d+\) 기준\. id는 법정동코드 앞 \d자리$/;

const ID_RULE: Record<string, string> = {
  assembly: "아래 국회의원 선거구 참고",
  speaker: "대수. 예: <code>22</code>",
  "deputy-speaker": "대수. 예: <code>22</code>",
  president: "대수. 예: <code>21</code>",
  "prime-minister": "<code>1</code> 하나",
  "metro-head": "법정동코드 앞 2자리. 예: <code>11</code> 서울특별시",
  "local-head": "법정동코드 앞 5자리. 예: <code>11110</code> 종로구",
};

export function codesPage(src: Sources, groups: Map<Kind, Entry[]>) {
  const { toc, h2 } = sections();
  const offices = records("office", groups.get("office") ?? []);
  const by = (type: string) =>
    offices.filter((o) => o.type === type).sort((a, b) =>
      a.id.localeCompare(b.id, "en", { numeric: true })
    );
  const types = src.reference.types.offices.values.type as Record<string, string>;
  let html = `<h1>자리 코드표</h1><p>자리(office) id가 무엇을 뜻하는지 정리했습니다. ` +
    `임기의 <code>office</code> 값은 <code>&lt;자리 종류&gt;/&lt;id&gt;</code> 모양이고, ` +
    `그대로 <code>/v1/offices/</code> 뒤에 붙이면 자리 레코드가 나옵니다. ` +
    `이 페이지의 표와 개수는 데이터에서 바로 만듭니다.</p>`;

  html += h2("자리 종류");
  html += table(
    ["종류", "뜻", "id 규칙", "개수"],
    Object.entries(types).map(([t, meaning]) => [
      `<code>${t}</code>`,
      esc(meaning),
      ID_RULE[t] ?? "",
      n(by(t).length),
    ]),
  );

  html += h2("국회의원 선거구");
  const asm = by("assembly");
  const nec = asm.filter((o) => o.id.startsWith("nec-"));
  const list = asm.filter((o) => /^(jeonguk|proportional)-\d+$/.test(o.id));
  const named = asm.filter((o) => !nec.includes(o) && !list.includes(o));
  html += `<p>선거구 id는 세 가지 모양입니다.</p>` + table(["모양", "뜻", "개수"], [
    [
      "<code>nec-xxxxxxxx</code>",
      "22대 지역구. 선관위 선거구 코드에서 만든 id입니다. 예: <code>nec-69f9f6bd</code> 경기 화성시병",
      n(nec.length),
    ],
    [
      "<code>&lt;시·도&gt;-&lt;선거구&gt;-&lt;대수&gt;</code>",
      "21대까지 지역구. 시·도와 선거구 이름을 로마자로 쓰고 대수를 붙입니다. 예: <code>seoul-gwanakgueul-20</code> 20대 서울 관악구을",
      n(named.length),
    ],
    [
      "<code>jeonguk-&lt;대수&gt;</code>, <code>proportional-&lt;대수&gt;</code>",
      "전국구(6~15대)와 비례대표(16대부터). 대수마다 자리 하나에 의원 여럿이 임기로 들어갑니다",
      n(list.length),
    ],
  ]);
  const perAssembly = new Map<number, number>();
  for (const o of named) {
    const k = Number(o.id.match(/-(\d+)$/)?.[1]);
    perAssembly.set(k, (perAssembly.get(k) ?? 0) + 1);
  }
  perAssembly.set(22, (perAssembly.get(22) ?? 0) + nec.length);
  html += `<p>대수별 지역구 자리 수입니다. 같은 이름의 선거구라도 대수가 다르면 다른 자리입니다. ` +
    `전체 목록은 <a href="${BASE}/v1/offices">/v1/offices</a>에 있습니다.</p>` +
    table(
      ["대수", "지역구 자리"],
      [...perAssembly].sort((a, b) => a[0] - b[0]).map(([k, v]) => [`${k}대`, n(v)]),
    );

  html += h2("시·도");
  html += table(
    ["id", "이름", "비고"],
    by("metro-head").map((o) => [
      `<code>${esc(o.id)}</code>`,
      esc(o.name),
      ROUTINE.test(o.note ?? "") ? "" : esc(o.note ?? ""),
    ]),
  );

  html += h2("구·시·군");
  html += `<p>시·도별로 접어 두었습니다. 통합되거나 없어진 곳은 옛 코드로 자리를 따로 둡니다.</p>`;
  const local = by("local-head");
  const sidos = [...new Set(local.map((o) => o.sido ?? "기타"))];
  for (const sido of sidos) {
    const rows = local.filter((o) => (o.sido ?? "기타") === sido);
    html +=
      `<details class="codes"><summary>${
        esc(sido)
      } <span class="muted">${rows.length}</span></summary>` +
      table(
        ["id", "이름", "비고"],
        rows.map((o) => [
          `<code>${esc(o.id)}</code>`,
          esc(o.name),
          ROUTINE.test(o.note ?? "") ? "" : esc(o.note ?? ""),
        ]),
      ) + `</details>`;
  }
  return { html, toc, title: "자리 코드표", navTitle: "자리 코드표" };
}

export function coveragePage(src: Sources, groups: Map<Kind, Entry[]>) {
  const { toc, h2 } = sections();
  const live = (k: Kind) => records(k, groups.get(k) ?? []);
  const range = (xs: number[]) =>
    xs.length
      ? (Math.min(...xs) === Math.max(...xs)
        ? `${Math.min(...xs)}대`
        : `${Math.min(...xs)}~${Math.max(...xs)}대`)
      : "";
  const types = src.reference.types as Record<string, Json>;
  const officeTypes = types.offices.values.type as Record<string, string>;
  let html =
    `<h1>데이터 범위</h1><p>타입마다 레코드가 몇 건이고 언제부터 언제까지 들어 있는지 정리했습니다. ` +
    `숫자는 이 문서를 만들 때의 데이터에서 바로 셉니다.</p>`;

  html += h2("타입별 개수");
  html += table(
    ["타입", "레코드", "green", "yellow"],
    Object.entries(types).map(([name, t]) => {
      const st = src.status[t.kind] ?? {};
      return [
        `<a href="/docs/reference/${name}">${esc(t.title)}</a> <code>${name}</code>`,
        n(live(t.kind).length),
        st.green === undefined ? "" : n(st.green),
        st.yellow === undefined ? "" : n(st.yellow),
      ];
    }),
  );
  html += `<p>green, yellow는 <a href="/docs/sources">출처와 검증</a> 기준입니다. ` +
    `원본 레코드 단위라 API 레코드 수와 조금 다를 수 있습니다.</p>`;

  html += h2("임기");
  const terms = live("term");
  html += table(
    ["자리 종류", "임기", "첫 시작일", "마지막 시작일"],
    Object.entries(officeTypes).map(([t, meaning]) => {
      const ts = terms.filter((x) => x.office.split("/")[0] === t).map((x) => x.starts_on).sort();
      return [
        `${esc(meaning.split(".")[0])} <code>${t}</code>`,
        n(ts.length),
        ts[0] ?? "",
        ts.at(-1) ?? "",
      ];
    }),
  );
  const asm = live("assembly").map((a) => a.number);
  html += `<p>국회는 ${range(asm)} ${asm.length}개가 있습니다.</p>`;

  html += h2("국회의원 활동");
  const nested = (k: Kind, key: string) => live(k).flatMap((r) => r[key] ?? []);
  const rows: [string, Json[]][] = [
    ["위원회 경력 <code>committees</code>", nested("committee", "memberships")],
    ["겸직 <code>outside_posts</code>", nested("outside_post", "posts")],
    ["국외활동 <code>overseas_trips</code>", nested("overseas_trip", "trips")],
    ["연구단체 <code>research_groups</code>", live("research_group")],
  ];
  html += table(
    ["자료", "건수", "대수"],
    rows.map(([label, xs]) => [label, n(xs.length), range(xs.map((x) => x.assembly))]),
  );

  html += h2("공약");
  const pledges = groups.get("pledge") ?? [];
  const byElection = new Map<string, Map<string, number>>();
  for (const e of pledges) {
    if (e.data.withdrawn === true) continue;
    const [election, type] = e.parts;
    const m = byElection.get(election) ?? new Map<string, number>();
    m.set(type, (m.get(type) ?? 0) + 1);
    byElection.set(election, m);
  }
  html += table(
    ["선거일", "자리", "당선인"],
    [...byElection].sort().flatMap(([election, m]) =>
      [...m].map(([type, count]) => [
        `${election.slice(0, 4)}-${election.slice(4, 6)}-${election.slice(6, 8)}`,
        esc((officeTypes[type] ?? type).split(".")[0]),
        n(count),
      ])
    ),
  );
  html += `<p>공약은 선거공보의 제목만 있습니다.</p>`;

  html += h2("사진");
  const photos = live("photo");
  const people = live("person").length;
  const lic = types.photos.values.license as Record<string, string>;
  html += table(
    ["라이선스", "건수"],
    Object.keys(lic).map((
      l,
    ) => [`<code>${l}</code>`, n(photos.filter((p) => p.license === l).length)]),
  );
  html += `<p>사람 ${n(people)}명 중 ${n(photos.length)}명(${
    Math.round(photos.length / people * 100)
  }%)이 사진 레코드를 갖고 있습니다.</p>`;
  return { html, toc, title: "데이터 범위", navTitle: "데이터 범위" };
}

const GENERATED: Record<string, typeof codesPage> = { codes: codesPage, coverage: coveragePage };

// ---- layout ----

interface Page {
  slug: string;
  html: string;
  toc: Toc[];
  title: string;
  navTitle: string;
  group: string;
  parent?: { slug: string; title: string };
  edit: string;
}

const ICON = {
  menu:
    '<svg viewBox="0 0 30 30" aria-hidden="true"><path stroke="currentColor" stroke-linecap="round" stroke-width="2" d="M4 7h22M4 15h22M4 23h22"/></svg>',
  search:
    '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M14.4 14.4 19 19M16 8.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"/></svg>',
  theme:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm0-2V4a8 8 0 1 0 0 16Z"/></svg>',
  home:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 19v-5h4v5c0 .55.45 1 1 1h3c.55 0 1-.45 1-1v-7h1.7c.46 0 .68-.57.33-.87L12.67 3.6a1 1 0 0 0-1.34 0l-8.36 7.53c-.34.3-.13.87.33.87H5v7c0 .55.45 1 1 1h3c.55 0 1-.45 1-1Z"/></svg>',
  edit:
    '<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="currentColor" d="M34.5 11.7l-3 3.1-6.3-6.3 3.1-3q.5-.5 1.2-.5t1.1.5l3.9 3.9q.5.4.5 1.1t-.5 1.2zm-29.5 17.1l18.4-18.5 6.3 6.3-18.4 18.4h-6.3v-6.2z"/></svg>',
};

function tocList(toc: Toc[]) {
  if (!toc.length) return "";
  let out = "<ul>";
  let open = false;
  for (const [i, t] of toc.entries()) {
    if (t.depth === 3 && !open) {
      out = out.replace(/<\/li>$/, "") + "<ul>";
      open = true;
    } else if (t.depth === 2 && open) {
      out += "</ul></li>";
      open = false;
    }
    out += `<li><a href="#${esc(t.id)}">${esc(t.text)}</a>${
      toc[i + 1]?.depth === 3 && t.depth === 2 ? "" : "</li>"
    }`;
  }
  return out + (open ? "</ul></li>" : "") + "</ul>";
}

function sidebarHtml(src: Sources, pages: Map<string, Page>, current: string) {
  const item = (slug: string) => {
    if (slug === "reference") {
      const kids = Object.keys(src.reference.types);
      const inside = current === "reference" || current.startsWith("reference/");
      return `<li><button class="cat" type="button" aria-expanded="${inside}">타입별 레퍼런스</button><ul class="menu">` +
        [
          `<li><a href="/docs/reference"${
            current === "reference" ? ' class="active" aria-current="page"' : ""
          }>전체 보기</a></li>`,
          ...kids.map((k) =>
            `<li><a href="/docs/reference/${k}"${
              current === `reference/${k}` ? ' class="active" aria-current="page"' : ""
            }>${esc(src.reference.types[k].title)}</a></li>`
          ),
        ].join("") + `</ul></li>`;
    }
    const p = pages.get(slug)!;
    return `<li><a href="/docs/${slug}"${
      slug === current ? ' class="active" aria-current="page"' : ""
    }>${esc(p.navTitle)}</a></li>`;
  };
  return `<ul class="menu">` + src.sidebar.map((g) => {
    const inside = g.items.some((s) =>
      s === current || (s === "reference" && current.startsWith("reference"))
    );
    return `<li><button class="cat" type="button" aria-expanded="${
      inside || g === src.sidebar[0]
    }">${esc(g.label)}</button>` +
      `<ul class="menu">${g.items.map(item).join("")}</ul></li>`;
  }).join("") + `</ul>`;
}

function layout(src: Sources, pages: Map<string, Page>, order: string[], p: Page) {
  const i = order.indexOf(p.slug);
  const prev = i > 0 ? pages.get(order[i - 1]) : undefined;
  const next = pages.get(order[i + 1]);
  const crumbs =
    `<nav aria-label="경로"><ol class="crumbs"><li><a class="home" href="/" aria-label="홈">${ICON.home}</a></li>` +
    `<li><span>${esc(p.group)}</span></li>` +
    (p.parent ? `<li><a href="/docs/${p.parent.slug}">${esc(p.parent.title)}</a></li>` : "") +
    `<li><span class="here" aria-current="page">${esc(p.navTitle)}</span></li></ol></nav>`;
  const toc = tocList(p.toc);
  const desc = p.html.match(/<p>([\s\S]*?)<\/p>/)?.[1].replace(/<[^>]+>/g, "").slice(0, 150) ?? "";
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title.replace(/`/g, ""))} | KoreaPoliticsAPI 문서</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="/logo.png">
<link rel="stylesheet" href="/docs/assets/docs.css">
<script>try{const t=localStorage.getItem("kpa-docs-theme");if(t)document.documentElement.dataset.theme=t}catch{}</script>
</head>
<body>
<a class="sr" href="#content">본문으로 건너뛰기</a>
<header class="navbar">
  <button class="icon-btn menu-btn" id="menu" type="button" aria-label="메뉴" aria-expanded="false">${ICON.menu}</button>
  <a class="brand" href="/docs/intro"><img src="/logo.png" alt="">KoreaPoliticsAPI</a>
  <a class="nav-link active" href="/docs/intro">문서</a>
  <a class="nav-link" href="/">홈</a>
  <div class="nav-right">
    <a class="nav-link ext" href="${REPO}" target="_blank" rel="noopener">GitHub</a>
    <button class="search-btn" id="search" type="button" aria-label="문서 검색">${ICON.search}<span class="label">검색</span><span class="kbd"><kbd>⌘</kbd><kbd>K</kbd></span></button>
    <button class="icon-btn" id="theme" type="button" aria-label="테마">${ICON.theme}</button>
  </div>
</header>
<div class="wrap">
  <aside class="sidebar" aria-label="문서 목차">${sidebarHtml(src, pages, p.slug)}</aside>
  <div class="scrim"></div>
  <main class="main" id="content">
    <div class="doc">
      <article class="article">
        ${crumbs}
        ${
    toc
      ? `<details class="toc-mobile"><summary>이 페이지에서</summary><nav class="toc">${toc}</nav></details>`
      : ""
  }
        <div class="markdown">${p.html}</div>
        <a class="edit" href="${
    esc(p.edit)
  }" target="_blank" rel="noopener">${ICON.edit}이 페이지 고치기</a>
        <nav class="pager" aria-label="문서 페이지">
          ${
    prev
      ? `<a class="prev" href="/docs/${prev.slug}"><small>이전</small><b>${
        esc(prev.navTitle)
      }</b></a>`
      : ""
  }
          ${
    next
      ? `<a class="next" href="/docs/${next.slug}"><small>다음</small><b>${
        esc(next.navTitle)
      }</b></a>`
      : ""
  }
        </nav>
      </article>
      ${toc ? `<nav class="toc side" aria-label="이 페이지에서">${toc}</nav>` : ""}
    </div>
  </main>
</div>
<footer class="footer">
  <div class="cols">
    <div><h4>문서</h4><ul><li><a href="/docs/intro">소개</a></li><li><a href="/docs/quickstart">빠른 시작</a></li><li><a href="/docs/reference">타입별 레퍼런스</a></li></ul></div>
    <div><h4>데이터</h4><ul><li><a href="${REPO}/releases">릴리스</a></li><li><a href="${REPO}/issues">이슈</a></li><li><a href="/v1/index.json">/v1/index.json</a></li></ul></div>
    <div><h4>더 보기</h4><ul><li><a href="/">홈</a></li><li><a href="${REPO}">GitHub</a></li><li><a href="https://github.com/Seungpyo1007/DEMOCRACY">DEMOCRACY</a></li></ul></div>
  </div>
  <p class="copy-line">데이터 CC BY 4.0 · 코드 MIT · KoreaPoliticsAPI</p>
</footer>
<div class="search" role="dialog" aria-modal="true" aria-label="문서 검색">
  <div class="search-box">
    <label class="sr" for="q">문서 검색</label>
    <input id="q" type="search" placeholder="문서 검색" autocomplete="off">
    <ul id="hits"></ul>
    <div class="search-foot">↑↓ 이동 · Enter 열기 · Esc 닫기</div>
  </div>
</div>
<script src="/docs/assets/docs.js" defer></script>
</body>
</html>
`;
}

function searchEntries(p: Page) {
  const out: { t: string; h: string; u: string; x: string }[] = [];
  const text = (s: string) =>
    s.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
  const parts = p.html.split(/(?=<h[23] id=")/);
  for (const part of parts) {
    const m = part.match(/^<h[23] id="([^"]+)">([\s\S]*?)<a class="anchor"/);
    out.push({
      t: p.navTitle,
      h: m ? text(m[2]) : "",
      u: `/docs/${p.slug}${m ? `#${m[1]}` : ""}`,
      x: text(part).slice(0, 400),
    });
  }
  return out;
}

// Returns docs files keyed by their path under the output folder.
export function renderDocs(src: Sources, groups: Map<Kind, Entry[]>): Map<string, string> {
  const pages = new Map<string, Page>();
  const order: string[] = [];
  for (const g of src.sidebar) {
    for (const slug of g.items) {
      if (slug === "reference") {
        pages.set("reference", {
          ...referenceIndex(src, groups),
          slug,
          group: g.label,
          edit: `${REPO}/edit/develop/docs/reference.json`,
        });
        order.push("reference");
        for (const name of Object.keys(src.reference.types)) {
          if (!(Object.values(NAMES) as string[]).includes(name)) {
            throw new Error(`reference.json: unknown type ${name}`);
          }
          const s = `reference/${name}`;
          pages.set(s, {
            ...referencePage(src, groups, name),
            slug: s,
            group: g.label,
            parent: { slug: "reference", title: "타입별 레퍼런스" },
            edit: `${REPO}/edit/develop/docs/reference.json`,
          });
          order.push(s);
        }
        continue;
      }
      if (GENERATED[slug]) {
        pages.set(slug, {
          ...GENERATED[slug](src, groups),
          slug,
          group: g.label,
          edit: `${REPO}/blob/develop/scripts/docs.ts`,
        });
        order.push(slug);
        continue;
      }
      const md = src.pages[slug];
      if (md === undefined) throw new Error(`docs/sidebar.json: docs/${slug}.md is missing`);
      pages.set(slug, {
        ...renderMarkdown(md),
        slug,
        group: g.label,
        edit: `${REPO}/edit/develop/docs/${slug}.md`,
      });
      order.push(slug);
    }
  }
  const out = new Map<string, string>();
  for (const p of pages.values()) {
    out.set(`docs/${p.slug}/index.html`, layout(src, pages, order, p));
  }
  out.set(
    "docs/index.html",
    `<!doctype html><meta charset="utf-8"><title>KoreaPoliticsAPI 문서</title>` +
      `<meta http-equiv="refresh" content="0; url=/docs/intro"><link rel="canonical" href="/docs/intro">` +
      `<a href="/docs/intro">문서로 가기</a>\n`,
  );
  out.set("docs/search.json", JSON.stringify([...pages.values()].flatMap(searchEntries)));
  return out;
}

export async function writeDocs(out: string, groups: Map<Kind, Entry[]>, src?: Sources) {
  const files = renderDocs(src ?? await readSources(), groups);
  for (const [path, body] of files) {
    await Deno.mkdir(`${out}/${path.split("/").slice(0, -1).join("/")}`, { recursive: true });
    await Deno.writeTextFile(`${out}/${path}`, body);
  }
  return files.size;
}
