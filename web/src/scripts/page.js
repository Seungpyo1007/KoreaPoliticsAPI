// The page: theme switch, nav bar, section entrances, and starting each section.
import { $, countUp, dot, esc, fileOf, fmt, getJSON, isPhone, light, once, play, reduce, slidePill } from "./util.js";
import { startHero } from "./hero.js";
import { person } from "./person.js";
import { check } from "./check.js";
import { api } from "./api.js";
import { ways } from "./ways.js";
/* ------------------------------------------------------------------ the page */

// theme: system -> light -> dark -> system, shared with the docs pages
function themeSwitch() {
  const btn = $("#theme");
  const store = {
    get: () => { try { return localStorage.getItem("kpa-docs-theme"); } catch { return null; } },
    set: (v) => { try { v ? localStorage.setItem("kpa-docs-theme", v) : localStorage.removeItem("kpa-docs-theme"); } catch { /* private mode */ } },
  };
  const order = [null, "light", "dark"];
  const label = { null: "시스템 설정 따름", light: "밝은 모드", dark: "어두운 모드" };
  const show = () => {
    const t = store.get();
    btn.dataset.mode = t ?? "system";
    btn.title = btn.ariaLabel = `테마: ${label[t]}`;
    btn.setAttribute("aria-label", `테마: ${label[t]}`);
  };
  btn.addEventListener("click", () => {
    const next = order[(order.indexOf(store.get()) + 1) % order.length];
    store.set(next);
    if (next) document.documentElement.dataset.theme = next;
    else delete document.documentElement.dataset.theme;
    show();
  });
  show();
}

function navSpy() {
  const nav = $(".links");
  const bar = document.createElement("span");
  bar.className = "nav-bar";
  bar.setAttribute("aria-hidden", "true");
  nav.appendChild(bar);
  const links = [...nav.querySelectorAll("a")];
  const secs = links.map((a) => document.getElementById(a.dataset.sec));
  let cur = null;
  const move = () => {
    if (!cur) { bar.style.opacity = "0"; return; }
    bar.style.opacity = "1";
    bar.style.width = `${cur.offsetWidth}px`;
    bar.style.transform = `translateX(${cur.offsetLeft - nav.scrollLeft}px)`;
  };
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      links.forEach((a) => a.classList.toggle("on", a.dataset.sec === e.target.id));
      cur = links.find((a) => a.dataset.sec === e.target.id) ?? null;
      requestAnimationFrame(move);
      if (isPhone() && cur) cur.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, { rootMargin: "-45% 0px -50% 0px" });
  secs.forEach((s) => s && io.observe(s));
  nav.addEventListener("scroll", move, { passive: true });
  addEventListener("resize", move);
}
// each section plays its entrance once, when it first comes into view
function reveal() {
  const seen = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      e.target.classList.add("in");
      revealed[e.target.id]?.();
    }
  }, { threshold: 0.12 });
  document.querySelectorAll(".screen").forEach((s) => seen.observe(s));
}
const revealed = {
  person: () => {
    document.querySelectorAll("#person-count b").forEach((b) => countUp(b, Number(b.textContent.replace(/,/g, "")), 1200));
    play($("#hits"), "go", 900);
    play($("#card"), "go", 1800);
  },
  check: () => check.reveal(),
  api: () => { play($("#types"), "go", 1200); play($("#examples").parentElement, "go", 900); },
};

(function main() {
  themeSwitch();
  navSpy();
  reveal();
  ways();
  startHero();
  person.start();
  check.start();
  once("/site-data/reference.json").then((ref) => { if (ref.ok) api.start(ref.body); });
})();
