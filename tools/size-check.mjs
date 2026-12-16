/**
 * Bundle size check. Prints raw and gzip size of dist/meteogram-card.js and compares it
 * with the baseline in docs/BASELINE.json; fails on growth above 10 %.
 *
 *   node tools/size-check.mjs            check against the baseline
 *   node tools/size-check.mjs --update   rewrite the baseline from the current build
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";

const BUNDLE = "dist/meteogram-card.js";
const BASELINE = "docs/BASELINE.json";
const LIMIT = 0.10;

const buf = readFileSync(BUNDLE);
const now = { raw: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
console.log(`bundle: raw ${now.raw} B, gzip ${now.gzip} B`);

if (process.argv.includes("--update")) {
  writeFileSync(BASELINE, JSON.stringify(now, null, 2) + "\n");
  console.log(`baseline written to ${BASELINE}`);
  process.exit(0);
}
if (!existsSync(BASELINE)) { console.error(`no ${BASELINE}; run with --update`); process.exit(1); }

const base = JSON.parse(readFileSync(BASELINE, "utf8"));
let bad = false;
for (const k of ["raw", "gzip"]) {
  const d = (now[k] - base[k]) / base[k];
  const over = d > LIMIT;
  bad ||= over;
  console.log(`${k}: baseline ${base[k]} → ${now[k]} (${d >= 0 ? "+" : ""}${(d * 100).toFixed(1)} %)${over ? "  FAIL: over +10 %" : ""}`);
}
process.exit(bad ? 1 : 0);
