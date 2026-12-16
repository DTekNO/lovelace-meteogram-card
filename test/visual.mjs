/**
 * Visual regression (Phase 10.2): the card's chart for 24 / 48 / 240 h x light / dark, from the
 * recorded met.no fixture with a fixed clock, compared pixel by pixel with the baselines in
 * test/visual/. A baseline changes only on purpose:
 *
 *   node test/visual.mjs            compare (needs `npm run build`; offline)
 *   node test/visual.mjs --update   rewrite the baselines, then review them with `git diff --stat`
 *
 * Differences are written to test-results/visual/<name>.{actual,diff}.png.
 * Baselines are tied to the font rendering of the machine that made them (CI: ubuntu +
 * Playwright's chromium), so a small tolerance is allowed: a pixel counts as different when
 * a channel differs by more than 24, and the test fails above 0.3 % different pixels.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const BASE = join(ROOT, "test/visual");
const OUT = join(ROOT, "test-results/visual");
const update = process.argv.includes("--update");
const MAX_FRACTION = 0.003;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".map": "application/json", ".css": "text/css" };
const server = await new Promise((ok) => {
  const sv = createServer(async (q, res) => {
    try {
      const p = join(ROOT, decodeURIComponent(q.url.split("?")[0]));
      if (!p.startsWith(ROOT)) return res.writeHead(403).end();
      res.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream" });
      res.end(await readFile(p));
    } catch { res.writeHead(404).end(); }
  });
  sv.listen(0, "127.0.0.1", () => ok(sv));
});
await mkdir(BASE, { recursive: true });
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
let failed = false;

/** Count differing pixels between two PNGs, and make a diff image, inside the browser. */
async function compare(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = "data:image/png;base64," + s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { size: [ia.width, ia.height, ib.width, ib.height] };
    const px = (i) => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height;
      const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
    const da = px(ia), db = px(ib), out = new ImageData(ia.width, ia.height);
    let n = 0;
    for (let k = 0; k < da.data.length; k += 4) {
      const d = Math.max(...[0, 1, 2, 3].map((j) => Math.abs(da.data[k + j] - db.data[k + j])));
      const bad = d > 24; if (bad) n++;
      out.data.set(bad ? [255, 0, 0, 255] : [da.data[k] >> 1 | 128, da.data[k + 1] >> 1 | 128, da.data[k + 2] >> 1 | 128, 255], k);
    }
    const c = document.createElement("canvas"); c.width = ia.width; c.height = ia.height;
    c.getContext("2d").putImageData(out, 0, 0);
    return { n, total: da.data.length / 4, diff: c.toDataURL("image/png").split(",")[1] };
  }, [a, b]);
}

for (const dark of [false, true]) for (const hours of [24, 48, 240]) {
  const name = `lean-${hours}h-${dark ? "dark" : "light"}`;
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 }, deviceScaleFactor: 1 });
  await page.clock.install({ time: new Date("2026-11-02T10:00:00Z") });
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/dev.html`, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("meteogram-card")?.shadowRoot?.querySelector("#chart svg"), null, { timeout: 30000 });
  await page.evaluate(async ([hours, dark]) => {
    document.body.style.background = dark ? "#1c1c1c" : "#fff";
    const base = document.querySelector("meteogram-card");
    const el = document.createElement("meteogram-card");
    el.hass = { ...base.hass, themes: { darkMode: dark } };   // the card reads dark mode from here
    el.id = "vr";
    el.setConfig({ latitude: 58.4314, longitude: 8.8255, meteogram_hours: hours, show_wind: true,
      show_weather_icons: true, dense_weather_icons: hours > 48 });
    el.style.setProperty("--card-background-color", dark ? "#1c1c1c" : "#fff");
    el.style.setProperty("--primary-text-color", dark ? "#e1e1e1" : "#212121");
    el.style.cssText += ";display:block;width:900px;position:absolute;left:20px;top:20px";
    for (const n of [...document.body.children]) n.style.display = "none";
    document.body.appendChild(el);
  }, [hours, dark]);
  await page.clock.runFor(2500);
  await page.waitForTimeout(300);
  // Clip the page (not the element) so the dark/light page background is part of the picture.
  const box = await page.locator("#vr").boundingBox();
  const shot = (await page.screenshot({ animations: "disabled", clip: { x: 0, y: 0, width: box.x + box.width + 20, height: box.y + box.height + 20 } })).toString("base64");
  const file = join(BASE, `${name}.png`);
  if (update || !existsSync(file)) {
    await writeFile(file, Buffer.from(shot, "base64"));
    console.log(`  wrote ${name}.png`);
  } else {
    const r = await compare(page, (await readFile(file)).toString("base64"), shot);
    const bad = r.size ? true : r.n / r.total > MAX_FRACTION;
    if (bad) {
      await writeFile(join(OUT, `${name}.actual.png`), Buffer.from(shot, "base64"));
      if (r.diff) await writeFile(join(OUT, `${name}.diff.png`), Buffer.from(r.diff, "base64"));
      failed = true;
    }
    console.log(`  ${bad ? "FAIL" : "ok  "}  ${name}  ${r.size ? "size differs " + r.size.join(",") : (100 * r.n / r.total).toFixed(3) + " % pixels differ"}`);
  }
  if (errors.length) { console.log("  FAIL  page errors", errors); failed = true; }
  await page.close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
