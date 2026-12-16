// Shared helpers for the homepage scripts.
export const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const fmt = (n) => Number(n).toLocaleString("ko-KR");
export const dot = (d) => (d ? d.replaceAll("-", ".") : "지금");

export async function getJSON(path) {
  const t0 = performance.now();
  const r = await fetch(path);
  const text = await r.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* a 404 page */ }
  return { ok: r.ok && body !== null, status: r.status, ms: Math.round(performance.now() - t0), bytes: new Blob([text]).size, body };
}
// /v1/terms/president/16/2004-03-12 → v1/terms/president/16/2004-03-12/index.json
export const fileOf = (path) => path.replace(/^\//, "").replace(/\/$/, "") + "/index.json";
export const once = (path) => (once.c[path] ??= getJSON(path));
once.c = {};
export const isPhone = () => matchMedia("(max-width: 760px)").matches;

// Replay a one-off animation class on an element; it is taken off again once the keyframes end,
// so later redraws of the same element stay still unless they ask for it.
export function play(el, cls = "go", ms = 1600) {
  if (!el || reduce) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  clearTimeout(el._play);
  el._play = setTimeout(() => el.classList.remove(cls), ms);
}
// A number climbing to its value, holding its final width so what follows it stays put.
export function countUp(node, target, dur = 1300) {
  if (!node) return;
  node.textContent = fmt(target);
  if (reduce) return;
  node.style.display = "inline-block";
  node.style.textAlign = "right";
  node.style.minWidth = "";
  node.style.minWidth = `${node.getBoundingClientRect().width}px`;
  let t0 = null;
  const tick = (t) => {
    t0 ??= t;
    const p = Math.min(1, (t - t0) / dur);
    node.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  setTimeout(() => { node.textContent = fmt(target); }, dur + 400);
}
// Slide a pill under the selected button of a group.
export function slidePill(pill, btn) {
  if (!pill || !btn) return;
  pill.style.width = `${btn.offsetWidth}px`;
  pill.style.transform = `translateX(${btn.offsetLeft - 3}px)`;
}

// a party colour light enough to need dark text on it
export function light(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return true;
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150;
}

