/**
 * Draw-time baseline: how long one full redraw takes for the 48 h and 240 h spans,
 * from the met.no fixture, with the clock frozen. Prints median/min/max over N draws
 * so a later change can be compared against numbers recorded in the same way.
 *
 *   npm run build && node test/timing.mjs [--runs 15]
 *
 * Informational: it asserts nothing, because wall-clock time varies by machine.
 * Compare numbers from the same machine only.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const FIXTURE = join(ROOT, "test/fixtures/metno-forecast.json");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
               ".json": "application/json", ".map": "application/json", ".css": "text/css",
               ".svg": "image/svg+xml" };
const runsIdx = process.argv.indexOf("--runs");
const RUNS = runsIdx !== -1 ? Number(process.argv[runsIdx + 1]) : 15;
const SPANS = [["48h", "48h"], ["240h", "240"]];

const server = createServer(async (req, res) => {
  try {
    const path = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
    if (!path.startsWith(ROOT)) return res.writeHead(403).end();
    res.writeHead(200, { "content-type": MIME[extname(path)] ?? "application/octet-stream" });
    res.end(await readFile(path));
  } catch { res.writeHead(404).end("not found"); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port;

const fixture = JSON.parse(await readFile(FIXTURE, "utf8"));
const frozen = new Date(new Date(fixture.capturedAt).getTime() + 60_000).toISOString();
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.addInitScript((iso) => {
  const Real = Date, fixedMs = new Real(iso).getTime();
  class Frozen extends Real {
    constructor(...a) { super(...(a.length ? a : [fixedMs])); }
    static now() { return fixedMs; }
  }
  globalThis.Date = Frozen;
}, frozen);
await page.route((u) => u.hostname.endsWith("met.no"), (r) => r.fulfill({
  status: 200, contentType: "application/json",
  headers: { expires: new Date(new Date(frozen).getTime() + 3600_000).toUTCString() },
  body: JSON.stringify(fixture.body),
}));
await page.route((u) => u.hostname.includes("githubusercontent") || u.pathname.endsWith(".svg"),
  (r) => r.fulfill({ status: 200, contentType: "image/svg+xml",
    body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>` }));
await page.goto(`http://127.0.0.1:${port}/test.html`, { waitUntil: "load" });
await page.waitForFunction(() => {
  const s = document.querySelector("meteogram-card")?.shadowRoot?.querySelector("#chart svg");
  return s && s.querySelectorAll("*").length > 50;
}, null, { timeout: 30_000 });

console.log(`draw time, ${RUNS} draws per span (ms), chromium ${browser.version()}`);
for (const [label, hours] of SPANS) {
  const r = await page.evaluate(async ({ hours, runs }) => {
    const card = document.querySelector("meteogram-card");
    card.setConfig({ ...(card._config ?? {}), meteogram_hours: hours });
    await new Promise((ok) => setTimeout(ok, 1500));
    const nodes = card.shadowRoot.querySelector("#chart svg").querySelectorAll("*").length;
    const t = [];
    for (let i = 0; i < runs + 2; i++) {
      const a = performance.now();
      card._forceNextDraw = true; // otherwise "nothing changed" skips the draw
      await card._drawMeteogram("timing");
      while (card._chartRenderInProgress) await new Promise((ok) => setTimeout(ok, 0));
      t.push(performance.now() - a);
    }
    return { t: t.slice(2), nodes }; // first two are warm-up
  }, { hours, runs: RUNS });
  const s = [...r.t].sort((a, b) => a - b);
  const f = (x) => x.toFixed(1);
  console.log(`  ${label.padEnd(5)} median ${f(s[s.length >> 1])}  min ${f(s[0])}  max ${f(s.at(-1))}  (${r.nodes} svg nodes)`);
}
await browser.close(); server.close();
