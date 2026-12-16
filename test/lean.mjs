// Phase 5.1-5.4: the lean look (no frame/grid/axes, values on the curve, pressure strip).
// The right margin follows what is drawn there, not the display mode.
//
// It used to be a constant per mode, and the two were only accidentally related: core
// and focussed reserved 40px whether or not a pressure axis existed, so switching
// show_pressure off in those modes gave nothing back — the space looked empty but was
// never the axis's to return.
//
// Measured from the render: a weather icon is 40px wide and the last one is centred on
// the final hour, so half of it hangs 20px past the plot edge in every mode, and that
// overhang is deliberate. The pressure axis reaches 31.7px, the rotated caption 63px,
// and the hour labels nothing at all.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".map": "application/json", ".css": "text/css" };
const server = await new Promise((ok) => {
  const sv = createServer(async (q, res) => {
    try {
      const p = join(ROOT, decodeURIComponent(q.url.split("?")[0]));
      const b = await readFile(p);
      res.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream" });
      res.end(b);
    } catch { res.writeHead(404).end(); }
  });
  sv.listen(0, "127.0.0.1", () => ok(sv));
});
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
let failed = false;
const check = (ok, label, extra = "") => {
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${label}${extra ? "  (" + extra + ")" : ""}`);
  if (!ok) failed = true;
};

await page.goto(`http://127.0.0.1:${server.address().port}/dev.html`, { waitUntil: "load" });
await page.waitForFunction(() => {
  const s = document.querySelector("meteogram-card")?.shadowRoot?.querySelector("#chart svg");
  return s && s.querySelectorAll("*").length > 50;
}, null, { timeout: 30000 });

const build = (hours, dense) => page.evaluate(async ([hours, dense]) => {
  const base = document.querySelector("meteogram-card");
  const host = document.createElement("div");
  host.style.cssText = "width:900px;height:420px;position:relative";
  document.body.appendChild(host);
  const el = document.createElement("meteogram-card");
  el.hass = base.hass;
  el.setConfig({ latitude: 58.4314, longitude: 8.8255, meteogram_hours: hours,
    dense_weather_icons: dense, show_wind: true, show_weather_icons: true });
  host.appendChild(el);
  await new Promise((r) => setTimeout(r, 1600));
  const svg = el.shadowRoot.querySelector("#chart svg");
  const q = (s) => [...svg.querySelectorAll(s)];
  const box = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const labels = q("text.temp-label").map(box);
  const icons = q("foreignObject.weather-icon").filter((n) => n.getAttribute("opacity") !== "0").map(box);
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const out = {
    frame: q(".layer-outline line").length, grid: q("g.grid, g.xgrid, g.temperature-axis, g.pressure-axis").length,
    ticks: q("line.day-tic").length,
    labels: labels.length, now: q("text.temp-label-now").length,
    labelOnIcon: labels.filter((l) => icons.some((i) => hit(l, i))).length,
    runs: q("rect.pressure-run").length,
    runGapOrSliver: q("rect.pressure-run").filter((n) => n.getBBox().width < 3).length,
    curve: q("path.pressure-line").length,
  };
  el.remove(); host.remove();
  return out;
}, [hours, dense]);

for (const [hours, dense] of [["24h", true], ["48h", true], ["48h", false], ["120h", true]]) {
  const c = await build(hours, dense);
  const k = `${hours}${dense ? " dense" : ""}`;
  check(c.frame === 0 && c.grid === 0, `${k}: no frame, no grid, no value axes`, JSON.stringify(c));
  check(c.ticks >= 1, `${k}: day separators remain`, `${c.ticks}`);
  check(c.labels >= 2 && c.now === 1, `${k}: current value and highs/lows are labelled`, `${c.labels}`);
  check(c.labelOnIcon === 0, `${k}: no label sits on a visible icon`, `${c.labelOnIcon}`);
  check(c.runs >= 1 && c.runGapOrSliver === 0, `${k}: pressure strip has runs, no slivers`, `${c.runs}`);
  check(c.curve === 0, `${k}: pressure curve is off by default`);
}
check(errors.length === 0, "no page errors", errors[0] ?? "");
await browser.close(); server.close();
console.log(failed ? "lean: FAILED" : "lean: ok");
process.exit(failed ? 1 : 0);
