/**
 * Run every browser test that is meant to run, one after another, and fail if any does.
 *
 * Replaces the hand-maintained list in package.json, which had drifted to 8 of 25 scripts.
 * A new test/*.mjs is picked up automatically; only the entries in SKIP are left out, and
 * each says why. Needs `npm run build` first (the tests load dist/).
 *
 *   node test/run-browser.mjs [name-fragment]
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));

const SKIP = {
  "run-browser.mjs": "this runner",
  "snapshot.mjs": "prints the SVG for comparison; --capture would call live met.no",
  "geometry.mjs": "analysis tool, takes an SVG file argument",
  "compare.mjs": "analysis tool, takes two SVG file arguments",
};

const only = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith(".mjs") && !(f in SKIP))
  .filter((f) => !only || f.includes(only)).sort();

const failed = [];
const report = [];
for (const f of files) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [join(dir, f)], { encoding: "utf8", timeout: 180_000 });
  const ok = r.status === 0;
  report.push({ file: f, ok, seconds: +((Date.now() - t0) / 1000).toFixed(1), output: ok ? undefined : (r.stdout + r.stderr).split("\n").slice(-25) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${f}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  if (!ok) {
    failed.push(f);
    console.log((r.stdout + r.stderr).split("\n").slice(-25).join("\n"));
  }
}
// One report for the whole run (Phase 10.1); CI can upload test-results/ as an artifact.
mkdirSync(join(dir, "..", "test-results"), { recursive: true });
writeFileSync(join(dir, "..", "test-results", "browser-report.json"), JSON.stringify(report, null, 2));
console.log(`\n${files.length - failed.length}/${files.length} browser tests passed`);
process.exit(failed.length ? 1 : 0);
