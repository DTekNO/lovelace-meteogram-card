// display_mode full is richer than core (legend row), gust-coloured wind pointers, rain as one rate scale, legacy show_pressure ignored.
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

const build = (mode, hours) => page.evaluate(async ([mode, hours]) => {
  const base = document.querySelector("meteogram-card");
  const host = document.createElement("div");
  host.style.cssText = "width:900px;height:420px;position:relative";
  document.body.appendChild(host);
  const el = document.createElement("meteogram-card");
  el.hass = base.hass;
  el.setConfig({ latitude: 58.4314, longitude: 8.8255, display_mode: mode, meteogram_hours: hours,
    show_wind: true, show_weather_icons: true, show_precipitation: true, show_cloud_cover: true,
    show_pressure: true /* legacy key: must be ignored without an error */ });
  host.appendChild(el);
  await new Promise((r) => setTimeout(r, 1800));
  const svg = el.shadowRoot.querySelector("#chart svg");
  const q = (s) => [...svg.querySelectorAll(s)];
  const out = {
    legend: q("g.layer-legend .legend-entry").length,
    legendText: q("g.layer-legend .legend-text").map((n) => n.textContent),
    plotH: el._chartHeight,
    curve: q("path.pressure-line").length,
    levels: [...new Set(q("g.layer-wind .wind-pointer").map((n) => n.getAttribute("class")))],
    rainMax: Math.max(0, ...q("text.rain-label").map((n) => parseFloat(n.textContent))),
    rainBars: q("rect.rain-bar, rect.rain-max-bar").length,
    nodes: svg.querySelectorAll("*").length,
  };
  el.remove(); host.remove();
  return out;
}, [mode, hours]);

const full = await build("full", "48h");
const core = await build("core", "48h");
console.log("  full:", JSON.stringify(full.legendText));
check(full.legend >= 3, "full has a legend row with several entries", `${full.legend}`);
check(core.legend === 0, "core has no legend row", `${core.legend}`);
check(full.nodes > core.nodes && full.plotH < core.plotH, "full is richer than core (more drawn, plot gives the room)",
  `nodes ${full.nodes} vs ${core.nodes}, plot ${full.plotH} vs ${core.plotH}`);
check(full.legendText.some((t) => /Rain \(.+\/h\)/.test(t)), "legend gives rain as a rate");
check(full.curve === 0 && core.curve === 0, "no pressure curve even with the legacy show_pressure key");
check(full.levels.every((c) => /gust-[0-3]/.test(c)) && full.levels.length >= 1, "wind pointers carry a gust colour step", full.levels.join(" | "));

// Rain is a rate: one bar scale at every resolution (a 6 h slot is not 6x a 1 h one).
const r24 = await build("core", "48h");
const r240 = await build("core", "240h");
check(r240.rainMax <= r24.rainMax * 1.5 + 1, "rain labels are comparable between 1 h and folded 6 h slots",
  `48h max ${r24.rainMax}, 240h max ${r240.rainMax}`);

check(errors.length === 0, "no page errors", errors[0] ?? "");
await browser.close(); server.close();
console.log(failed ? "modes: FAILED" : "modes: ok");
process.exit(failed ? 1 : 0);
