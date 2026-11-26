/**
 * Zip dist/chunked into the release asset the Marketplace looks for.
 *
 * Starting with Home Assistant 2026.12, HACS can install a card from one ZIP
 * file attached to the release instead of a flat JavaScript file, extracting
 * it into the card's folder and still wiring up the same dashboard resource.
 * The ZIP must be named after hacs.json's `filename` (or the repo name, if
 * unset) with .zip instead of .js, and have that JavaScript file at its root
 * or in a single folder at its root. See:
 * https://rc.home-assistant.io/blog/2026/11/25/release-202612/
 *
 * dist/chunked/ already has that shape — rollup.config.js's "chunked" output
 * writes meteogram-card.js plus chunks/translations/<code>-<hash>.js there,
 * one per locale loaded via dynamic import() in src/translations.ts — so this
 * script only zips it up.
 *
 * The single-file build (dist/meteogram-card.js, from the "singleFile" rollup
 * output) is attached to releases alongside this ZIP for Home Assistant
 * versions before 2026.12, which only know to look for the JavaScript file.
 *
 *   node tools/package-zip.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const CHUNKED_DIR = join(ROOT, "dist", "chunked");

const hacs = JSON.parse(readFileSync(join(ROOT, "hacs.json"), "utf8"));
const jsFilename = hacs.filename || `${basename(ROOT)}.js`;
const zipName = jsFilename.replace(/\.js$/, ".zip");
const zipPath = join(ROOT, "dist", zipName);

if (!existsSync(join(CHUNKED_DIR, jsFilename))) {
  console.error(
    `::error::${join(CHUNKED_DIR, jsFilename)} is missing — run the chunked rollup build first (plain "npm run build" does this).`
  );
  process.exit(1);
}

rmSync(zipPath, { force: true });

// -X: no extra file attributes (uid/gid, timestamps beyond what zip needs),
// so the archive is reproducible across machines and CI runs.
execFileSync("zip", ["-X", "-r", zipPath, "."], { cwd: CHUNKED_DIR, stdio: "inherit" });

console.log(`Wrote ${zipPath}`);
