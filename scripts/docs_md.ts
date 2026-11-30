// Writes the docs pages that are built from data (docs/codes.md, docs/coverage.md).
// Run after the data or data/_verify/status.json changes; docs_test fails until you do.
import { readData } from "./bundle.ts";
import { GENERATED, readSources } from "./docs.ts";

if (import.meta.main) {
  const src = await readSources();
  const groups = await readData();
  for (const [slug, build] of Object.entries(GENERATED)) {
    await Deno.writeTextFile(`docs/${slug}.md`, build(src, groups));
    console.log(`docs/${slug}.md`);
  }
}
