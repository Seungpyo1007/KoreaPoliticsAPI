// 국회: the seat hemicycle on any day since 1948, from /site-data/history.json.
import { $, countUp, dot, esc, fileOf, fmt, getJSON, isPhone, light, once, play, reduce, slidePill } from "./util.js";
/* ------------------------------------------------------------------ 국회 */

// site-data/history.json (scripts/api.ts seatHistory) reshaped for drawing
export function shapeHistory(src) {
  const NAME = {};
  for (const h of src) {
    for (const [pid, v] of Object.entries(h.step_parties ?? {})) NAME[pid] ??= v.name;
    for (const b of h.blocks) if (b.party_id) NAME[b.party_id] ??= b.name;
  }
  return src.map((h) => ({
    n: h.assembly, now: h.when === "now", date: h.date, start: h.starts_on, end: h.ends_on,
    seats: h.seats, filled: h.filled, president: h.president,
    blocks: h.blocks.map((b) => ({ name: b.name, n: b.count, color: b.color, side: b.side })),
    eras: h.eras.map((e) => ({ from: e.starts_on, to: e.ends_on, party: e.party, partners: e.partners, president: e.president, color: e.color })),
    steps: (h.steps ?? []).map((st) => [st.date, st.counts.map(([pid, n]) => {
      const p = pid ? h.step_parties[pid] : null;
      return [p ? p.name : "무소속", n, p ? p.color : null];
    })]),
    // who sits where: [name, hanja, seat, how, from, to, [[day, party name], ...]]
    members: (h.members ?? []).map((m) => [m[1], m[2], m[3], m[4], m[5], m[6], m[7].map(([d, pid]) => [d, pid ? NAME[pid] ?? "무소속" : "무소속"])]),
    interim: h.interim ?? null,
  }));
}

// why no assembly sat after these ones, and who made the laws meanwhile
const NO_ASM = {
  5: ["1961년 5·16 군사정변으로 국회 해산", "국가재건최고회의가 입법권 행사", "5·16 군사정변"],
  8: ["1972년 10월 유신으로 국회 해산", "비상국무회의가 입법권 행사", "10월 유신"],
  10: ["1980년 제5공화국 헌법 시행으로 국회 해산", "국가보위입법회의가 입법권 행사", "제5공화국 출범"],
};
const GREYS = ["#7E8682", "#A3AAA6", "#BCC2BE", "#8E9591", "#B0B6B2", "#6F7773"];
const COAL = "#1B5B40";
export const DAY = 864e5;

export class Hero {
  constructor(H) {
    this.H = H;
    this.state = { pick: H.length - 1, t: 1000, tv: 1000, focus: null, sel: null };
    this.el = {
      col: $("#chart-col"), hemi: $("#hemi"), ghost: $("#ghost"), label: $("#h-label"), legend: $("#legend"),
      axis: $("#axis"), pop: $("#pop"), centre: $("#centre"),
    };
    this.dotEls = [];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 300; i++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sf";
      b.tabIndex = -1;
      b.dataset.i = i;
      frag.appendChild(b);
      this.dotEls.push(b);
    }
    this.el.hemi.prepend(frag);
    this.dotCss = new Array(300).fill("");
    this.par = new Uint8Array(300);
    this.bind();
    this.layout();
    this.render();
    play(this.el.legend, "go", 2200);
  }
  span() {
    const H = this.H;
    const day = (s) => Date.parse(s) / DAY;
    return { day, t0: day(H[0].start), t1: day(H[H.length - 1].date) + 30 };
  }
  at(v) {
    const H = this.H;
    const { day, t0, t1 } = this.span();
    const t = t0 + v / 1000 * (t1 - t0);
    const now = H.length - 1;
    if (t >= day(H[now].date)) return now;
    let pick = 0;
    H.forEach((h, i) => { if (!h.now && day(h.start) <= t) pick = i; });
    return pick;
  }
  seats(total, body = false) {
    const rows = body ? (total <= 24 ? 2 : total <= 40 ? 3 : 5) : Math.max(6, Math.min(10, Math.round(total / 30)));
    const r0 = body ? 0.62 : 0.38;
    const radii = Array.from({ length: rows }, (_, i) => r0 + (1 - r0) * i / (rows - 1));
    const sum = radii.reduce((a, b) => a + b, 0);
    const raw = radii.map((r) => r / sum * total);
    const n = raw.map(Math.floor);
    raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0])
      .slice(0, total - n.reduce((a, b) => a + b, 0)).forEach(([, i]) => n[i]++);
    const out = [];
    radii.forEach((r, k) => {
      for (let j = 0; j < n[k]; j++) out.push({ t: Math.PI - Math.PI * j / (n[k] - 1), r, k });
    });
    return { rows, list: out.sort((a, b) => b.t - a.t || b.r - a.r) };
  }
  set(o) {
    Object.assign(this.state, o);
    this.render();
  }
  pickSeat(j) {
    const m = this.lastWho?.[j];
    if (!m) return;
    const key = `${m[0]}|${m[4]}`;
    this.set({ sel: this.state.sel === key ? null : key });
  }
  hoverSeat(j) {
    if (!this.state.sel) return;
    const m = this.lastWho?.[j];
    if (!m) return;
    const key = `${m[0]}|${m[4]}`;
    if (key !== this.state.sel) this.set({ sel: key });
  }
  stepSeat(j, d) {
    const w = this.lastWho ?? [];
    const party = this.lastSeq?.[j]?.name;
    for (let k = j + d; k >= 0 && k < w.length; k += d) {
      if (this.lastSeq[k]?.name !== party) break;
      if (w[k]) return this.set({ sel: `${w[k][0]}|${w[k][4]}` });
    }
  }
  // the handle moved to v (0..1000 over the whole axis). A fast sweep skips the seat
  // animations and cuts to the new state; a slow drag keeps them.
  scrubTo(v) {
    const now = performance.now();
    if (this.lastIn) {
      const dt = Math.max(1, now - this.lastIn.at);
      const sp = Math.abs(v - this.lastIn.v) / dt;
      this.speed = this.speed === undefined ? sp : this.speed * 0.6 + sp * 0.4;
    }
    this.lastIn = { v, at: now };
    this.fast = (this.speed ?? 0) > 0.3;
    clearTimeout(this.slowT);
    this.slowT = setTimeout(() => { this.fast = false; this.speed = undefined; this.lastIn = null; }, 160);
    this.state.t = v;
    if (this.fast && this.state.sel) this.state.sel = null;
    this.drawHandles();
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.set({ tv: this.state.t, pick: this.at(this.state.t) });
    });
  }
  jump(i) {
    const { day, t0, t1 } = this.span();
    const h = this.H[i];
    const t = h.now ? 1000 : (day(h.start) + 20 - t0) / (t1 - t0) * 1000;
    this.set({ pick: i, t, tv: t, focus: null, sel: null });
  }
  bind() {
    const hemi = this.el.hemi;
    hemi.addEventListener("click", (e) => {
      const b = e.target.closest(".sf");
      if (b) this.pickSeat(this.seatOf?.[b.dataset.i] ?? -1);
    });
    hemi.addEventListener("mouseover", (e) => {
      const b = e.target.closest(".sf");
      if (b) this.hoverSeat(this.seatOf?.[b.dataset.i] ?? -1);
    });
    $("#pop-close").onclick = () => this.set({ sel: null });
    $("#pop-prev").onclick = () => this.stepSeat(this.selJ, -1);
    $("#pop-next").onclick = () => this.stepSeat(this.selJ, 1);
    $("#asm-prev").onclick = () => this.state.pick > 0 && this.jump(this.state.pick - 1);
    $("#asm-next").onclick = () => this.state.pick < this.H.length - 1 && this.jump(this.state.pick + 1);
    $("#asm-now").onclick = () => this.jump(this.H.length - 1);
    this.el.legend.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-name]");
      if (!b) return;
      const name = b.dataset.name;
      this.set({ focus: this.state.focus === name ? null : name });
    });
    document.addEventListener("click", (e) => {
      if (this.state.sel && !e.target.closest(".sf, .pop")) this.set({ sel: null });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.state.sel) this.set({ sel: null });
    });
    let rt;
    addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => { this.layout(); this.render(); }, 120);
    });
  }
  // size the hemicycle to its column, and split the axis in two rows on a phone
  layout() {
    const phone = isPhone();
    this.phone = phone;
    this.pad = phone ? 8 : 17;
    const w = this.el.col.clientWidth;
    this.R = Math.max(140, Math.min(276, Math.floor((w - 2 * this.pad) / 2)));
    const { day, t0, t1 } = this.span();
    const cut = day(this.H.find((h) => h.n === 13)?.start ?? "1988-05-30");
    const ranges = phone ? [[t0, cut], [cut, t1]] : [[t0, t1]];
    const key = ranges.map((r) => r.join("-")).join("|");
    if (this.axisKey === key) return;
    this.axisKey = key;
    this.buildAxis(ranges);
  }
  buildAxis(ranges) {
    const H = this.H;
    const { day, t0, t1 } = this.span();
    const seen = new Set();
    const eras = H.flatMap((h) => h.eras).filter((e) => !seen.has(e.from) && seen.add(e.from));
    const cells = H.filter((h) => !h.now);
    const box = this.el.axis;
    box.innerHTML = "";
    this.rows = ranges.map(([from, to], ri) => {
      const w = to - from;
      const last = ri === ranges.length - 1;
      const pos = (a, b) => {
        const l = Math.max(day(a), from), r = Math.min(day(b), to);
        return r <= l ? null : { left: (l - from) / w * 100, width: Math.max(0.2, (r - l) / w * 100) };
      };
      const row = document.createElement("div");
      row.className = "ax-row";
      const band = eras.map((e) => {
        const p = pos(e.from, e.to);
        if (!p) return "";
        const bg = !e.color ? "transparent" : e.partners.length ? `repeating-linear-gradient(135deg, ${e.color} 0 4px, ${COAL} 4px 8px)` : e.color;
        const title = `${e.from}~${e.to} ${e.president}${e.party ? " · " + e.party : ""}${e.partners.length ? " + " + e.partners.join(", ") : ""}`;
        return `<span title="${esc(title)}" style="left:${p.left.toFixed(2)}%;width:${p.width.toFixed(2)}%;background:${bg}"></span>`;
      }).join("");
      const min = this.phone ? 4.2 : 1.4;
      const cellHtml = cells.map((h) => {
        const p = pos(h.start, h.end ?? H[H.length - 1].date);
        if (!p) return "";
        return `<span data-n="${h.n}" style="left:${p.left.toFixed(2)}%;width:${p.width.toFixed(2)}%;background:${h.blocks[0].color ?? "var(--gray)"}">${p.width > min ? h.n : ""}</span>`;
      }).join("");
      const years = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020].map((y) => {
        const d = day(`${y}-01-01`);
        return d >= from && d <= to ? `<span style="left:${((d - from) / w * 100).toFixed(2)}%">${y}</span>` : "";
      }).join("");
      row.innerHTML = `<div class="ax-band">${band}</div><div class="ax-cells">${cellHtml}</div><div class="ax-years">${years}</div>` +
        `<div class="ax-handle" aria-hidden="true"><span class="ax-bubble"></span><span class="ax-knob"></span></div>` +
        `<input class="scrub" type="range" min="0" max="1000" step="1" aria-label="${ranges.length > 1 ? (ri ? "1988년부터 시점" : "1988년까지 시점") : "시점"}">`;
      box.appendChild(row);
      const input = $("input", row);
      input.addEventListener("input", () => {
        const local = Number(input.value);
        this.scrubTo((local / 1000 * w + from - t0) / (t1 - t0) * 1000);
      });
      return { from, to, w, last, row, input, handle: $(".ax-handle", row), bubble: $(".ax-bubble", row), cells: [...row.querySelectorAll(".ax-cells span")] };
    });
  }
  // the handle and its bubble follow the input at once; the seats wait for the next frame
  drawHandles() {
    const { t0, t1 } = this.span();
    const hd = t0 + this.state.t / 1000 * (t1 - t0);
    const iso = new Date(hd * DAY).toISOString().slice(0, 10);
    const text = `${this.state.t >= 1000 && this.H[this.state.pick].now ? "지금" : dot(iso).slice(0, 7)}`;
    for (const r of this.rows) {
      const on = hd >= r.from && (hd < r.to || r.last);
      r.handle.hidden = !on;
      const hp = Math.min(100, Math.max(0, (hd - r.from) / r.w * 100));
      r.handle.style.left = `${hp.toFixed(2)}%`;
      const [hi, lo] = this.phone ? [62, 30] : [80, 12];
      r.bubble.style.transform = `translateX(${hp > hi ? "-100%" : hp < lo ? "0" : "-50%"})`;
      r.bubble.innerHTML = `<b>${esc(this.handleDate ?? text)}</b> · ${esc(this.handleWho ?? "")}`;
      if (document.activeElement !== r.input) r.input.value = String(Math.round(hp * 10));
      r.input.setAttribute("aria-valuetext", `${text} ${this.handleWho ?? ""}`);
    }
  }
  render() {
    const H = this.H;
    const s = this.state;
    const A = H[s.pick];
    const { focus } = s;
    const { day, t0, t1 } = this.span();
    const tNow = t0 + (s.tv ?? s.t) / 1000 * (t1 - t0);
    const ym = (d) => d.slice(0, 7).replace("-", ".");
    const handleDay = new Date(tNow * DAY).toISOString().slice(0, 10);
    let g = 0;
    const step = !A.now && A.steps.length && handleDay >= A.steps[0][0] ? A.steps.filter((x) => x[0] <= handleDay).at(-1) : null;
    const noAsm = !A.now && !!A.end && handleDay >= A.end;
    const [why, lawBy] = NO_ASM[A.n] ?? [`${A.n}대 국회 끝`, ""];
    const I = noAsm && A.interim && A.interim.starts_on <= handleDay && handleDay < A.interim.ends_on ? A.interim : null;
    const iN = I ? I.members ?? I.max_members : 0;
    const sideOf = (name) => A.blocks.find((b) => b.name === name)?.side ?? (name === "무소속" ? "무소속" : null);
    const src = I ? [{ name: I.name, n: iN, color: "var(--chip)", interim: true }] : noAsm ? [] : step
      ? step[1].map(([name, n, color]) => ({ name, n, color, side: sideOf(name) }))
      : A.blocks;
    const filled = src.reduce((t, b) => t + b.n, 0);
    const blocks = src.map((b) => ({ ...b, color: b.color ?? (b.name === "무소속" ? "#8A938E" : GREYS[g++ % GREYS.length]) }));
    const order = blocks.length > 1 ? [blocks[0], ...blocks.slice(2), blocks[1]] : blocks;
    const vacant = noAsm ? 0 : A.seats - filled;
    if (vacant > 0) order.splice(order.length - 1, 0, { name: "빈자리", n: vacant, vacant: true });
    const seq = order.flatMap((p) => Array.from({ length: p.n }, () => p));
    const phone = this.phone;
    const R = this.R;
    const geo = this.seats(I ? iN : A.seats, !!I);
    const list = noAsm && !I ? [] : geo.list;
    const slots = I ? `i${iN}` : noAsm ? 0 : A.seats;
    const Rr = I ? Math.round(R * 0.66) : R;
    const size = I ? Math.min(14, Math.round(Rr * 0.38 / (geo.rows - 1) * 0.78)) : Math.min(16, Math.round(R * 0.62 / (geo.rows - 1) * (R < 220 ? 0.6 : 0.78)));
    const pad = this.pad, cx = R + pad, cy = R + pad;

    // who sits in each seat on this day, given out by name within their party's block
    const onDay = A.now ? A.date : handleDay;
    const knowWho = !noAsm && A.members.length > 0 && (A.now || !!step);
    let whoOf = [];
    if (knowWho) {
      const wk = `${A.n}|${onDay}`;
      if (this.whoKey !== wk) {
        const by = new Map();
        for (const m of A.members) {
          if (!(m[4] <= onDay && (m[5] === null || onDay < m[5]))) continue;
          let party = "무소속";
          for (const [d, n] of m[6]) if (d <= onDay) party = n;
          if (!by.has(party)) by.set(party, []);
          by.get(party).push(m);
        }
        by.forEach((l) => l.sort((a, b) => a[0].localeCompare(b[0], "ko")));
        this.whoKey = wk;
        this.whoBy = by;
      }
      const taken = new Map();
      whoOf = seq.map((p) => {
        const k = taken.get(p.name) ?? 0;
        taken.set(p.name, k + 1);
        return this.whoBy.get(p.name)?.[k] ?? null;
      });
    }
    this.lastWho = whoOf;
    this.lastSeq = seq;
    const sel = s.sel ?? null;
    const selJ = sel ? whoOf.findIndex((m) => m && `${m[0]}|${m[4]}` === sel) : -1;
    this.selJ = selJ;
    if (sel && selJ < 0) s.sel = null;

    // the ruling party at the handle's date, coalition partners included
    const eraAt = A.eras.find((e) => e.from <= handleDay && handleDay < e.to) ?? A.eras[A.eras.length - 1];
    const sideAt = (p) => {
      if (p.side === "무소속" || p.side === "대통령 추천") return p.side;
      if (A.now || !eraAt) return p.side;
      if (!eraAt.party) return null;
      if (eraAt.party === p.name) return "여당";
      if (eraAt.partners.includes(p.name)) return "연립 여당";
      return "야당";
    };
    blocks.forEach((p) => { p.sideNow = sideAt(p); });
    const tagStyle = (side, color) => {
      const full = side === "여당" || side === "연립 여당";
      return side ? `background:${full ? color : "transparent"};color:${full ? "#FFFFFF" : "var(--ink)"};border-color:${full ? color : "var(--ink)"}` : "";
    };

    // the dots: 300 buttons, each keeps to the seat nearest where it already stands
    const dotKey = [s.pick, noAsm, I ? "i" : "", step ? step[0] : "", focus ?? "", selJ, R, whoOf.map((m) => (m ? m[0] + m[4] : "")).join()].join("|");
    if (this.dotKey !== dotKey) {
      this.dotKey = dotKey;
      const pts = list.map((p) => ({ x: cx + p.r * Rr * Math.cos(p.t) - size / 2, y: cy - p.r * Rr * Math.sin(p.t) - size / 2 }));
      const event = new Array(300).fill(null);
      if (this.slotKey !== slots || this.ptsR !== R) {
        const last = this.lastPos ?? [];
        const n = pts.length;
        const shuffle = (a) => {
          for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
          return a;
        };
        const seatOf = new Array(300).fill(-1);
        const live = this.seatOf ? this.seatOf.map((j, i) => (j >= 0 ? i : -1)).filter((i) => i >= 0) : [];
        if (!this.seatOf) {
          for (let j = 0; j < n; j++) seatOf[j] = j;
        } else {
          // seats that go or come are picked at random across the hemicycle
          const keep = shuffle(live.slice()).slice(0, Math.min(live.length, n));
          const kept = new Uint8Array(300);
          keep.forEach((i) => { kept[i] = 1; });
          if (this.slotKey !== slots) live.forEach((i) => { if (!kept[i]) event[i] = "out"; });
          const seats = shuffle(Array.from({ length: n }, (_, j) => j));
          const mine = seats.slice(0, keep.length);
          const fresh = seats.slice(keep.length);
          const free = new Uint8Array(300);
          keep.forEach((i) => { free[i] = 1; });
          mine.forEach((j) => {
            const p = pts[j];
            let best = -1, bd = Infinity;
            for (const i of keep) {
              if (!free[i]) continue;
              const d = (p.x - last[i].x) ** 2 + (p.y - last[i].y) ** 2;
              if (d < bd) { bd = d; best = i; }
            }
            free[best] = 0;
            seatOf[best] = j;
          });
          const liveSet = new Set(live);
          const spare = Array.from({ length: 300 }, (_, i) => i).filter((i) => !liveSet.has(i));
          fresh.forEach((j) => { const i = spare.shift(); seatOf[i] = j; event[i] = "in"; });
        }
        this.lastPos = Array.from({ length: 300 }, (_, i) => (seatOf[i] >= 0 ? pts[seatOf[i]] : last[i] ?? null));
        this.seatOf = seatOf;
        this.slotKey = slots;
        this.ptsR = R;
      }
      this.intro ??= new Array(300).fill(null);
      this.anim ??= new Array(300).fill(null);
      event.forEach((e, i) => {
        if (!e) return;
        if (this.fast || reduce) { this.anim[i] = "none"; return; }
        this.par[i] ^= 1;
        this.anim[i] = `${e === "in" ? "grow" : "out"}${this.par[i]} .4s cubic-bezier(.2,.7,.2,1) ${Math.round(Math.random() * 220)}ms both`;
      });
      this.el.hemi.style.setProperty("--sz", `${size}px`);
      for (let i = 0; i < 300; i++) {
        const j = this.seatOf[i];
        const sp = list[j];
        let css;
        if (j < 0 || !sp) {
          const q = this.lastPos[i] ?? { x: cx - size / 2, y: cy - size / 2 };
          this.intro[i] ??= reduce ? "none" : "pop .4s cubic-bezier(.2,.7,.2,1) 0ms both";
          const fill = event[i] === "out" && !this.fast ? this.dotEls[i].style.backgroundColor || "transparent" : "transparent";
          css = `left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px;background:${fill};opacity:0;visibility:hidden;cursor:default;animation:${this.anim[i] ?? this.intro[i]}` +
            (this.fast ? ";transition-duration:0s" : "");
          this.dotEls[i].removeAttribute("aria-label");
        } else {
          const p = seq[j];
          const m = whoOf[j];
          const fromEnd = Math.min(sp.t, Math.PI - sp.t) / (Math.PI / 2);
          this.intro[i] ??= reduce ? "none" : `pop .4s cubic-bezier(.2,.7,.2,1) ${Math.round(fromEnd * 850 + sp.k * 12)}ms both, fill .45s ease ${Math.round(1300 + fromEnd * 1300 + sp.k * 12)}ms backwards`;
          const fill = p.vacant ? "transparent" : p.interim ? "var(--chip)" : focus && focus !== p.name ? "var(--dim)" : p.color;
          const border = p.vacant ? "1.5px dashed var(--muted)" : p.interim ? "1.5px solid var(--muted)" : "0";
          const ring = j === selJ ? "0 0 0 2px var(--ground), 0 0 0 4px var(--ink)" : focus === p.name && !p.vacant ? `0 0 0 2px var(--ground), 0 0 0 3.5px ${p.color}` : "none";
          const tdur = this.fast ? "0s" : event[i] === "in" ? "0s, 0s, .45s, .4s, .3s, .4s" : "";
          css = `left:${pts[j].x.toFixed(1)}px;top:${pts[j].y.toFixed(1)}px;background:${fill};border:${border};opacity:${focus && focus !== p.name ? 0.55 : 1};visibility:visible;box-shadow:${ring};cursor:${m ? "pointer" : "default"};animation:${this.anim[i] ?? this.intro[i]}` +
            (tdur ? `;transition-duration:${tdur}` : "");
          this.dotEls[i].setAttribute("aria-label", m ? `${m[0]}, ${p.name}` : p.vacant ? "빈자리" : p.name);
        }
        if (this.dotCss[i] !== css) {
          this.dotCss[i] = css;
          this.dotEls[i].style.cssText = css;
        }
      }
      // a fast sweep into another assembly dips the chart briefly, like a cut between scenes
      const scene = `${s.pick}|${noAsm}`;
      if (this.fast && this.scene !== undefined && this.scene !== scene) {
        this.cutName = this.cutName === "cut0" ? "cut1" : "cut0";
        this.el.hemi.classList.remove("cut0", "cut1");
        this.el.hemi.classList.add(this.cutName);
      }
      this.scene = scene;
    }

    // the hemicycle box, majority line and caption in the middle
    const hemi = this.el.hemi;
    hemi.style.width = `${(R + pad) * 2}px`;
    hemi.style.height = `${R + pad + size / 2}px`;
    const majority = Math.floor(A.seats / 2) + 1;
    const majLine = $("#maj-line"), maj = $("#maj");
    majLine.hidden = maj.hidden = noAsm;
    majLine.style.left = maj.style.left = `${cx}px`;
    majLine.style.height = `${Math.round(R * 0.62 + pad + 4)}px`;
    maj.textContent = `과반 ${majority}`;
    const fb = blocks.find((x) => x.name === focus);
    let cN, cSub, cTag = "", cTagStyle = "";
    if (I) { cN = iN; cSub = I.members ? "선거로 뽑지 않음" : "정원 상한 · 선거로 뽑지 않음"; }
    else if (noAsm) { cN = "국회 없음"; cSub = why; }
    else if (!fb) { cN = filled; cSub = vacant > 0 ? `정원 ${A.seats} · 빈자리 ${vacant}` : `정원 ${A.seats}`; }
    else {
      const gap = majority - fb.n;
      cN = fb.n;
      cSub = `${fb.name} · ${(fb.n / A.seats * 100).toFixed(1)}%` + (fb.n < A.seats / 6 ? "" : ` · ${gap > 0 ? `과반까지 ${gap}석` : `과반보다 ${-gap}석 많음`}`);
      cTag = fb.sideNow ?? "";
      cTagStyle = tagStyle(fb.sideNow, fb.color);
    }
    $("#c-n").textContent = cN;
    $("#c-u").textContent = I ? "명" : "석";
    $("#c-u").hidden = noAsm && !I;
    $("#c-sub").textContent = cSub;
    const ct = $("#c-tag");
    ct.textContent = cTag;
    ct.style.cssText = cTagStyle;
    this.el.centre.style.bottom = `${I ? -2 : noAsm ? Math.round((R + pad) / 2 - 30) : -2}px`;
    $(".cn", this.el.centre).style.fontSize = `${phone ? (I ? 28 : noAsm ? 26 : 32) : I ? 48 : noAsm ? 40 : 60}px`;

    // the member card over a picked seat
    const pop = this.el.pop;
    const m = selJ >= 0 ? whoOf[selJ] : null;
    const sp = selJ >= 0 ? list[selJ] : null;
    if (!m || !sp) pop.hidden = true;
    else {
      const p = seq[selJ];
      const x = cx + sp.r * Rr * Math.cos(sp.t), y = cy - sp.r * Rr * Math.sin(sp.t);
      const how = { elected: "당선", "by-election": "보궐선거 당선", succession: "비례대표 승계" }[m[3]] ?? "";
      const first = m[6][0]?.[1];
      const key = `${m[0]}|${m[4]}`;
      if (pop.hidden || pop.dataset.key !== key) {
        pop.style.animation = "none";
        void pop.offsetWidth;
        pop.style.animation = "";
      }
      pop.dataset.key = key;
      pop.hidden = false;
      pop.style.left = `${phone ? R + pad : x}px`;
      pop.style.top = `${phone ? 0 : y}px`;
      const tx = phone ? "-50%" : x < 150 ? "-12%" : x > (R + pad) * 2 - 150 ? "-88%" : "-50%";
      const ty = phone ? "calc(-100% + 18px)" : y < 150 ? `${size / 2 + 10}px` : `calc(-100% - ${size / 2 + 10}px)`;
      pop.style.transform = `translate(${tx}, ${ty})`;
      pop.setAttribute("aria-label", m[0]);
      $("#pop-name").textContent = m[0];
      $("#pop-hanja").textContent = m[1] ?? "";
      $("#pop-dot").style.background = p.color;
      $("#pop-party").textContent = p.name;
      const tg = $("#pop-tag");
      tg.textContent = p.sideNow ?? "";
      tg.style.cssText = tagStyle(p.sideNow, p.color);
      $("#pop-seat").innerHTML = `${esc(m[2] === "비례대표" || m[2] === "전국구" ? m[2] : `${m[2]} 지역구`)}<br>${esc(`${dot(m[4])} ~ ${m[5] ? dot(m[5]) : ""}${how ? " · " + how : ""}`)}`;
      $("#pop-moved").textContent = first && first !== p.name ? `처음 소속 ${first}` : "";
      let k = 0, n = 0;
      seq.forEach((q, i) => { if (q === p && whoOf[i]) { n++; if (i <= selJ) k++; } });
      $("#pop-count").textContent = `${k} / ${n}`;
    }

    // the side panel
    const ruling = blocks.find((p) => p.sideNow === "여당");
    const partners = blocks.filter((p) => p.sideNow === "연립 여당");
    const whenTxt = A.now ? "지금" : `${ym(handleDay)} 기준`;
    const pres = eraAt ? eraAt.president : A.president;
    const asmRuling = !pres ? "정부 수립 전"
      : !eraAt || !eraAt.party ? `${whenTxt} ${pres} · 대통령 소속 정당 없음`
      : `${whenTxt} 대통령 ${pres} · 여당 ${eraAt.party}` + (ruling ? ` ${ruling.n}석` : "")
        + (partners.length ? ` + 연립 ${partners.map((p) => `${p.name} ${p.n}석`).join(", ")}` : eraAt.partners.length ? ` + 연립 ${eraAt.partners.join(", ")}` : "");
    $("#asm-title").textContent = I ? I.name : noAsm ? "국회 없음" : A.now ? `${A.n}대 국회 지금` : `${A.n}대 국회`;
    $("#asm-when").textContent = I ? `${dot(I.starts_on)} ~ ${dot(I.ends_on)} · 국회 권한 대행` : noAsm ? (lawBy ? `${why} · ${lawBy}` : why) : A.now ? `${dot(A.date)} 현재 소속` : step ? `${dot(handleDay)} 의석 · 재적 ${filled}` : `${dot(A.date)} 총선 직후`;
    const ar = $("#asm-ruling");
    ar.textContent = asmRuling;
    ar.title = asmRuling;
    $("#asm-prev").disabled = s.pick <= 0;
    $("#asm-next").disabled = s.pick >= H.length - 1;
    $("#asm-now").hidden = A.now;
    this.el.ghost.innerHTML = noAsm ? "" : `${A.n}<small>대</small>`;
    this.el.label.textContent = I ? `${I.name} · ${dot(handleDay)}` : noAsm ? `국회 없음 · ${dot(handleDay)}` : A.now ? `지금 의석 · ${dot(A.date)}` : step ? `${dot(handleDay)} 의석` : `총선 직후 의석 · ${dot(A.date)}`;
    hemi.setAttribute("aria-label", I ? `${handleDay} 국회 없음. ${I.name}가 국회 권한을 대신 행사함.` : noAsm ? `${handleDay} 국회 없음. ${why}.` : `${A.n}대 국회 의석 ${filled}석. ` + blocks.map((p) => `${p.name} ${p.n}`).join(", "));

    // the party list: an interim body has no parties, so its text stands there instead
    const rows = I ? [] : blocks;
    const L = phone ? 5 : 8;
    const cap = rows.length > L ? L - 1 : L;
    const items = rows.slice(0, cap).map((p) => ({ name: p.name, n: p.n, fill: p.color, side: p.sideNow, on: focus === p.name, dim: focus && focus !== p.name, pct: p.n / A.seats * 100, pick: true }));
    const rest = rows.slice(cap);
    if (rest.length) {
      const n = rest.reduce((a, p) => a + p.n, 0);
      items.push({ name: `그 밖 ${rest.length}개`, n, fill: "var(--gray)", pct: n / A.seats * 100 });
    }
    const emptyText = I ? `${I.summary}. ${I.members_note}.` : noAsm ? `${why}${lawBy ? `. 다음 국회가 열릴 때까지 ${lawBy.replace(" 행사", "을 행사했습니다")}.` : ""}` : "";
    const lg = this.el.legend;
    const lgKey = JSON.stringify([items, emptyText]);
    if (this.lgKey !== lgKey) {
      this.lgKey = lgKey;
      lg.classList.toggle("is-empty", !!emptyText);
      lg.innerHTML = emptyText ? `<li class="empty">${esc(emptyText)}</li>` : items.map((p, n) => `<li style="--i:${n}"><button type="button" ${p.pick ? `data-name="${esc(p.name)}"` : "disabled"} aria-pressed="${!!p.on}" style="opacity:${p.dim ? 0.45 : 1};${p.pick ? "" : "cursor:default"}">` +
        `<span class="bar" aria-hidden="true" style="width:${p.pct.toFixed(1)}%;background:${p.fill}"></span>` +
        `<span class="dot" aria-hidden="true" style="background:${p.fill}"></span>` +
        `<span class="nm"><span>${esc(p.name)}</span>${p.side ? `<span class="tag" style="${tagStyle(p.side, p.fill)}">${esc(p.side)}</span>` : ""}</span>` +
        `<b>${p.n}<small>석</small></b></button></li>`).join("");
    }

    // the axis: current assembly outlined, the bubble says when and who governed
    const sitting = H.some((h) => !h.now && h.start <= handleDay && (!h.end || handleDay < h.end));
    const who = eraAt ? `${eraAt.president}${eraAt.party ? " · " + eraAt.party : ""}${eraAt.partners.length ? " + " + eraAt.partners.join(", ") + " (연립)" : ""}` : "";
    this.handleWho = (sitting || A.now ? `${A.n}대 국회` : I ? `국회 없음 · ${I.name}` : noAsm && NO_ASM[A.n] ? `국회 없음 · ${NO_ASM[A.n][2]}` : "국회 없음") + (who ? ` · ${who}` : "");
    this.handleDate = A.now ? "지금" : ym(handleDay);
    for (const r of this.rows) for (const c of r.cells) c.classList.toggle("on", Number(c.dataset.n) === A.n);
    this.drawHandles();
  }
}


export async function startHero() {
  const hist = await once("/site-data/history.json");
  if (hist.ok) window.hero = new Hero(shapeHistory(hist.body));
  else $("#h-label").textContent = "의석 기록을 불러오지 못했어요";
}
