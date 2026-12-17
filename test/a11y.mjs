/**
 * Accessibility checks in a real browser (Phase 7): axe-core on the dev page in a light and a
 * dark card, plus the things axe cannot judge: the generated chart description, the focus
 * ring, and 44 px touch targets for the info icon and the sun strip.
 *
 *   node test/a11y.mjs        (needs `npm run build`; offline)
 */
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
      if (!p.startsWith(ROOT)) return res.writeHead(403).end();
      res.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream" });
      res.end(await readFile(p));
    } catch { res.writeHead(404).end(); }
  });
  sv.listen(0, "127.0.0.1", () => ok(sv));
});
const axeSource = await readFile(join(ROOT, "node_modules/axe-core/axe.min.js"), "utf8");
let failed = false;
const check = (ok, label, extra = "") => {
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${label}${extra ? "  (" + extra + ")" : ""}`);
  if (!ok) failed = true;
};
const browser = await chromium.launch();

for (const dark of [false, true]) {
  const name = dark ? "dark" : "light";
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/dev.html`, { waitUntil: "load" });
  await page.waitForFunction(() => {
    const s = document.querySelector("meteogram-card")?.shadowRoot?.querySelector("#chart svg");
    return s && s.querySelectorAll("*").length > 50;
  }, null, { timeout: 30000 });
  await page.evaluate((dark) => {
    document.body.style.background = dark ? "#1c1c1c" : "#fff";
    const c = document.querySelector("meteogram-card");
    // The card reads dark mode from hass.themes.darkMode (not from an attribute), exactly as
    // Home Assistant sets it; the theme's own variables are set the way a dark theme would.
    c.hass = { ...c.hass, themes: { ...(c.hass?.themes ?? {}), darkMode: dark } };
    c.style.setProperty("--card-background-color", dark ? "#1c1c1c" : "#fff");
    c.style.setProperty("--primary-text-color", dark ? "#e1e1e1" : "#212121");
    c.style.setProperty("--secondary-text-color", dark ? "#9b9b9b" : "#727272");
    c.style.background = dark ? "#1c1c1c" : "#fff";
  }, dark);
  await page.waitForTimeout(1500);
  const isDark = await page.evaluate(() => document.querySelector("meteogram-card").hasAttribute("dark"));
  check(isDark === dark, `${name}: the card really renders in ${name} mode (host has dark=${dark})`);

  // The chart's own name and description.
  const info = await page.evaluate(() => {
    const svg = document.querySelector("meteogram-card").shadowRoot.querySelector("#chart svg");
    const id = svg.getAttribute("aria-labelledby");
    const d = id && svg.querySelector(`#${id}`);
    return { role: svg.getAttribute("role"), text: d?.textContent ?? "", first: svg.firstElementChild?.tagName };
  });
  check(info.role === "group" && /^Forecast for the next \d+ h: /.test(info.text) && /high -?\d+/.test(info.text),
    `${name}: chart is named by a generated summary`, info.text);
  check(info.first === "desc", `${name}: description is the first child`);

  // axe on the whole page (shadow DOM is pierced by axe-core).
  await page.evaluate(axeSource);
  const res = await page.evaluate(() => globalThis.axe.run({ include: [["meteogram-card"]] }, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
    // Only the card is checked, not the harness page around it.
    rules: { "page-has-heading-one": { enabled: false }, region: { enabled: false },
      "landmark-one-main": { enabled: false } },
  }));
  const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical" || v.impact === "moderate");
  for (const v of bad) console.log("    axe:", v.id, v.impact, v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | "));
  check(bad.length === 0, `${name}: axe finds no violations`, `${res.violations.length} total, ${res.passes.length} rules pass`);

  // Keyboard: Tab reaches the readout area and the focus ring is drawn.
  const ring = await page.evaluate(async () => {
    const host = document.querySelector("meteogram-card");
    const hit = host.shadowRoot.querySelector("rect.readout-hit");
    if (!hit) return null;
    hit.focus();
    const cs = getComputedStyle(hit);
    return { focused: host.shadowRoot.activeElement === hit, stroke: cs.stroke, width: cs.strokeWidth };
  });
  check(ring?.focused && parseFloat(ring.width) >= 2 && ring.stroke !== "none", `${name}: readout area shows a focus ring`, JSON.stringify(ring));

  // 44 px targets.
  const sizes = await page.evaluate(() => {
    const r = document.querySelector("meteogram-card").shadowRoot;
    const dims = (n) => { const b = n.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
    return {
      icon: [...r.querySelectorAll(".attribution-icon")].map(dims),
      sun: [...r.querySelectorAll("rect.sun-strip-hit")].map(dims),
    };
  });
  check(sizes.icon.every(([w, h]) => w >= 44 && h >= 44), `${name}: info icon is at least 44 px`, JSON.stringify(sizes.icon));
  check(sizes.sun.every(([w, h]) => w >= 44 && h >= 44), `${name}: sun strip taps are at least 44 px`, `${sizes.sun.length} targets, min ${JSON.stringify(sizes.sun.reduce((m, d) => [Math.min(m[0], d[0]), Math.min(m[1], d[1])], [1e9, 1e9]))}`);
  check(errors.length === 0, `${name}: no page errors`, errors.join("; "));
  await page.close();
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
