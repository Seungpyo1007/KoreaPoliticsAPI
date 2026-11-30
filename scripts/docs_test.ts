import { assert, assertEquals } from "@std/assert";
import type { Kind } from "./checks.ts";
import type { Entry } from "./bundle.ts";
import { NAMES, readData } from "./bundle.ts";
import {
  describe,
  fieldRows,
  GENERATED,
  highlight,
  readSources,
  renderDocs,
  renderMarkdown,
  slugify,
  valueText,
} from "./docs.ts";

const src = await readSources();

Deno.test("every API type has a reference page and every field a description", () => {
  const kinds = Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [v, k]));
  assertEquals(Object.keys(src.reference.types).sort(), Object.values(NAMES).sort());
  const missing: string[] = [];
  for (const [name, t] of Object.entries(src.reference.types as Record<string, { kind: string }>)) {
    assertEquals(t.kind, kinds[name], name);
    for (const r of fieldRows(src.schemas, t.kind)) {
      if (!describe(src.reference, name, r.path)) missing.push(`${name}.${r.path}`);
    }
  }
  assertEquals(missing, []);
});

Deno.test("every enum value has a meaning", () => {
  const missing: string[] = [];
  for (const [name, t] of Object.entries(src.reference.types as Record<string, { kind: string }>)) {
    for (const r of fieldRows(src.schemas, t.kind)) {
      for (const v of r.values) {
        if (!valueText(src.reference, name, r.path, v)) missing.push(`${name}.${r.path}=${v}`);
      }
    }
  }
  assertEquals(missing, []);
});

Deno.test("docs pages build and their internal links resolve", () => {
  const groups = new Map<Kind, Entry[]>();
  const files = renderDocs(src, groups);
  const pages = new Set(
    [...files.keys()].filter((p) => p.endsWith("/index.html")).map((p) => `/${p.slice(0, -11)}`),
  );
  const broken: string[] = [];
  for (const [path, html] of files) {
    for (const [, href] of html.matchAll(/href="(\/docs\/[^"#]*)/g)) {
      if (!href.startsWith("/docs/assets/") && !pages.has(href.replace(/\/$/, ""))) {
        broken.push(`${path} -> ${href}`);
      }
    }
  }
  assertEquals(broken, []);
  assert(files.has("docs/search.json"));
});

Deno.test("markdown pages get a table of contents and admonitions", () => {
  const r = renderMarkdown(
    "---\ntitle: 짧게\n---\n\n# 제목\n\n## 첫 절\n\n:::tip\n**굵게**\n:::\n\n### 아래\n\n## 첫 절\n",
  );
  assertEquals(r.navTitle, "짧게");
  assertEquals(r.title, "제목");
  assertEquals(r.toc.map((t) => t.id), ["첫-절", "아래", "첫-절-1"]);
  assert(
    r.html.includes(
      '<div class="admonition tip"><p class="adm-title">팁</p><p><strong>굵게</strong></p>',
    ),
  );
});

Deno.test("slugs keep Korean and drop punctuation", () => {
  assertEquals(slugify("받는 방법은 두 가지", new Map()), "받는-방법은-두-가지");
  assertEquals(slugify("API와 뭐가 다른가?", new Map()), "api와-뭐가-다른가");
});

Deno.test("a // inside a string is not a comment", () => {
  const h = highlight('fetch("https://a.b/c"); // note', "js");
  assert(h.includes('<span class="tk-str">&quot;https://a.b/c&quot;</span>'));
  assert(h.includes('<span class="tk-com"> // note</span>'));
});

Deno.test("docs built from data are up to date (deno task docs)", async () => {
  const groups = await readData();
  for (const [slug, build] of Object.entries(GENERATED)) {
    assert(
      src.pages[slug] === build(src, groups),
      `docs/${slug}.md is stale: run deno task docs`,
    );
  }
});

Deno.test("the design pages cover every script, task and type", async () => {
  const scripts: string[] = [];
  for await (const e of Deno.readDir("scripts")) {
    if (e.name.endsWith(".ts") && !e.name.endsWith("_test.ts")) scripts.push(e.name);
  }
  const tasks = Object.keys(JSON.parse(await Deno.readTextFile("deno.json")).tasks);
  const arch = src.pages.architecture;
  const pipe = src.pages.pipeline;
  assertEquals(
    scripts.filter((f) => !arch.includes(`\`${f}\``)),
    [],
    "missing from architecture.md",
  );
  assertEquals(
    tasks.filter((t) => !`${arch}\n${pipe}`.includes(`deno task ${t}`)),
    [],
    "tasks missing from architecture.md or pipeline.md",
  );
  const model = src.pages["data-model"];
  assertEquals(
    Object.values(NAMES).filter((n) => !model.includes(n)),
    [],
    "missing from data-model.md",
  );
});

Deno.test("mermaid blocks render as diagrams, and only their pages load the script", () => {
  const md = renderMarkdown("# t\n\n```mermaid\nflowchart LR\n  a --> b\n```\n");
  assert(md.html.includes('<pre class="mermaid">flowchart LR\n  a --&gt; b</pre>'), md.html);
  const files = renderDocs(src, new Map<Kind, Entry[]>());
  const page = (slug: string) => files.get(`docs/${slug}/index.html`) ?? "";
  assert(page("architecture").includes("/docs/assets/diagram.js"));
  assert(!page("intro").includes("/docs/assets/diagram.js"));
});
