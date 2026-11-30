// Draws ```mermaid blocks on the pages that have them, in the docs theme, and again when the
// theme changes. Loaded only by those pages. Until it runs (or if it fails) the source text shows.
import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";

const blocks = [...document.querySelectorAll("pre.mermaid")];
blocks.forEach((b) => { b.dataset.src = b.textContent; });
const system = matchMedia("(prefers-color-scheme: dark)");
const dark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : system.matches;
};

async function draw() {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  mermaid.initialize({
    startOnLoad: false,
    theme: dark() ? "dark" : "neutral",
    fontFamily: v("--sans") || "sans-serif",
    themeVariables: { background: v("--bg"), primaryColor: v("--surface"), lineColor: v("--muted") },
    flowchart: { htmlLabels: false, useMaxWidth: false },
    er: { useMaxWidth: false },
  });
  for (const b of blocks) {
    b.removeAttribute("data-processed");
    b.textContent = b.dataset.src;
  }
  try { await mermaid.run({ nodes: blocks }); } catch { /* the source text stays */ }
  blocks.forEach((b) => b.classList.add("drawn"));
}

draw();
document.addEventListener("kpa-theme", draw);
system.addEventListener("change", draw);
