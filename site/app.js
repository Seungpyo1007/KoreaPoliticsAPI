// KoreaPoliticsAPI homepage. Every number and record on the page comes from a real fetch()
// of the static API next to this file: /v1/... for records, /site-data/... for the lookups the
// homepage needs (name index, one bundle per person, verification counts).
"use strict";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (n) => Number(n).toLocaleString("ko-KR");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// /v1/terms/president/16/2004-03-12 → v1/terms/president/16/2004-03-12/index.json
const fileOf = (path) => path.replace(/^\//, "").replace(/\/$/, "") + "/index.json";

async function getJSON(path) {
  const t0 = performance.now();
  const r = await fetch(path);
  const text = await r.text();
  const ms = Math.round(performance.now() - t0);
  let body = null;
  try { body = JSON.parse(text); } catch { /* not JSON, e.g. a 404 page */ }
  return { ok: r.ok, status: r.status, ms, bytes: new Blob([text]).size, body };
}

function highlight(value, indent = 0) {
  const pad = "  ".repeat(indent);
  if (value === null) return '<span class="j-b">null</span>';
  if (typeof value === "boolean") return `<span class="j-b">${value}</span>`;
  if (typeof value === "number") return `<span class="j-n">${value}</span>`;
  if (typeof value === "string") return `<span class="j-s">"${esc(value)}"</span>`;
  if (Array.isArray(value)) {
    if (!value.length) return "[]";
    return "[\n" + value.map((v) => pad + "  " + highlight(v, indent + 1)).join(",\n") + "\n" + pad + "]";
  }
  const keys = Object.keys(value);
  if (!keys.length) return "{}";
  return "{\n" + keys.map((k) => `${pad}  <span class="j-k">"${esc(k)}"</span>: ${highlight(value[k], indent + 1)}`).join(",\n") + "\n" + pad + "}";
}

// Big lists are shown cut down, with the real count kept.
function trimmed(body) {
  if (body && Array.isArray(body.results) && body.results.length > 3) {
    return { count: body.count, results: [...body.results.slice(0, 3), `… ${fmt(body.results.length - 3)}개 더`] };
  }
  return body;
}

// ---------- hero terminal: types a request, then streams the real response ----------
(function terminal() {
  const el = $("#term");
  const title = $("#term-title");
  const demos = [
    "/v1/terms/president/16/2004-03-12",
    "/v1/people/go-geon-1938",
    "/v1/offices/local-head/11110",
    "/v1/assemblies/22",
  ];
  const slim = (b) => {
    if (!b || typeof b !== "object") return b;
    const out = {};
    for (const [k, v] of Object.entries(b)) {
      if (Array.isArray(v) && v.length > 2) out[k] = [...v.slice(0, 2), `… ${v.length - 2}개 더`];
      else out[k] = v;
    }
    return out;
  };
  let i = 0;
  async function loop() {
    for (;;) {
      const path = demos[i++ % demos.length];
      title.textContent = "GET " + path;
      const cmd = `curl -s ${location.origin}${path}`;
      el.innerHTML = '<span class="p">$ </span><span id="cmd"></span><span class="caret"></span>';
      const cmdEl = $("#cmd", el);
      if (reduce) cmdEl.textContent = cmd;
      else for (let c = 1; c <= cmd.length; c++) { cmdEl.textContent = cmd.slice(0, c); await sleep(18 + Math.random() * 24); }
      await sleep(250);
      let res;
      try { res = await getJSON(fileOf(path)); } catch { res = { ok: false, status: 0, ms: 0, body: null }; }
      const head = res.ok
        ? `\n<span class="ok">200 OK</span> <span class="j-b">· ${res.ms} ms · ${fmt(res.bytes)} B</span>\n`
        : `\n<span class="j-b">${res.status || "연결 안 됨"}</span>\n`;
      const lines = res.body ? highlight(slim(res.body)).split("\n") : [];
      el.innerHTML = `<span class="p">$ </span>${esc(cmd)}${head}`;
      for (const line of lines) {
        el.insertAdjacentHTML("beforeend", line + "\n");
        if (!reduce) await sleep(26);
      }
      el.insertAdjacentHTML("beforeend", '<span class="caret"></span>');
      await sleep(reduce ? 12000 : 5200);
    }
  }
  loop();
})();

// ---------- stats: real counts from /v1/index.json, counted up when they come into view ----------
function countUp(node, target) {
  if (reduce) { node.textContent = fmt(target); return; }
  const start = performance.now(), dur = 1400;
  (function tick(t) {
    const p = Math.min(1, (t - start) / dur);
    node.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(tick);
  })(start);
}
(async function stats() {
  try {
    const { body } = await getJSON("v1/index.json");
    const nodes = [...document.querySelectorAll("[data-count]")];
    const run = () => nodes.forEach((n) => { const c = body.collections[n.dataset.count]; if (c) countUp(n, c.count); });
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); run(); } });
    io.observe(nodes[0]);
  } catch { /* keep the numbers written in the page */ }
})();

// ---------- person lookup ----------
(function lookup() {
  const q = $("#q"), list = $("#results"), card = $("#card"), pick = $("#pick");
  let index = [];
  const HOW = { elected: "당선", "by-election": "재보궐 당선", succession: "승계", appointed: "임명", acting: "권한대행" };
  const SAMPLE = ["go-geon-1938", "i-jaemyeong-1964", "bak-jeonghui-1917", "o-sehun-1961", "gim-hyeokgyu-1939"];

  function render(results) {
    list.innerHTML = results.slice(0, 30).map(([id, name, year, hanja, n]) =>
      `<li><button type="button" role="option" data-id="${esc(id)}">${esc(name)}${hanja ? ` <small>${esc(hanja)}</small>` : ""}<small>${year ?? "생년 미상"} · 임기 ${n}건</small></button></li>`
    ).join("");
  }
  function search(text) {
    const t = text.trim();
    if (!t) { list.innerHTML = ""; return; }
    const hits = index.filter((r) => r[1].startsWith(t) || (r[3] && r[3].startsWith(t)));
    const more = index.filter((r) => !hits.includes(r) && (r[1].includes(t) || (r[3] && r[3].includes(t))));
    const all = [...hits, ...more];
    render(all);
    if (!all.length) list.innerHTML = '<li class="empty">맞는 이름이 없습니다</li>';
  }

  async function show(id) {
    card.innerHTML = '<p class="empty">불러오는 중</p>';
    let res;
    try { res = await getJSON(`site-data/person/${id}.json`); } catch { res = { ok: false }; }
    if (!res.ok || !res.body) { card.innerHTML = '<p class="empty">이 사람의 기록을 불러오지 못했습니다.</p>'; return; }
    const { person: p, terms, committees, outside_posts, overseas_trips } = res.body;
    const year = new Date().getFullYear();
    const from = Math.min(...terms.map((t) => +t.starts_on.slice(0, 4)), year - 4);
    const span = Math.max(year + 1 - from, 4);
    const pos = (d) => ((new Date(d) - new Date(`${from}-01-01`)) / (span * 365.25 * 864e5)) * 100;
    const step = span > 40 ? 10 : span > 16 ? 5 : 2;
    const ticks = [];
    for (let y = Math.ceil(from / step) * step; y <= year; y += step) ticks.push(y);
    const links = Object.entries(p.links || {}).map(([k, v]) => `<a href="${esc(v)}" rel="noopener nofollow">${esc(k)}</a>`).join(" ");
    const extra = [
      committees && `위원회 경력 ${committees}건`,
      outside_posts && `겸직 ${outside_posts}건`,
      overseas_trips && `국외활동 ${overseas_trips}건`,
    ].filter(Boolean).join(" · ");
    card.innerHTML = `
      <h3>${esc(p.name)}${p.name_hanja ? `<span class="hanja">${esc(p.name_hanja)}</span>` : ""}</h3>
      <div class="meta">
        <span>${p.birth_year ? p.birth_year + "년생" : "생년 미상"}</span>
        ${p.name_en ? `<span>${esc(p.name_en)}</span>` : ""}
        <span>임기 ${terms.length}건</span>
        ${extra ? `<span>${extra}</span>` : ""}
        ${links ? `<span>${links}</span>` : ""}
        <a href="#playground" data-try="people/${esc(p.id)}">JSON 보기</a>
      </div>
      <div class="axis" aria-hidden="true">${ticks.map((y) => `<span style="left:${pos(`${y}-01-01`)}%">${y}</span>`).join("")}</div>
      ${terms.length ? `<ol class="tl">${terms.map((t, i) => {
        const l = Math.max(0, pos(t.starts_on));
        const r = pos(t.ends_on ?? `${year}-12-31`);
        return `<li style="animation-delay:${i * 60}ms">
          <div class="row"><b>${esc(t.title)}</b><span>${t.starts_on.replaceAll("-", ".")} ~ ${t.ends_on ? t.ends_on.replaceAll("-", ".") : "현재"}</span></div>
          <div class="lane" aria-hidden="true"><i class="${t.how === "acting" ? "acting" : ""}" style="left:${l}%;width:${Math.max(r - l, 0.4)}%;animation-delay:${i * 60 + 120}ms"></i></div>
          <div class="sub">${HOW[t.how] ?? esc(t.how)}${t.party ? ` · ${esc(t.party)}` : ""} · <a href="#playground" data-try="terms/${esc(t.path)}">원본 레코드</a></div>
        </li>`;
      }).join("")}</ol>` : '<p class="empty">임기 기록이 없습니다.</p>'}`;
  }

  list.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-id]");
    if (b) { show(b.dataset.id); list.innerHTML = ""; q.value = b.textContent.replace(/\s.*$/, ""); }
  });
  q.addEventListener("input", () => search(q.value));
  q.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { const b = $("button[data-id]", list); if (b) b.click(); }
  });

  (async () => {
    try {
      const { body } = await getJSON("site-data/people.json");
      index = body.results;
      const names = new Map(index.map((r) => [r[0], r[1]]));
      pick.innerHTML = SAMPLE.filter((id) => names.has(id))
        .map((id) => `<button class="chip" type="button" data-id="${id}">${esc(names.get(id))}</button>`).join("");
      pick.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) show(b.dataset.id); });
      show(SAMPLE.find((id) => names.has(id)) ?? index[0][0]);
    } catch {
      card.innerHTML = '<p class="empty">이름 목록을 불러오지 못했습니다.</p>';
    }
  })();
})();

// ---------- playground ----------
(function playground() {
  const form = $("#req"), type = $("#type"), rid = $("#rid"), out = $("#resp"), st = $("#resp-status"), ex = $("#examples");
  const EXAMPLES = {
    people: ["go-geon-1938", "i-jaemyeong-1964"],
    terms: ["president/16/2004-03-12", "metro-head/11/2026-07-01", "assembly/nec-0bd970c0/2024-05-30"],
    offices: ["president/16", "local-head/11110"],
    parties: ["gungminui-him", "deobureo-minjudang"],
    assemblies: ["22", "1"],
    events: ["2024-12-14_impeachment"],
    pledges: ["20250603/president/21"],
    committees: ["i-jaemyeong-1964"],
    outside_posts: ["an-cheolsu-1962"],
    overseas_trips: ["an-cheolsu-1962"],
    research_groups: ["22-001"],
    tips: ["assembly-seats"],
  };
  const ORDER = ["people", "terms", "offices", "parties", "assemblies", "events", "pledges", "committees", "outside_posts", "overseas_trips", "research_groups", "photos", "tips", "ruling_periods"];
  type.innerHTML = ORDER.map((t) => `<option>${t}</option>`).join("");
  type.value = "terms";
  rid.value = EXAMPLES.terms[0];

  function chips() {
    ex.innerHTML = (EXAMPLES[type.value] ?? []).map((id) => `<button class="chip" type="button" data-id="${esc(id)}">${esc(id)}</button>`).join("")
      + `<button class="chip" type="button" data-id="">전체 목록</button>`;
  }
  const path = () => "/v1/" + type.value + (rid.value.trim() ? "/" + rid.value.trim().replace(/^\/|\/$/g, "") : "");

  async function send() {
    const p = path();
    st.innerHTML = "요청 중…";
    out.innerHTML = "<code></code>";
    let res;
    try { res = await getJSON(fileOf(p)); } catch { res = { ok: false, status: 0 }; }
    st.innerHTML = res.ok
      ? `<span class="st-ok">200 OK</span> · GET ${esc(p)} · ${res.ms} ms · ${fmt(res.bytes)} B`
      : `<span class="st-bad">${res.status || "연결 안 됨"}</span> · GET ${esc(p)}`;
    out.innerHTML = `<code>${res.ok && res.body ? highlight(trimmed(res.body)) : "레코드가 없습니다. id를 확인해 주세요."}</code>`;
  }

  type.addEventListener("change", () => { rid.value = EXAMPLES[type.value]?.[0] ?? ""; chips(); });
  ex.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) { rid.value = b.dataset.id; send(); } });
  form.addEventListener("submit", (e) => { e.preventDefault(); send(); });
  $("#copy").addEventListener("click", async (e) => {
    const cmd = `curl -s ${location.origin}${path()}`;
    try { await navigator.clipboard.writeText(cmd); e.target.textContent = "복사함"; }
    catch { out.innerHTML = `<code>${esc(cmd)}</code>`; e.target.textContent = "위 명령을 복사하세요"; }
    setTimeout(() => (e.target.textContent = "curl 복사"), 1800);
  });
  // "JSON 보기" and "원본 레코드" links in the person card load here.
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-try]");
    if (!a) return;
    const [t, ...rest] = a.dataset.try.split("/");
    type.value = t; rid.value = rest.join("/"); chips(); send();
  });
  chips();
  send();
})();

// ---------- verification bars from data/_verify/status.json ----------
(async function status() {
  const LABEL = { term: "임기", office: "자리", person: "정치인", photo: "사진", pledge: "공약", committee: "위원회 경력", party: "정당", ruling_periods: "여당 기간" };
  const ul = $("#status");
  try {
    const { body } = await getJSON("site-data/status.json");
    ul.innerHTML = Object.keys(LABEL).filter((k) => body[k]).map((k) => {
      const { green: g, yellow: y } = body[k];
      const tot = g + y || 1;
      return `<li><span>${LABEL[k]}</span><span class="track"><i class="g" style="width:${(g / tot) * 100}%"></i><i class="y" style="width:${(y / tot) * 100}%"></i></span><span class="cnt">${fmt(g)} / ${fmt(y)}</span></li>`;
    }).join("");
  } catch {
    ul.innerHTML = '<li class="empty">검증 상태를 불러오지 못했습니다.</li>';
  }
  reveal();
})();

// ---------- scroll reveal: only for things not yet on screen ----------
function reveal() {
  if (reduce || !("IntersectionObserver" in window)) return;
  const targets = [...document.querySelectorAll(".reveal, .grow, .reveal-rows")];
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      e.target.classList.remove("pre");
      if (e.target.classList.contains("reveal-rows")) {
        [...e.target.children].forEach((li, i) => (li.style.transitionDelay = `${i * 50}ms`));
      }
      io.unobserve(e.target);
    }
  }, { rootMargin: "0px 0px -10% 0px" });
  for (const t of targets) {
    if (t.getBoundingClientRect().top > innerHeight) {
      t.classList.add("pre");
      if (t.classList.contains("reveal-rows")) t.classList.add("rows");
      io.observe(t);
    }
  }
}
