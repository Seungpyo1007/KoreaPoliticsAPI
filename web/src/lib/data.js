// Build-time reads of the static API that `deno task api` writes to dist/api. The page is
// drawn from these at build time, so its tables and totals are in the HTML before any script runs.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const API = resolve(process.cwd(), "../dist/api");

export function read(path) {
  const file = resolve(API, path);
  if (!existsSync(file)) {
    throw new Error(`${file} is missing. Run \`deno task api\` before building the site.`);
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

export const fmt = (n) => Number(n).toLocaleString("ko-KR");
