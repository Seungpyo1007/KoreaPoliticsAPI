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

function countUp(node, target, dur = 1300) {
  if (reduce) { node.textContent = fmt(target); return; }
  const t0 = performance.now();
  (function tick(t) {
    const p = Math.min(1, (t - t0) / dur);
    node.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(tick);
  })(t0);
}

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
const seen = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); onSeen(e.target); }
}, { rootMargin: "0px 0px -12% 0px" });
const seenHooks = new Map();
function onSeen(el) { const f = seenHooks.get(el); if (f) f(); }
$$(".sec").forEach((s) => seen.observe(s));

// ---------- top bar and floating capsule ----------
(function chrome() {
  const f = $("#fab"), hero = $(".hero"), nav = $("#nav");
  new IntersectionObserver(([e]) => f.classList.toggle("away", e.isIntersecting)).observe(hero);
  const onScroll = () => nav.classList.toggle("stuck", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  // highlight the nav link of the section in view
  const links = new Map($$(".links a").map((a) => [a.getAttribute("href").slice(1), a]));
  const spy = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) links.forEach((a, id) => a.classList.toggle("on", id === e.target.id));
  }, { rootMargin: "-45% 0px -50% 0px" });
  links.forEach((_a, id) => { const el = document.getElementById(id); if (el) spy.observe(el); });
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
    if (sec.classList.contains("in")) run(); else seenHooks.set(sec, run);
    drawSeats(body.assemblies);
  } catch { /* the numbers written in the page stay */ }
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
  if (sec.classList.contains("in")) go(); else seenHooks.set(sec, go);
  let lastW = fig.clientWidth, t;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (fig.clientWidth !== lastW) { lastW = fig.clientWidth; fig.classList.remove("go"); draw(); } }, 150);
  });
  svg.addEventListener("click", (e) => {
    const c = e.target.closest("[data-n]");
    if (!c) return;
    picked = c.dataset.n;
    $$(".dot", svg).forEach((d) => d.classList.toggle("on", d.dataset.n === picked));
    viewer.open("assemblies", picked, true);
  });
}

// ---------- person ----------
(function person() {
  const q = $("#q"), list = $("#results"), card = $("#card"), quick = $("#quick");
  const HOW = { elected: "당선", "by-election": "재보궐 당선", succession: "승계", appointed: "임명", acting: "권한대행" };
  const QUICK = ["go-geon-1938", "i-jaemyeong-1964", "bak-jeonghui-1917", "o-sehun-1961", "gim-hyeokgyu-1939", "heo-jeong-1896"];
  let index = [], view = "tl", current = null;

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
    body.innerHTML = current.terms.length ? (view === "tl" ? timeline(current.terms) : spans(current.terms)) : '<p class="empty">임기 기록이 없습니다.</p>';
    replay($(view === "tl" ? ".tl" : ".spans", body), "go");
  }

  async function show(id) {
    $$("button", quick).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    let res;
    try { res = await getJSON(`site-data/person/${id}.json`); } catch { res = { ok: false }; }
    if (!res.ok) { card.innerHTML = '<p class="empty">이 사람의 기록을 불러오지 못했습니다.</p>'; return; }
    current = res.body;
    const { person: p, terms, committees, outside_posts, overseas_trips } = current;
    const last = terms[terms.length - 1];
    const first = terms[0];
    const extra = committees || outside_posts || overseas_trips;
    card.innerHTML = `
      <div class="p-head">
        <div class="portrait" aria-hidden="true">${esc(p.name.slice(0, 1))}</div>
        <div>
          <h3 class="p-name">${esc(p.name)}${p.name_hanja ? `<small>${esc(p.name_hanja)}</small>` : ""}</h3>
          <div class="tags">
            ${last ? partyTag(last.party, last.party_color) : ""}
            ${last ? `<span class="role">${esc(last.title.split(" ").slice(-1)[0])}</span>` : ""}
            <span class="small">${p.birth_year ? p.birth_year + "년생" : "생년 미상"}${p.name_en ? " · " + esc(p.name_en) : ""}</span>
          </div>
        </div>
      </div>
      <div class="stat3">
        <div><b>${terms.length}<small>건</small></b><span>임기</span></div>
        <div><b>${first ? first.starts_on.slice(0, 4) : "—"}</b><span>첫 임기</span></div>
        <div><b>${extra ? committees : "—"}${extra ? "<small>건</small>" : ""}</b><span>위원회 경력</span></div>
      </div>
      <div class="seg" id="pview" role="tablist" aria-label="보기 방식">
        <span class="seg-pill" aria-hidden="true"></span>
        <button type="button" role="tab" data-v="tl" aria-selected="${view === "tl"}">연표</button>
        <button type="button" role="tab" data-v="span" aria-selected="${view === "span"}">기간</button>
        <button type="button" role="tab" data-v="json">레코드로 보기</button>
      </div>
      <div id="p-body"></div>`;
    const sync = segment($("#pview", card), (b) => {
      if (b.dataset.v === "json") { viewer.open("people", p.id, true); return; }
      view = b.dataset.v;
      drawBody();
    });
    sync();
    replay(card, "swap");
    drawBody();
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
  quick.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) show(b.dataset.id); });

  (async () => {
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
  let type = "terms", mode = "table", last = null;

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
  function render() {
    if (!last) return;
    if (!last.ok) { bodyEl.innerHTML = `<p class="empty empty-res">이 주소에는 레코드가 없습니다. id를 확인하거나 위 예시를 눌러 보세요.</p>`; return; }
    const b = last.body;
    bodyEl.innerHTML = mode === "json"
      ? `<pre class="json">${json(b)}</pre>`
      : `<ul class="kv">${Object.entries(b).map(([k, v], i) => `<li style="animation-delay:${i * 0.035}s"><span>${esc(k)}</span><span class="v">${value(v)}</span></li>`).join("")}</ul>`;
    replay(sheet, "swap");
  }

  async function send() {
    const id = rid.value.trim().replace(/^\/|\/$/g, "");
    const path = `/v1/${type}${id ? "/" + id : ""}`;
    curl.textContent = `curl -s ${location.origin}${path}`;
    $$("button", ex).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    sheet.dataset.state = "loading";
    status.innerHTML = '<i class="res-dot" aria-hidden="true"></i><b>…</b><span>불러오는 중</span>';
    try { last = await getJSON(fileOf(path)); } catch { last = { ok: false, status: 0 }; }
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
  ex.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) { rid.value = b.dataset.id; send(); } });
  $("#copy").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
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
