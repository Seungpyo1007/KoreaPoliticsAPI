// 인물: name search over /site-data/people.json and one bundle per person.
import { $, countUp, dot, esc, fileOf, fmt, getJSON, isPhone, light, once, play, reduce, slidePill } from "./util.js";
import { DAY } from "./hero.js";
import { api } from "./api.js";
import { QUICK } from "../lib/quick.js";
/* ------------------------------------------------------------------ 인물 */

const KIND = { president: [0, "대통령"], "prime-minister": [1, "국무총리"], speaker: [2, "국회의장"], "deputy-speaker": [3, "국회부의장"], assembly: [4, "국회의원"], "metro-head": [5, "시·도지사"], "local-head": [6, "시장·군수·구청장"] };
const HOW = { elected: "당선", "by-election": "보궐 당선", succession: "승계", appointed: "임명", acting: "권한대행" };

export const person = {
  people: [], byId: new Map(), quick: [], q: "", pick: "gim-daejung-1925", hl: -1, bundle: null,
  async start() {
    const [idx, ...quick] = await Promise.all([once("/site-data/people.json"), ...QUICK.map((id) => once(`/site-data/person/${id}.json`))]);
    this.people = idx.body.results;
    this.people.forEach((r) => this.byId.set(r[0], r));
    this.quick = quick.map((r) => r.body).filter(Boolean);
    const q = $("#q");
    q.addEventListener("input", () => { this.q = q.value.trim(); this.list(true); });
    q.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && this.hits.length) this.open(this.hits[0]);
    });
    $("#hits").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-id]");
      if (b) this.open(b.dataset.id);
    });
    this.list();
    this.open(this.pick, false);
  },
  list(animate = false) {
    const q = this.q;
    let ids, total;
    if (!q) { ids = this.quick.map((p) => p.person.id); total = ids.length; }
    else {
      const out = [];
      for (const r of this.people) {
        const [, name, , hanja] = r;
        const sc = name === q ? 3 : name.startsWith(q) ? 2 : name.includes(q) || (hanja && hanja.includes(q)) ? 1 : 0;
        if (sc) out.push([sc, r[4], r[0]]);
      }
      out.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
      total = out.length;
      ids = out.slice(0, 9).map((x) => x[2]);
    }
    this.hits = ids;
    $("#hits-label").textContent = q ? "찾은 사람" : "자주 찾는 사람";
    $("#hits-more").textContent = q ? (total > 9 ? `${fmt(total)}명 중 9명` : `${total}명`) : "";
    const lastOf = (id) => {
      const b = this.quick.find((p) => p.person.id === id);
      return b ? b.terms.at(-1)?.title ?? "" : `임기 ${this.byId.get(id)?.[4] ?? 0}건`;
    };
    $("#hits").innerHTML = q && !total
      ? `<li class="none">찾은 사람이 없어요. 성과 이름을 붙여서 써 보거나, 한자로 찾아 보세요.</li>`
      : ids.map((id, n) => {
        const [, name, birth, hanja] = this.byId.get(id) ?? [id, id];
        return `<li style="--i:${n}"><button type="button" data-id="${esc(id)}" aria-pressed="${id === this.pick}"><span class="nm"><b>${esc(name)}</b><span>${esc(hanja ?? "")}</span><span>${birth ? birth + "년생" : ""}</span></span><span class="last">${esc(lastOf(id))}</span></button></li>`;
      }).join("");
    if (animate) play($("#hits"), "go", 700);
  },
  async open(id, animate = true) {
    this.pick = id;
    this.hl = -1;
    this.list();
    const card = $("#card");
    const slow = setTimeout(() => card.classList.add("loading"), 120);
    const r = await once(`/site-data/person/${id}.json`);
    clearTimeout(slow);
    card.classList.remove("loading");
    if (this.pick !== id) return;
    this.bundle = r.body;
    this.card(animate);
  },
  card(animate) {
    const el = $("#card");
    const b = this.bundle;
    if (!b) { el.innerHTML = `<p class="muted">불러오지 못했어요.</p>`; return; }
    const p = b.person;
    const terms = [...b.terms].sort((x, y) => x.starts_on.localeCompare(y.starts_on));
    const today = new Date().toISOString().slice(0, 10);
    const year = (d) => { const s = d || today; return Number(s.slice(0, 4)) + (Date.parse(s) - Date.parse(s.slice(0, 4) + "-01-01")) / DAY / 365.25; };
    const kinds = [...new Set(terms.map((t) => KIND[t.office.split("/")[0]]?.[0] ?? 4))].sort((x, y) => x - y);
    const laneOf = new Map(kinds.map((k, n) => [k, n]));
    const names = Object.values(KIND).reduce((a, [k, n]) => ((a[k] = n), a), {});
    const lo = Math.floor(Math.min(...terms.map((t) => year(t.starts_on)))) - 1;
    const hi = Math.max(Math.ceil(Math.max(...terms.map((t) => year(t.ends_on)))) + 1, lo + 6);
    const w = hi - lo;
    const stepY = w > 44 ? 10 : w > 20 ? 5 : w > 8 ? 2 : 1;
    const ticks = [];
    for (let y = Math.ceil(lo / stepY) * stepY; y <= hi; y += stepY) ticks.push(y);
    const color = (t) => t.party_color || "var(--gray)";
    const short = (t) => {
      const k = t.office.split("/")[0];
      if (k === "assembly") return t.office.split("-").at(-1) + "대";
      const m = t.title.match(/제(\d+)대/);
      return m ? m[1] + "대" : HOW[t.how] ?? "";
    };
    const label = (t) => `${dot(t.starts_on)} – ${dot(t.ends_on)} · ${t.title}${t.party ? " · " + t.party : ""} · ${HOW[t.how] ?? t.how}`;
    const meta = [p.birth_year ? p.birth_year + "년생" : "출생연도 모름", `임기 ${terms.length}건`, `위원회 ${b.committees ?? 0}`, `겸직 ${b.outside_posts ?? 0}`, `국외활동 ${b.overseas_trips ?? 0}`].join(" · ");
    el.innerHTML = `
      <div class="card-top">
        <span class="mono-face" aria-hidden="true">${esc(p.name.slice(0, 1))}${b.photo ? `<img src="${esc(b.photo.url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</span>
        <div style="min-width:0"><p class="card-name"><b>${esc(p.name)}</b><span>${esc(p.name_hanja ?? "")}</span></p><p class="card-meta">${esc(meta)}</p>${b.photo ? `<p class="credit">사진 ${b.photo.source ? `<a href="${esc(b.photo.source)}" target="_blank" rel="noopener">${esc(b.photo.attribution)}</a>` : esc(b.photo.attribution)}</p>` : ""}</div>
        <span class="grow"></span>
        <a class="api-chip" href="#api" data-open="people/${esc(p.id)}">GET /v1/people/${esc(p.id)}</a>
      </div>
      <p class="micro tl-label"><span>맡았던 자리</span><span class="grow"></span><span class="plain">${terms[0].starts_on.slice(0, 4)} – ${terms.at(-1).ends_on ? terms.at(-1).ends_on.slice(0, 4) : "지금"}</span></p>
      <div class="tl">
        <div class="tl-lanes">${kinds.map((k) => `<p>${names[k]}</p>`).join("")}</div>
        <div class="tl-plot" style="height:${kinds.length * 40}px">
          ${ticks.map((y) => `<span class="tick" style="left:${((y - lo) / w * 100).toFixed(2)}%"></span><span class="tick-l" style="left:${((y - lo) / w * 100).toFixed(2)}%">${y}</span>`).join("")}
          ${kinds.map((_, n) => `<span class="lane" style="top:${n * 40 + 39}px"></span>`).join("")}
          ${terms.map((t, n) => {
            const a = (year(t.starts_on) - lo) / w * 100, z = (year(t.ends_on) - lo) / w * 100;
            const lane = laneOf.get(KIND[t.office.split("/")[0]]?.[0] ?? 4);
            return `<button type="button" data-t="${n}" aria-label="${esc(label(t))}" style="--i:${n};top:${lane * 40 + 10}px;left:${a.toFixed(3)}%;width:${Math.max(0, z - a).toFixed(3)}%;background:${color(t)};color:${light(t.party_color) ? "#191E1B" : "#FFFFFF"}">${esc(short(t))}</button>`;
          }).join("")}
        </div>
      </div>
      <p class="focus-line"><i></i><span></span></p>
      <div class="t-head"><span>기간</span><span>자리</span><span>정당</span><span class="r">어떻게</span></div>
      <ul class="t-rows">${terms.map((t, n) => ({ t, n })).reverse().map(({ t, n }, k) => `<li data-t="${n}" style="--i:${k}"><span class="when">${dot(t.starts_on)} – ${dot(t.ends_on)}</span><span class="ttl">${esc(t.title)}</span><span class="pt"><i style="background:${color(t)}"></i><span>${esc(t.party || "정당 없음")}</span></span><span class="how">${esc(HOW[t.how] ?? t.how)}</span></li>`).join("")}</ul>`;
    // a photo that no longer loads leaves the initial underneath, and its credit goes too
    const img = $(".mono-face img", el);
    if (img) {
      const drop = () => { img.remove(); $(".credit", el)?.remove(); };
      img.addEventListener("error", drop);
      if (img.complete && img.naturalWidth === 0 && img.currentSrc) drop();
    }
    const focus = (n) => {
      if (this.hl === n) return;
      this.hl = n;
      const t = terms[n];
      el.querySelectorAll("[data-t]").forEach((x) => x.classList.toggle("on", Number(x.dataset.t) === n));
      $(".focus-line i", el).style.background = color(t);
      $(".focus-line span", el).textContent = label(t);
    };
    focus(terms.length - 1);
    el.onmouseover = (e) => { const x = e.target.closest("[data-t]"); if (x) focus(Number(x.dataset.t)); };
    el.onfocusin = el.onmouseover;
    el.onclick = (e) => {
      const x = e.target.closest("[data-t]");
      if (x) focus(Number(x.dataset.t));
      const a = e.target.closest("[data-open]");
      if (a) api.open(...a.dataset.open.split(/\/(.*)/s));
    };
    if (animate) play(el, "go", 1800);
  },
};

