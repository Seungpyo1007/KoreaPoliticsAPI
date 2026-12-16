// The homepage, built to web/dist and copied into dist/api by `deno task web`.
// `astro dev` serves the built static API (dist/api) as its public folder, so the page's
// fetches of /site-data and /v1 work the same as on Vercel.
import { defineConfig } from "astro/config";

const dev = process.argv.includes("dev");

export default defineConfig({
  outDir: "./dist",
  publicDir: dev ? "../dist/api" : "./public",
  build: { format: "file", inlineStylesheets: "never" },
  devToolbar: { enabled: false },
});
