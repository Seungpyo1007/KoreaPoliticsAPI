// Docs page behaviour: theme switch, sidebar categories and drawer, "on this page" highlight,
// copy buttons, and a small search over search.json.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  // theme: system -> light -> dark -> system
  const themeBtn = $("#theme");
  const order = [null, "light", "dark"];
  const label = { null: "시스템 설정 따름", light: "밝은 모드", dark: "어두운 모드" };
  const showTheme = () => {
    const t = store.get("kpa-docs-theme");
    themeBtn.setAttribute("aria-label", `테마: ${label[t]}`);
    themeBtn.title = `테마: ${label[t]}`;
    themeBtn.dataset.mode = t ?? "system";
  };
  themeBtn.addEventListener("click", () => {
    const now = store.get("kpa-docs-theme");
    const next = order[(order.indexOf(now) + 1) % order.length];
    store.set("kpa-docs-theme", next);
    if (next) document.documentElement.dataset.theme = next;
    else delete document.documentElement.dataset.theme;
    showTheme();
    document.dispatchEvent(new Event("kpa-theme"));
  });
  showTheme();

  // sidebar categories
  $$(".cat").forEach((b) => b.addEventListener("click", () => {
    b.setAttribute("aria-expanded", String(b.getAttribute("aria-expanded") !== "true"));
  }));

  // drawer on narrow screens
  const side = $(".sidebar"), scrim = $(".scrim");
  const drawer = (open) => {
    side.classList.toggle("open", open);
    scrim.classList.toggle("open", open);
    $("#menu").setAttribute("aria-expanded", String(open));
  };
  $("#menu").addEventListener("click", () => drawer(!side.classList.contains("open")));
  scrim.addEventListener("click", () => drawer(false));

  // on this page
  const links = $$(".toc.side a");
  const heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
  if (heads.length) {
    const mark = () => {
      let cur = heads[0];
      for (const h of heads) if (h.getBoundingClientRect().top < 120) cur = h;
      links.forEach((a) => a.classList.toggle("active", decodeURIComponent(a.hash.slice(1)) === cur.id));
    };
    addEventListener("scroll", mark, { passive: true });
    mark();
  }
  $$(".toc-mobile a").forEach((a) => a.addEventListener("click", () => { a.closest("details").open = false; }));

  // copy buttons
  $$(".copy").forEach((b) => b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(b.parentElement.querySelector("code").innerText);
      b.classList.add("done");
      b.setAttribute("aria-label", "복사함");
      setTimeout(() => { b.classList.remove("done"); b.setAttribute("aria-label", "코드 복사"); }, 1500);
    } catch { /* clipboard blocked */ }
  }));

  // search
  const dlg = $(".search"), input = $("#q"), list = $("#hits");
  let index = null, sel = 0;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const open = async () => {
    dlg.classList.add("open");
    input.value = "";
    render();
    input.focus();
    if (!index) {
      try { index = await (await fetch("/docs/search.json")).json(); } catch { index = []; }
      render();
    }
  };
  const close = () => dlg.classList.remove("open");
  const render = () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { list.innerHTML = '<li class="empty">찾을 말을 입력하세요</li>'; return; }
    const words = q.split(/\s+/);
    // page titles first, then section headings, then body text
    const score = (d) => words.reduce((s, w) => s + (d.t.toLowerCase().includes(w) && !d.h ? 4 : 0) + (d.h.toLowerCase().includes(w) ? 2 : 0), 0);
    const hits = (index ?? [])
      .filter((d) => words.every((w) => (d.t + " " + d.h + " " + d.x).toLowerCase().includes(w)))
      .map((d, i) => [score(d), i, d]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[2]).slice(0, 20);
    sel = 0;
    list.innerHTML = hits.length
      ? hits.map((d, i) => `<li><a href="${esc(d.u)}" aria-selected="${i === 0}">${esc(d.h || d.t)}<small>${esc(d.h ? d.t : "")}</small></a></li>`).join("")
      : '<li class="empty">찾은 게 없습니다</li>';
  };
  input.addEventListener("input", render);
  input.addEventListener("keydown", (e) => {
    const items = $$("a", list);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!items.length) return;
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items.forEach((a, i) => a.setAttribute("aria-selected", String(i === sel)));
      items[sel].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && items[sel]) {
      location.href = items[sel].href;
      close();
    }
  });
  $("#search").addEventListener("click", open);
  dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
  list.addEventListener("click", (e) => { if (e.target.closest("a")) close(); });
  addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
    else if (e.key === "Escape") { close(); drawer(false); }
  });
})();
