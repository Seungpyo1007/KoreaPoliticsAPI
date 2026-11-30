// KoreaPoliticsAPI homepage. Every figure and record here is a real fetch() of the static API
// served next to this file: /v1/... for records, /site-data/... for what the page alone needs
// (name index, one bundle per person, totals, verification counts).
"use strict";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (n) => Number(n).toLocaleString("ko-KR");
const dot = (d) => d.replaceAll("-", ".");

async function getJSON(path) {
  const t0 = performance.now();
  const r = await fetch(path);
  const text = await r.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* a 404 page */ }
  return { ok: r.ok && body !== null, status: r.status, ms: Math.round(performance.now() - t0), bytes: new Blob([text]).size, body };
}
// /v1/terms/president/16/2004-03-12 → v1/terms/president/16/2004-03-12/index.json
const fileOf = (path) => path.replace(/^\//, "").replace(/\/$/, "") + "/index.json";

// Restart a CSS animation class on an element.
function replay(el, cls) {
  if (!el || reduce) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// Frame-driven tween. The clock starts at the first frame (a frame's timestamp can be
// older than performance.now()), progress is clamped to 0..1, and a timer writes the end
// state in case frames stop coming (background tab).
function tween(dur, step) {
  let t0 = null, done = false;
  const end = () => { if (!done) { done = true; step(1); } };
  requestAnimationFrame(function tick(t) {
    if (done) return;
    if (t0 === null) t0 = t;
    const p = Math.max(0, Math.min(1, (t - t0) / dur));
    if (p >= 1) return end();
    if (step(p) === false) { done = true; return; }
    requestAnimationFrame(tick);
  });
  setTimeout(end, dur + 400);
}

function countUp(node, target, dur = 1300) {
  node.textContent = fmt(target);
  if (reduce) return;
  // hold the final width, so the unit after the number stays put while the digits climb
  node.style.display = "inline-block";
  node.style.textAlign = "right";
  node.style.minWidth = "";
  node.style.minWidth = `${node.getBoundingClientRect().width}px`;
  node.textContent = "0";
  tween(dur, (p) => { node.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3)))); });
}

const wait = (ms) => new Promise((res) => setTimeout(res, reduce ? 0 : ms));

// Swap an element's content: fade the old content out, put the new in, and ease the
// height from the old size to the new one so the page below glides instead of jumping.
async function swap(el, fill) {
  if (reduce || !el.animate) { fill(); return; }
  const from = el.getBoundingClientRect().height;
  const out = el.firstElementChild
    ? el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-4px)" }], { duration: 150, easing: "ease-in", fill: "forwards" })
    : null;
  // a timer, not out.finished: that promise can stall (background tabs, throttled frames)
  // and the new content must land regardless
  if (out) await new Promise((res) => setTimeout(res, 150));
  fill();
  out?.cancel();
  ease(el, from);
}

// Ease an element from an old height to the one it has now.
function ease(el, from) {
  if (reduce || !el.animate) return;
  const to = el.getBoundingClientRect().height;
  if (Math.abs(to - from) > 2) {
    el.animate([{ height: `${from}px`, overflow: "hidden" }, { height: `${to}px`, overflow: "hidden" }], { duration: 440, easing: "cubic-bezier(.2,.7,.2,1)" });
  }
}

// Skeleton bar.
const sk = (w, h = 12, extra = "") => `<i class="sk" style="width:${w}%;height:${h}px;${extra}"></i>`;

// The app's PartyLabel: the party's own colour behind its name, text picked by contrast;
// no colour → grey outline. The name is always there, so colour never carries meaning alone.
function lum(hex) {
  const c = hex.replace("#", "").match(/../g).map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
function partyTag(name, color) {
  if (!name) return "";
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return `<span class="party">${esc(name)}</span>`;
  const l = lum(color), white = ratio(l, 1), ink = ratio(l, lum("#1B2220"));
  const fg = white >= ink ? "#FFFFFF" : "#1B2220";
  return `<span class="party" style="background:${color};border-color:${color};color:${fg}">${esc(name)}</span>`;
}

// Segmented control with the sliding white pill.
function segment(root, onPick) {
  const pill = $(".seg-pill", root);
  const place = (btn) => {
    if (!btn || !pill) return;
    pill.style.width = btn.offsetWidth + "px";
    pill.style.transform = `translateX(${btn.offsetLeft}px)`;
  };
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !root.contains(b)) return;
    $$("button", root).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    place(b);
    onPick(b);
  });
  const edges = () => {
    root.classList.toggle("more-l", root.scrollLeft > 2);
    root.classList.toggle("more-r", root.scrollLeft + root.clientWidth < root.scrollWidth - 2);
  };
  root.addEventListener("scroll", edges, { passive: true });
  const sync = () => {
    const b = $('button[aria-selected="true"]', root);
    place(b);
    if (b && root.scrollWidth > root.clientWidth) {
      const l = b.offsetLeft, r = l + b.offsetWidth;
      if (l < root.scrollLeft || r > root.scrollLeft + root.clientWidth) root.scrollLeft = l - 24;
    }
    edges();
  };
  addEventListener("resize", sync);
  if (document.fonts) document.fonts.ready.then(sync);
  return sync;
}

// ---------- sections animate in as they arrive ----------
// First arrival: .in is added as a section scrolls into view, and its hook runs.
const seenHooks = new Map();
const onSeen = (el, f) => { seenHooks.set(el, f); if (el.classList.contains("in")) f(); };
const seen = new IntersectionObserver((es) => {
  for (const e of es) {
    if (e.isIntersecting && !e.target.classList.contains("in")) {
      e.target.classList.add("in");
      seenHooks.get(e.target)?.();
    }
  }
}, { rootMargin: "0px 0px -12% 0px" });
// Coming back: when a section you were on before becomes the current one again (by the
// top menu or by scrolling), its entry plays once more.
function replayEntry(el) {
  if (reduce) return;
  el.classList.remove("in");
  void el.offsetWidth;
  el.classList.add("in");
  seenHooks.get(el)?.();
}
$$(".sec").forEach((el) => seen.observe(el));

// ---------- top bar and floating capsule ----------
(function chrome() {
  const f = $("#fab"), hero = $(".hero"), nav = $("#nav");
  new IntersectionObserver(([e]) => f.classList.toggle("away", e.isIntersecting)).observe(hero);
  const onScroll = () => nav.classList.toggle("stuck", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  // highlight the nav link of the section in view
  // The current section is the last one whose top has passed 40% of the screen. The nav
  // pill follows it, and a section that was current before replays its entry on return.
  const links = new Map($$(".links a").map((a) => [a.getAttribute("href").slice(1), a]));
  const pill = $(".nav-pill");
  const house = $("#house");
  const marks = [hero, ...$$(".sec[id]")];
  const visited = new Set();
  let active = null, current = null, ticking = false, jump = null;
  const keyOf = (el) => (el === hero ? "top" : el.id);
  const entryOf = (el) => (el === hero ? house : el);
  // a jump from the top menu (or the wordmark) always plays the target's entry
  $$(".links a, .brand").forEach((a) => a.addEventListener("click", () => {
    jump = a.getAttribute("href").slice(1);
    if (current && keyOf(current) === jump) { jump = null; replayEntry(entryOf(current)); }
  }));
  const place = () => {
    links.forEach((a, id) => a.classList.toggle("on", id === active));
    const a = links.get(active);
    if (!a) { pill.style.opacity = "0"; return; }
    pill.style.opacity = "1";
    pill.style.width = `${a.offsetWidth}px`;
    pill.style.transform = `translateX(${a.offsetLeft}px)`;
  };
  const check = () => {
    ticking = false;
    const line = innerHeight * 0.4;
    let el = hero;
    for (const m of marks) if (m.getBoundingClientRect().top <= line) el = m;
    if (el === current) return;
    const prev = current;
    current = el;
    active = el === hero ? null : el.id;
    place();
    if (prev && (visited.has(el) || jump === keyOf(el))) replayEntry(entryOf(el));
    if (jump === keyOf(el)) jump = null;
    visited.add(el);
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
  addEventListener("resize", () => { place(); check(); });
  check();
  if (document.fonts) document.fonts.ready.then(place);
})();

// ---------- totals ----------
(async function totals() {
  try {
    const { body } = await getJSON("site-data/summary.json");
    const sec = $("#k-total").closest(".sec");
    const run = () => {
      countUp($('[data-total="terms"]'), body.terms, 1600);
      countUp($('[data-total="people"]'), body.people, 1300);
    };
    const t = body.terms_by_type;
    const kinds = [
      ["국회의원", t.assembly ?? 0],
      ["단체장", (t["local-head"] ?? 0) + (t["metro-head"] ?? 0)],
      ["국회의장단", (t.speaker ?? 0) + (t["deputy-speaker"] ?? 0)],
      ["대통령·국무총리", (t.president ?? 0) + (t["prime-minister"] ?? 0)],
    ];
    $("#kinds").innerHTML = kinds.map(([k, n]) =>
      `<li><span>${k}</span><span class="kbar"><i style="width:${(n / body.terms) * 100}%"></i></span><b>${fmt(n)}</b></li>`).join("");
    onSeen(sec, run);
    drawSeats(body.assemblies);
  } catch { /* the numbers written in the page stay */ }
})();

// ---------- today's seats: hemicycle of the current assembly ----------
// One dot per seat in 10 rows. Seats are ordered left to right by angle and handed out to the
// parties in the order site-data/seats.json gives. The empty seats rise from both ends and meet
// at the top, then the party colours follow the same path.
(async function house() {
  const { ok, body } = await getJSON("site-data/seats.json");
  if (!ok) return;
  const NS = "http://www.w3.org/2000/svg";
  const svg = $("#hemi svg");
  const R = 320, size = 17, pad = size, cx = R + pad, cy = R + pad;
  const rows = 10, r0 = 0.38; // the gap along a row (~24px) stays close to the gap between rows (~22px)
  const radii = Array.from({ length: rows }, (_, i) => r0 + (1 - r0) * i / (rows - 1));
  const sum = radii.reduce((a, b) => a + b, 0);
  const raw = radii.map((r) => (r / sum) * body.seats);
  const per = raw.map(Math.floor);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0])
    .slice(0, body.seats - per.reduce((a, b) => a + b, 0)).forEach(([, i]) => per[i]++);
  const seats = radii.flatMap((r, k) =>
    Array.from({ length: per[k] }, (_, j) => ({ t: Math.PI - (Math.PI * j) / (per[k] - 1), r, k })))
    .sort((a, b) => b.t - a.t || b.r - a.r);

  // blocks left to right; the empty seats go just before the last block
  const order = body.blocks.map((b, i) => ({ ...b, key: String(i) }));
  if (body.vacant > 0) {
    order.splice(order.length - 1, 0, { key: "vacant", name: "빈자리", count: body.vacant, vacant: true });
  }
  const owner = order.flatMap((b) => Array(b.count).fill(b));
  const colorOf = (b) => b.color ?? "var(--n500)";

  const circle = (cls, x, y, r, d, extra = {}) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("class", cls);
    c.setAttribute("cx", x.toFixed(1));
    c.setAttribute("cy", y.toFixed(1));
    c.setAttribute("r", r);
    c.style.setProperty("--d", `${d}ms`);
    for (const [k, v] of Object.entries(extra)) c.setAttribute(k, v);
    return c;
  };
  const back = document.createDocumentFragment(), front = document.createDocumentFragment();
  seats.forEach((s, i) => {
    const x = cx + s.r * R * Math.cos(s.t), y = cy - s.r * R * Math.sin(s.t);
    const fromEnd = Math.min(s.t, Math.PI - s.t) / (Math.PI / 2);
    const b = owner[i];
    back.append(circle("seat-e", x, y, size / 2 - 0.75, Math.round(fromEnd * 850 + s.k * 12)));
    const d = Math.round(1300 + fromEnd * 1300 + s.k * 12);
    front.append(b.vacant
      ? circle("seat-v", x, y, size / 2 - 0.75, d)
      : circle("seat-f", x, y, size / 2, d, { fill: colorOf(b), "data-k": b.key }));
  });
  const line = document.createElementNS(NS, "line");
  line.setAttribute("class", "maj-line");
  line.setAttribute("x1", cx);
  line.setAttribute("x2", cx);
  line.setAttribute("y1", 0);
  line.setAttribute("y2", (cy - r0 * R + pad).toFixed(1));
  svg.replaceChildren(back, front, line);

  const filled = body.blocks.reduce((a, b) => a + b.count, 0);
  const [first, second] = body.blocks.filter((b) => b.party_id).sort((a, b) => b.count - a.count);
  $("#house-label").textContent = `${body.assembly}대 국회 지금 의석`;
  $("#h-house").textContent = `${first.name} ${first.count}석, ${second.name} ${second.count}석`;
  $("#hemi-n").textContent = fmt(filled);
  $("#hemi-sub").textContent = `정원 ${body.seats} · 빈자리 ${body.vacant}`;
  $("#maj").textContent = `과반 ${body.majority}`;
  $("#maj").hidden = false;
  $("#hemi-mid").hidden = false;
  svg.setAttribute("aria-label", `${body.assembly}대 국회 의석 ${filled}석: ` +
    order.map((b) => `${b.name} ${b.count}`).join(", "));
  $("#hemi-basis").innerHTML = `${dot(body.as_of)} 국회 열린국회정보 현역 의원 명단 기준
    (<a href="/v1/affiliations/${body.assembly}">/v1/affiliations/${body.assembly}</a>).
    의석이 가장 많은 당을 왼쪽 끝, 두 번째 당을 오른쪽 끝에 둡니다.`;

  // legend: biggest first; pressing a party leaves only its dots
  const legend = $("#hemi-legend");
  let focus = null;
  const dots = $$(".seat-f", svg);
  const setFocus = (key) => {
    focus = focus === key ? null : key;
    legend.classList.toggle("focus", focus !== null);
    $$("button", legend).forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.k === focus)));
    dots.forEach((c) => c.classList.toggle("dim", focus !== null && c.dataset.k !== focus));
  };
  legend.innerHTML = [...order].sort((a, b) => b.count - a.count).map((b, i) =>
    `<li style="--d:${2500 + i * 60}ms"><button type="button" aria-pressed="false" data-k="${b.key}"${b.vacant ? " disabled" : ""}>` +
    `<i${b.vacant ? ' class="vac"' : ` style="background:${colorOf(b)}"`}></i><span>${esc(b.name)}</span><b>${b.count}</b></button></li>`
  ).join("");
  legend.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (btn && !btn.disabled) setFocus(btn.dataset.k);
  });
  $("#hemi-replay").addEventListener("click", () => {
    if (focus !== null) setFocus(focus);
    replayEntry($("#house"));
  });
})();

// ---------- seats per assembly: the history screen's line chart ----------
// Drawn at the figure's real width so text keeps its size; redrawn (without motion) on resize.
function drawSeats(list) {
  const fig = $("#seats"), svg = $("svg", fig);
  let picked = null;
  function draw() {
    const W = Math.max(300, Math.round(fig.clientWidth || 720)), wide = W >= 760;
    const H = wide ? 300 : 220, L = 20, R = 20, T = 34, B = 34;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const max = Math.max(...list.map((a) => a.seats)), min = Math.min(...list.map((a) => a.seats));
    const lo = Math.floor((min - 20) / 50) * 50, hi = Math.ceil((max + 10) / 50) * 50;
    const x = (i) => L + (i * (W - L - R)) / (list.length - 1);
    const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
    const pts = list.map((a, i) => [x(i), y(a.seats)]);
    const label = (n) => (n === 1 ? "제헌" : wide ? `${n}대` : `${n}`);
    const marks = new Set([0, list.length - 1, ...list.map((_a, i) => i).filter((i) => list[i].seats === max || list[i].seats === min)]);
    const lastX = { top: -1e9, bottom: -1e9 };
    const gap = 30;
    let s = "";
    for (let v = lo; v <= hi; v += 50) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`;
    s += `<path class="line" d="M${pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join("L")}"/>`;
    list.forEach((a, i) => {
      const [px, py] = pts[i];
      const delay = reduce ? 0 : 0.25 + (i / list.length) * 1.5;
      const on = String(a.number) === picked ? " on" : "";
      s += `<circle class="dot${on}" cx="${px}" cy="${py}" r="5" style="animation-delay:${delay}s" data-n="${a.number}"><title>${a.number === 1 ? "제헌" : a.number + "대"} 국회 ${a.seats}석</title></circle>`;
      s += `<circle class="hit" cx="${px}" cy="${py}" r="14" data-n="${a.number}"/>`;
      const prev = list[i - 1]?.seats, next = list[i + 1]?.seats;
      const low = prev !== undefined && next !== undefined && a.seats <= prev && a.seats <= next && (a.seats < prev || a.seats < next);
      const side = low ? "bottom" : "top";
      const want = wide || marks.has(i);
      if (want && px - lastX[side] >= gap) {
        lastX[side] = px;
        s += `<text class="val" x="${px}" y="${low ? py + 22 : py - 13}" text-anchor="middle" style="animation-delay:${delay}s">${a.seats}</text>`;
      }
      if (wide || i % 3 === 0 || i === list.length - 1) s += `<text x="${px}" y="${H - 8}" text-anchor="middle">${label(a.number)}</text>`;
    });
    svg.innerHTML = s;
    const line = $(".line", svg);
    const len = line.getTotalLength();
    line.style.strokeDasharray = len;
    line.style.setProperty("--len", len);
  }
  draw();
  const sec = fig.closest(".sec");
  const go = () => replay(fig, "go");
  onSeen(sec, go);
  let lastW = fig.clientWidth, t;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (fig.clientWidth !== lastW) { lastW = fig.clientWidth; fig.classList.remove("go"); draw(); } }, 150);
  });
  svg.addEventListener("click", (e) => {
    const c = e.target.closest("[data-n]");
    if (!c) return;
    picked = picked === c.dataset.n ? null : c.dataset.n;
    $$(".dot", svg).forEach((d) => d.classList.toggle("on", d.dataset.n === picked));
    if (picked) viewer.open("assemblies", picked, true);
  });
}

// ---------- person ----------
(function person() {
  const q = $("#q"), list = $("#results"), card = $("#card"), quick = $("#quick");
  const HOW = { elected: "당선", "by-election": "재보궐 당선", succession: "승계", appointed: "임명", acting: "권한대행" };
  const QUICK = ["go-geon-1938", "i-jaemyeong-1964", "bak-jeonghui-1917", "o-sehun-1961", "gim-hyeokgyu-1939", "heo-jeong-1896"];
  let index = [], view = "tl", current = null, seq = 0;
  const EMPTY = `<div class="p-empty"><p class="hand">사람을 고르면 여기에 기록이 펼쳐져요</p><p class="small">이름이나 한자로 찾거나 위의 이름을 눌러 보세요. 같은 이름을 한 번 더 누르면 접힙니다.</p></div>`;
  const SKELETON = () => `
    <div class="p-head sk-row"><div class="portrait sk-block"></div><div>${sk(55, 30)}${sk(38, 14, "margin-top:12px")}</div></div>
    <div class="stat3 sk-row" style="animation-delay:.06s">${[50, 70, 45].map((w) => `<div>${sk(w, 32)}${sk(35, 10, "margin-top:10px")}</div>`).join("")}</div>
    <div class="sk-row sk-seg" style="animation-delay:.1s"></div>
    <div id="p-body"><ol class="tl sk-tl">${[62, 48, 70, 54].map((w, i) => `
      <li class="sk-row" style="animation-delay:${0.12 + i * 0.07}s"><span class="yr">${sk(80, 20)}</span><span class="node"></span><div class="what">${sk(w, 14)}${sk(w - 18, 10, "margin-top:10px")}</div></li>`).join("")}</ol></div>`;
  onSeen($("#person"), () => {
    if (!current) return;
    replay(card, "swap");
    replay($(".tl, .spans", card), "go");
    $$("[data-cu]", card).forEach((n) => countUp(n, +n.dataset.cu, 700));
  });
  const press = (id) => $$("button", quick).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));

  function search(text) {
    const t = text.trim();
    if (!t) { list.innerHTML = ""; return; }
    const head = index.filter((r) => r[1].startsWith(t) || (r[3] && r[3].startsWith(t)));
    const rest = index.filter((r) => !head.includes(r) && (r[1].includes(t) || (r[3] && r[3].includes(t))));
    const all = [...head, ...rest].slice(0, 12);
    list.innerHTML = all.length
      ? all.map(([id, name, year, hanja, n]) => `<li><button type="button" data-id="${esc(id)}"><span>${esc(name)}${hanja ? ` <small>${esc(hanja)}</small>` : ""}</span><small>${year ?? "생년 미상"} · 임기 ${n}건</small></button></li>`).join("")
      : '<li class="empty">맞는 이름이 없습니다</li>';
  }

  function timeline(terms) {
    return `<ol class="tl">${terms.map((t, i) => `
      <li style="animation-delay:${0.15 + i * 0.08}s">
        <span class="yr">${t.starts_on.slice(0, 4)}</span>
        <span class="node${t.how === "acting" ? " acting" : ""}" style="animation-delay:${0.2 + i * 0.08}s"></span>
        <div class="what">
          <b>${esc(t.title)}</b>
          <span>${dot(t.starts_on)} ~ ${t.ends_on ? dot(t.ends_on) : "현재"} · ${HOW[t.how] ?? esc(t.how)}</span>
          <div class="tags">${partyTag(t.party, t.party_color)}<a href="#open" data-open="terms/${esc(t.path)}">원본 레코드</a></div>
        </div>
      </li>`).join("")}</ol>`;
  }
  function spans(terms) {
    const now = new Date().getFullYear();
    const from = Math.min(...terms.map((t) => +t.starts_on.slice(0, 4)), now - 4);
    const span = Math.max(now + 1 - from, 4);
    const pos = (d) => ((new Date(d) - new Date(`${from}-01-01`)) / (span * 365.25 * 864e5)) * 100;
    const step = span > 40 ? 10 : span > 16 ? 5 : 2;
    const ticks = [];
    for (let y = Math.ceil(from / step) * step; y <= now; y += step) ticks.push(y);
    return `<div class="axis" aria-hidden="true">${ticks.map((y) => `<span style="left:${pos(`${y}-01-01`)}%">${y}</span>`).join("")}</div>
      <ol class="spans">${terms.map((t, i) => {
        const l = Math.max(0, pos(t.starts_on)), r = pos(t.ends_on ?? `${now}-12-31`);
        return `<li style="animation-delay:${i * 0.06}s"><div class="row"><b>${esc(t.title)}</b><span>${dot(t.starts_on)} ~ ${t.ends_on ? dot(t.ends_on) : "현재"}</span></div>
          <div class="lane"><i class="${t.how === "acting" ? "acting" : ""}" style="left:${l}%;width:${Math.max(r - l, 0.5)}%;animation-delay:${0.1 + i * 0.06}s"></i></div></li>`;
      }).join("")}</ol>`;
  }
  function drawBody() {
    const body = $("#p-body", card);
    if (!body || !current) return;
    // only a switch eases; the first draw is part of the card's own swap, which measures it
    const from = body.firstElementChild ? body.getBoundingClientRect().height : null;
    body.innerHTML = current.terms.length ? (view === "tl" ? timeline(current.terms) : spans(current.terms)) : '<p class="empty">임기 기록이 없습니다.</p>';
    if (from !== null) ease(body, from);
    replay($(view === "tl" ? ".tl" : ".spans", body), "go");
  }

  async function close() {
    const my = ++seq;
    current = null;
    press(null);
    await swap(card, () => { if (my === seq) card.innerHTML = EMPTY; });
  }

  async function show(id) {
    const my = ++seq;
    press(id);
    const t0 = performance.now();
    await swap(card, () => { card.innerHTML = SKELETON(); });
    let res;
    try { res = await getJSON(`site-data/person/${id}.json`); } catch { res = { ok: false }; }
    await wait(Math.max(0, 520 - (performance.now() - t0)));
    if (my !== seq) return;
    if (!res.ok) { await swap(card, () => { card.innerHTML = '<p class="empty">이 사람의 기록을 불러오지 못했습니다.</p>'; }); return; }
    current = res.body;
    const { person: p, photo, terms, committees, outside_posts, overseas_trips } = current;
    const last = terms[terms.length - 1];
    const first = terms[0];
    const extra = committees || outside_posts || overseas_trips;
    const html = `
      <div class="p-head">
        <div class="portrait" aria-hidden="true">${esc(p.name.slice(0, 1))}${photo ? `<img src="${esc(photo.url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</div>
        <div>
          <h3 class="p-name">${esc(p.name)}${p.name_hanja ? `<small>${esc(p.name_hanja)}</small>` : ""}</h3>
          <div class="tags">
            ${last ? partyTag(last.party, last.party_color) : ""}
            ${last ? `<span class="role">${esc(last.title.split(" ").slice(-1)[0])}</span>` : ""}
            <span class="small">${p.birth_year ? p.birth_year + "년생" : "생년 미상"}${p.name_en ? " · " + esc(p.name_en) : ""}</span>
          </div>
          ${photo ? `<p class="credit">사진 ${photo.source ? `<a href="${esc(photo.source)}" target="_blank" rel="noopener">${esc(photo.attribution)}</a>` : esc(photo.attribution)}</p>` : ""}
        </div>
      </div>
      <div class="stat3">
        <div><b><span data-cu="${terms.length}">${terms.length}</span><small>건</small></b><span>임기</span></div>
        <div><b>${first ? first.starts_on.slice(0, 4) : "—"}</b><span>첫 임기</span></div>
        <div><b>${extra ? `<span data-cu="${committees}">${committees}</span><small>건</small>` : "—"}</b><span>위원회 경력</span></div>
      </div>
      <div class="seg" id="pview" role="tablist" aria-label="보기 방식">
        <span class="seg-pill" aria-hidden="true"></span>
        <button type="button" role="tab" data-v="tl" aria-selected="${view === "tl"}">연표</button>
        <button type="button" role="tab" data-v="span" aria-selected="${view === "span"}">기간</button>
        <button type="button" role="tab" data-v="json">레코드로 보기</button>
      </div>
      <div id="p-body"></div>`;
    await swap(card, () => {
      card.innerHTML = html;
      // a photo that no longer loads leaves the initial underneath, and its credit goes too
      const img = $(".portrait img", card);
      const drop = () => { img.remove(); $(".credit", card)?.remove(); };
      if (img) {
        img.addEventListener("error", drop);
        if (img.complete && img.naturalWidth === 0 && img.currentSrc) drop();
      }
      const pv = $("#pview", card);
      const sync = segment(pv, (b) => {
        if (b.dataset.v === "json") {
          viewer.open("people", p.id, true);
          // the record opens below; the pill glides back to the view still on screen
          setTimeout(() => {
            $$("button", pv).forEach((x) => x.setAttribute("aria-selected", String(x.dataset.v === view)));
            sync();
          }, 380);
          return;
        }
        view = b.dataset.v;
        drawBody();
      });
      sync();
      drawBody();
    });
    replay(card, "swap");
    $$("[data-cu]", card).forEach((n) => countUp(n, +n.dataset.cu, 700));
  }

  list.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-id]");
    if (!b) return;
    list.innerHTML = "";
    q.value = "";
    show(b.dataset.id);
  });
  q.addEventListener("input", () => search(q.value));
  document.addEventListener("click", (e) => { if (!e.target.closest(".finder")) list.innerHTML = ""; });
  q.addEventListener("keydown", (e) => { if (e.key === "Escape") list.innerHTML = ""; });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("button[data-id]", list)?.click(); } });
  quick.addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]");
    if (!b) return;
    if (b.getAttribute("aria-pressed") === "true") close(); else show(b.dataset.id);
  });

  (async () => {
    card.innerHTML = SKELETON();
    try {
      const { body } = await getJSON("site-data/people.json");
      index = body.results;
      const names = new Map(index.map((r) => [r[0], r[1]]));
      const ids = QUICK.filter((id) => names.has(id));
      quick.innerHTML = ids.map((id) => `<button type="button" data-id="${id}" aria-pressed="false">${esc(names.get(id))}</button>`).join("");
      show(ids[0] ?? index[0][0]);
    } catch {
      card.innerHTML = '<p class="empty">이름 목록을 불러오지 못했습니다.</p>';
    }
  })();
})();

// ---------- record viewer ----------
const viewer = (() => {
  const TYPES = [
    ["terms", "임기", ["president/16/2004-03-12", "metro-head/11/2026-07-01", "assembly/nec-0bd970c0/2024-05-30"]],
    ["people", "사람", ["go-geon-1938", "i-jaemyeong-1964"]],
    ["offices", "자리", ["president/16", "local-head/11110"]],
    ["parties", "정당", ["gungminui-him", "deobureo-minjudang"]],
    ["assemblies", "국회", ["22", "1"]],
    ["events", "연표", ["2024-12-14_impeachment"]],
    ["committees", "위원회", ["i-jaemyeong-1964"]],
    ["research_groups", "연구단체", ["22-001"]],
  ];
  const seg = $("#types"), rid = $("#rid"), prefix = $("#path-prefix"), ex = $("#ex");
  const sheet = $("#sheet"), bodyEl = $("#sheet-body"), status = $("#sheet-status"), curl = $("#curl");
  let type = "terms", mode = "table", last = null, seq = 0;
  const IDLE = `<div class="res-empty"><p class="hand">예시를 고르거나 id를 넣고 열어 보세요</p></div>`;
  const SKELETON = () => mode === "json"
    ? `<div class="json sk-json">${[30, 52, 44, 60, 38, 66, 48, 26].map((w, i) => `<div class="sk-row" style="animation-delay:${i * 0.05}s">${sk(w, 11)}</div>`).join("")}</div>`
    : `<ul class="kv sk-kv">${[40, 55, 30, 45, 35, 62, 28, 50].map((w, i) => `<li class="sk-row" style="animation-delay:${i * 0.05}s"><span>${sk(70, 10)}</span><span class="v">${sk(w, 13)}</span></li>`).join("")}</ul>`;

  seg.insertAdjacentHTML("beforeend", TYPES.map(([t, label]) => `<button type="button" role="tab" data-t="${t}" aria-selected="${t === type}">${label}</button>`).join(""));
  const syncTypes = segment(seg, (b) => pick(b.dataset.t));
  const syncView = segment($("#view"), (b) => { mode = b.dataset.view; render(); });

  function pick(t, id) {
    type = t;
    prefix.textContent = `/v1/${t}/`;
    const exs = TYPES.find((x) => x[0] === t)?.[2] ?? [];
    rid.value = id ?? exs[0] ?? "";
    ex.innerHTML = exs.map((e) => `<button type="button" data-id="${esc(e)}">${esc(e)}</button>`).join("");
    $$("button", seg).forEach((b) => b.setAttribute("aria-selected", String(b.dataset.t === t)));
    syncTypes();
  }

  function value(v) {
    if (v === null || v === undefined) return '<span class="null">null</span>';
    if (typeof v === "string") return /^https?:\/\//.test(v) ? `<a href="${esc(v)}" title="${esc(decodeURI(v))}" rel="noopener nofollow">${esc(decodeURI(v))}</a>` : esc(v);
    if (typeof v !== "object") return esc(String(v));
    if (Array.isArray(v)) {
      if (!v.length) return '<span class="null">[]</span>';
      if (v.every((x) => typeof x !== "object")) return `<span class="list">${v.slice(0, 8).map(value).map((x) => `<span>${x}</span>`).join("")}${v.length > 8 ? `<span class="null">… ${v.length - 8}개 더</span>` : ""}</span>`;
      return `<span class="null">항목 ${v.length}개 · JSON 탭에서 보기</span>`;
    }
    return `<span class="null">{ ${Object.keys(v).slice(0, 4).map(esc).join(", ")}${Object.keys(v).length > 4 ? ", …" : ""} }</span>`;
  }
  function json(v, ind = 0) {
    const pad = "  ".repeat(ind);
    if (v === null) return '<span class="b">null</span>';
    if (typeof v === "boolean" || typeof v === "number") return `<span class="b">${v}</span>`;
    if (typeof v === "string") return `<span class="s">"${esc(v)}"</span>`;
    if (Array.isArray(v)) return v.length ? "[\n" + v.map((x) => pad + "  " + json(x, ind + 1)).join(",\n") + "\n" + pad + "]" : "[]";
    const k = Object.keys(v);
    return k.length ? "{\n" + k.map((key) => `${pad}  <span class="k">"${esc(key)}"</span>: ${json(v[key], ind + 1)}`).join(",\n") + "\n" + pad + "}" : "{}";
  }
  let gen = 0;
  async function render() {
    if (!last) return;
    const my = ++gen;
    const html = !last.ok
      ? `<p class="empty empty-res">이 주소에는 레코드가 없습니다. id를 확인하거나 위 예시를 눌러 보세요.</p>`
      : mode === "json"
      ? `<pre class="json">${json(last.body)}</pre>`
      : `<ul class="kv">${Object.entries(last.body).map(([k, v], i) => `<li style="animation-delay:${i * 0.035}s"><span>${esc(k)}</span><span class="v">${value(v)}</span></li>`).join("")}</ul>`;
    await swap(bodyEl, () => { if (my === gen) bodyEl.innerHTML = html; });
    if (my === gen) replay(sheet, "swap");
  }

  function idle() {
    ++seq; ++gen;
    last = null;
    $$("button", ex).forEach((b) => b.setAttribute("aria-pressed", "false"));
    rid.value = "";
    curl.textContent = `curl -s ${location.origin}/v1/${type}/`;
    sheet.dataset.state = "idle";
    status.innerHTML = '<i class="res-dot" aria-hidden="true"></i><b>응답</b><span>요청 전</span>';
    swap(bodyEl, () => { bodyEl.innerHTML = IDLE; });
  }

  async function send() {
    const my = ++seq;
    ++gen;
    const id = rid.value.trim().replace(/^\/|\/$/g, "");
    const path = `/v1/${type}${id ? "/" + id : ""}`;
    curl.textContent = `curl -s ${location.origin}${path}`;
    $$("button", ex).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    sheet.dataset.state = "loading";
    status.innerHTML = '<i class="res-dot" aria-hidden="true"></i><b>GET</b><span>응답 받는 중</span>';
    const t0 = performance.now();
    swap(bodyEl, () => { bodyEl.innerHTML = SKELETON(); });
    let res;
    try { res = await getJSON(fileOf(path)); } catch { res = { ok: false, status: 0 }; }
    await wait(Math.max(0, 560 - (performance.now() - t0)));
    if (my !== seq) return;
    last = res;
    sheet.dataset.state = last.ok ? "ok" : "err";
    status.innerHTML = last.ok
      ? `<i class="res-dot" aria-hidden="true"></i><b>200 OK</b><span>${last.ms} ms · ${fmt(last.bytes)} B</span>`
      : `<i class="res-dot" aria-hidden="true"></i><b>${last.status || "연결 안 됨"}</b><span>${last.status === 404 ? "없는 레코드" : "요청 실패"}</span>`;
    if (last.ok && Array.isArray(last.body?.results) && last.body.results.length > 3) {
      last = { ...last, body: { count: last.body.count, results: [...last.body.results.slice(0, 3), `… ${fmt(last.body.results.length - 3)}개 더`] } };
    }
    render();
  }

  $("#ask").addEventListener("submit", (e) => { e.preventDefault(); send(); });
  ex.addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]");
    if (!b) return;
    if (b.getAttribute("aria-pressed") === "true") { idle(); return; }
    rid.value = b.dataset.id;
    send();
  });
  $("#copy").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    // keep the width, so the button does not shrink under the pointer while it says 복사함
    btn.style.minWidth ||= `${btn.offsetWidth}px`;
    try { await navigator.clipboard.writeText(curl.textContent); btn.textContent = "복사함"; }
    catch { getSelection().selectAllChildren(curl); btn.textContent = "선택함"; }
    setTimeout(() => (btn.textContent = "curl 복사"), 1600);
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-open]");
    if (!a) return;
    e.preventDefault();
    const [t, ...rest] = a.dataset.open.split("/");
    open(t, rest.join("/"), true);
  });

  function open(t, id, scroll) {
    if (!TYPES.some((x) => x[0] === t)) TYPES.push([t, t, []]);
    pick(t, id);
    send();
    if (scroll) $("#open").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  pick("terms");
  syncView();
  send();
  return { open };
})();

// ---------- verification bars ----------
(async function check() {
  const LABEL = { term: "임기", office: "자리", person: "정치인", pledge: "공약", committee: "위원회 경력", photo: "사진 기록", party: "정당" };
  const ul = $("#status");
  try {
    const { body } = await getJSON("site-data/status.json");
    ul.innerHTML = Object.keys(LABEL).filter((k) => body[k]).map((k) => {
      const { green: g, yellow: y } = body[k], tot = g + y || 1;
      return `<li><span>${LABEL[k]}</span><span class="track"><i class="g" style="width:${(g / tot) * 100}%"></i><i class="y" style="width:${(y / tot) * 100}%"></i></span><b>${Math.floor((g / tot) * 100)}%</b></li>`;
    }).join("");
    const sec = ul.closest(".sec");
    if (sec.classList.contains("in")) replay(sec, "in");
  } catch {
    ul.innerHTML = '<li class="empty">검증 상태를 불러오지 못했습니다.</li>';
  }
})();
