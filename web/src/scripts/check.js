// 출처: verification counts per type. The table is drawn at build time; this adds the filter
// and the detail line.
import { $, countUp, dot, esc, fileOf, fmt, getJSON, isPhone, light, once, play, reduce, slidePill } from "./util.js";
/* ------------------------------------------------------------------ 출처 */

export const check = {
  only: false, sel: "parties",
  // the rows and totals come from the JSON the build put next to the table
  start() {
    const data = JSON.parse($("#check-data").textContent);
    this.S = data.summary;
    this.rows = data.rows;
    $("#only-yellow").onclick = (e) => { this.only = !this.only; e.currentTarget.setAttribute("aria-pressed", this.only); this.draw(); play($("#st-rows"), "go", 1400); };
    $("#st-rows").onclick = (e) => { const b = e.target.closest("button[data-key]"); if (b) { this.sel = b.dataset.key; this.draw(); } };
    if ($("#check").classList.contains("in")) this.reveal();
  },
  // the section came into view: numbers climb, rows and bars come in
  reveal() {
    if (!this.S) return;
    countUp($("#k-terms"), this.S.terms, 1500);
    countUp($("#k-people"), this.S.people, 1300);
    play($("#st-rows"), "go", 1800);
  },
  draw() {
    const rows = this.rows.filter((r) => !this.only || r.y > 0);
    $("#st-rows").innerHTML = rows.map((r, n) => {
      const tot = r.g + r.y + r.r || 1;
      return `<li style="--i:${n}"><button type="button" data-key="${r.key}" aria-pressed="${r.key === this.sel}"><span>${esc(r.title)}</span>` +
        `<span class="sbar"><i class="ok" style="width:${(r.g / tot * 100).toFixed(2)}%"></i><i class="warn" style="width:${(r.y / tot * 100).toFixed(2)}%"></i><i class="bad" style="width:${(r.r / tot * 100).toFixed(2)}%"></i></span>` +
        `<span class="n">${fmt(r.g)}</span><span class="n ${r.y ? "y" : "zero"}">${r.y ? fmt(r.y) : "–"}</span><span class="n tot">${fmt(r.g + r.y + r.r)}</span></button></li>`;
    }).join("");
    const s = this.rows.find((r) => r.key === this.sel) ?? this.rows[0];
    const total = s.g + s.y + s.r;
    const line = total ? `${fmt(total)}건 중 ${fmt(s.g)}건 충분${s.y ? `, ${fmt(s.y)}건은 출처가 한 곳뿐` : ""}${s.r ? `, ${fmt(s.r)}건 없음` : ""}` : "레코드 없음";
    const why = s.y
      ? "노란 레코드는 값은 그대로 두고, 두 번째 출처나 공식 출처를 찾는 대로 초록으로 바꿉니다. 그 사이에도 API에는 나가지만 verified는 false입니다."
      : "모든 값이 공식 출처 하나, 또는 서로 다른 언론·위키 출처 두 곳으로 뒷받침됩니다.";
    const d = $("#st-detail");
    d.innerHTML = `<p><b>${esc(s.title)}</b>${esc(line)}</p><span class="mono">GET /v1/${s.key}/</span><p class="why">${why}</p>`;
    if (!reduce) { d.style.animation = "none"; void d.offsetWidth; d.style.animation = ""; }
  },
};

