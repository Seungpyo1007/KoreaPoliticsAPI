// API: open any record of the static API and show it as fields or JSON.
import { $, countUp, dot, esc, fileOf, fmt, getJSON, isPhone, light, once, play, reduce, slidePill } from "./util.js";
/* ------------------------------------------------------------------ API */

export const HOST = "https://koreapoliticsapi.vercel.app";
const LIST_MAX = 1000; // bigger lists are megabytes; the page offers their records one by one
export const api = {
  key: "people", asked: "go-geon-1938", view: "table",
  async start(ref) {
    this.ref = ref;
    // the type list and its counts are drawn at build time
    this.counts = Object.fromEntries([...document.querySelectorAll("#types button")].map((b) => [b.dataset.key, Number(b.dataset.count)]));
    $("#types").onclick = (e) => { const b = e.target.closest("button[data-key]"); if (b) this.open(b.dataset.key, ref.types[b.dataset.key].example ?? ""); };
    $("#req").onsubmit = (e) => { e.preventDefault(); this.open(this.key, $("#rid").value.trim()); };
    $("#examples").onclick = (e) => { const b = e.target.closest("button[data-id]"); if (b) this.open(this.key, b.dataset.id); };
    $("#view-seg").insertAdjacentHTML("afterbegin", `<span class="seg-pill" aria-hidden="true"></span>`);
    $("#view-seg").onclick = (e) => { const b = e.target.closest("button[data-view]"); if (b && this.view !== b.dataset.view) { this.view = b.dataset.view; this.draw(); play($("#sheet-body"), "go", 900); } };
    $("#copy").onclick = async () => {
      const b = $("#copy");
      try { await navigator.clipboard.writeText($("#curl").textContent); b.textContent = "복사함"; } catch { b.textContent = "복사 안 됨"; }
      setTimeout(() => { b.textContent = "curl 복사"; }, 1600);
    };
    this.open(this.key, this.asked, false);
  },
  async open(key, id, animate = true) {
    const T = this.ref.types[key];
    if (!T) return;
    this.key = key;
    this.asked = id ?? "";
    const listOnly = !T.example;
    $("#types").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.key === key));
    $("#api-sum").textContent = T.summary;
    $("#req-prefix").textContent = `/v1/${key}/`;
    const rid = $("#rid");
    rid.value = this.asked;
    rid.disabled = listOnly;
    rid.placeholder = listOnly ? "목록만 있음" : "비우면 목록";
    const count = this.counts[key] ?? 0;
    const ex = [...(T.example ? [T.example] : []), ...(count <= LIST_MAX ? [""] : [])];
    $("#examples").innerHTML = ex.map((x, n) => `<button type="button" style="--i:${n}" data-id="${esc(x)}" aria-pressed="${x === this.asked}">${x ? esc(x) : "목록 (index.json)"}</button>`).join("");
    if (animate) play($("#examples").parentElement, "go", 800);
    const path = `/v1/${key}/${this.asked}`;
    const curl = $("#curl");
    curl.style.animation = "none";
    void curl.offsetWidth;
    curl.style.animation = "";
    $("#curl").textContent = `curl -s ${HOST}${path}`;
    const tooBig = !this.asked && count > LIST_MAX;
    this.res = tooBig ? { tooBig: true, count } : null;
    this.draw(animate);
    if (tooBig) return;
    const want = `${key}|${this.asked}`;
    this.want = want;
    const go = $("#req .big-pill");
    go.classList.add("busy");
    const r = await getJSON("/" + fileOf(path));
    go.classList.remove("busy");
    if (this.want !== want) return;
    this.res = r;
    this.draw(false);
    play($("#sheet-body"), "go", 1200);
  },
  draw(animate) {
    const sheet = $("#sheet");
    if (animate && !reduce) { sheet.classList.remove("in"); void sheet.offsetWidth; sheet.classList.add("in"); }
    const r = this.res;
    const body = $("#sheet-body");
    const T = this.ref.types[this.key];
    const isList = !this.asked;
    const code = $("#st-code"), text = $("#st-text"), dt = $("#st-dot");
    const seg = $("#view-seg");
    if (!r) { code.textContent = "…"; text.textContent = "불러오는 중"; dt.className = "st-dot wait"; seg.hidden = true; return; }
    if (r.tooBig) {
      code.textContent = "목록"; text.textContent = `레코드 ${fmt(r.count)}개`; dt.className = "st-dot"; seg.hidden = true;
      body.innerHTML = `<p class="miss">목록 파일이 커서 여기서는 열지 않아요. 위 주소를 직접 열면 <span class="mono">count</span>와 <span class="mono">results</span>로 전부 받을 수 있어요. 레코드 하나는 id를 넣어서 여세요.</p>`;
      return;
    }
    if (!r.ok) {
      code.textContent = String(r.status || 404); text.textContent = "레코드 없음"; dt.className = "st-dot bad"; seg.hidden = true;
      body.innerHTML = `<p class="miss">이 주소에는 레코드가 없어요. id는 <span class="mono">${esc(T.example ?? "")}</span>처럼 씁니다. 목록에서 찾거나 문서의 주소 규칙을 확인해 주세요.</p>`;
      return;
    }
    code.textContent = `${r.status} OK`;
    dt.className = "st-dot";
    text.textContent = isList ? `목록 · 레코드 ${fmt(r.body.count)}개 · ${(r.bytes / 1024).toFixed(1)}KB · ${r.ms}ms` : `레코드 하나 · ${(r.bytes / 1024).toFixed(1)}KB · ${r.ms}ms`;
    seg.hidden = isList;
    const view = isList ? "json" : this.view;
    seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b.dataset.view === view));
    if (!seg.hidden) requestAnimationFrame(() => slidePill($(".seg-pill", seg), $(`[data-view="${view}"]`, seg)));
    if (view === "json") {
      const shown = isList && r.body.results.length > 20 ? { ...r.body, results: r.body.results.slice(0, 20) } : r.body;
      const more = shown !== r.body ? `\n// … ${fmt(r.body.results.length - 20)}건 더` : "";
      body.innerHTML = `<pre class="json">${hl(JSON.stringify(shown, null, 2))}${esc(more)}</pre>`;
      return;
    }
    const docs = { ...this.ref.common, ...T.fields };
    body.innerHTML = `<ul class="fields">${Object.entries(r.body).map(([k, v], n) => {
      const [val, cls] = show(v, T.values?.[k]);
      return `<li style="--i:${n}"><span class="k">${esc(k)}</span><span class="v ${cls}">${val}</span><span class="d">${esc(docs[k] ?? "")}</span></li>`;
    }).join("")}</ul>`;
  },
};
// a value in the 항목 view: short, with source lists by host and coded values spelled out
function show(v, values) {
  if (v === null || v === undefined) return ["비어 있음", "empty"];
  if (Array.isArray(v)) {
    if (!v.length) return ["[]", "empty"];
    if (v.every((x) => typeof x === "string" && /^https?:/.test(x))) {
      const hosts = [...new Set(v.map((u) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return u; } }))];
      return [`주소 ${v.length}개 · ${hosts.map((h, i) => `<a href="${esc(v.find((u) => u.includes(h)) ?? v[i])}" target="_blank" rel="noopener">${esc(h)}</a>`).join(", ")}`, ""];
    }
    if (v.every((x) => typeof x !== "object")) return [esc(v.join(", ")), ""];
    return [`${v.length}개 항목`, ""];
  }
  if (typeof v === "object") {
    const k = Object.keys(v);
    return k.length ? [esc(k.map((x) => `${x}: ${typeof v[x] === "object" ? "…" : v[x]}`).join(", ")), ""] : ["{}", "empty"];
  }
  if (typeof v === "boolean") return [String(v), v ? "yes" : "empty"];
  const meaning = values?.[v];
  return [esc(meaning ? `${v} (${meaning})` : v), ""];
}
// JSON with keys, strings and numbers told apart
function hl(text) {
  return esc(text).replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(-?\d+(?:\.\d+)?|true|false|null)\b/g, (m, str, colon, lit) =>
    str ? `<span class="${colon ? "k" : "s"}">${str}</span>${colon ?? ""}` : `<span class="n">${lit}</span>`);
}

