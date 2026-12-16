/**
 * The point readout in a real browser: hover, tap/click to pin, tap elsewhere, edges,
 * keyboard only, a redraw with a pinned hour, and `tooltip: false`.
 *
 *   node test/readout.mjs        (needs `npm run build`; offline, met.no is served from the fixture)
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const FIXTURE = join(ROOT, "test/fixtures/metno-forecast.json");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".map": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };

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
if (!existsSync(FIXTURE)) { console.error("No fixture."); process.exit(2); }
const fixture = JSON.parse(await readFile(FIXTURE, "utf8"));
const frozen = new Date(new Date(fixture.capturedAt).getTime() + 60_000).toISOString();

let failed = false;
const check = (ok, label, extra = "") => {
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${label}${extra ? "  (" + extra + ")" : ""}`);
  if (!ok) failed = true;
};
const errors = [];
const browser = await chromium.launch();

async function open(contextOpts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, ...contextOpts });
  const pg = await ctx.newPage();
  await pg.addInitScript((iso) => {
    const Real = Date;
    const fixedMs = new Real(iso).getTime();
    class Frozen extends Real {
      constructor(...a) { super(...(a.length ? a : [fixedMs])); }
      static now() { return fixedMs; }
    }
    globalThis.Date = Frozen;
  }, frozen);
  await pg.route((u) => u.hostname.endsWith("met.no"), (r) => r.fulfill({
    status: 200, contentType: "application/json",
    headers: { expires: new Date(new Date(frozen).getTime() + 3600_000).toUTCString() },
    body: JSON.stringify(fixture.body) }));
  await pg.route((u) => u.hostname.includes("githubusercontent") || u.pathname.endsWith(".svg"),
    (r) => r.fulfill({ status: 200, contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>` }));
  pg.on("pageerror", (e) => errors.push(String(e)));
  await pg.goto(`http://127.0.0.1:${server.address().port}/test.html`, { waitUntil: "load" });
  await pg.waitForFunction(() => {
    const s = document.querySelector("meteogram-card")?.shadowRoot?.querySelector("#chart svg");
    return s && s.querySelectorAll("*").length > 50;
  }, null, { timeout: 30_000 });
  return pg;
}

const state = (pg) => pg.evaluate(() => {
  const root = document.querySelector("meteogram-card").shadowRoot;
  const tip = root.querySelector(".readout-tip");
  const box = root.querySelector(".readout-tip-box");
  const guide = root.querySelector(".readout-guide");
  return {
    visible: !!tip && tip.style.display !== "none",
    text: root.querySelector(".readout-tip-text")?.textContent ?? "",
    left: box ? +box.getAttribute("x") : null,
    width: box ? +box.getAttribute("width") : null,
    guideShown: !!guide && guide.style.display !== "none",
    guideX: guide ? +guide.getAttribute("x1") : null,
    dots: [...root.querySelectorAll(".readout-dot")].filter((d) => d.style.display !== "none").length,
    live: root.getElementById("readout-live")?.textContent ?? "",
    svgW: root.querySelector("#chart svg").viewBox.baseVal.width,
  };
});
const plotBox = (pg) => pg.evaluate(() => {
  const r = document.querySelector("meteogram-card").shadowRoot.querySelector(".readout-hit");
  if (!r) return null;
  // The test page puts the card below the fold; mouse coordinates are viewport ones.
  r.scrollIntoView({ block: "center" });
  const b = r.getBoundingClientRect();
  return { x: b.x, y: b.y, w: b.width, h: b.height };
});
const redrawn = async (pg, fn) => {
  await pg.evaluate(fn);
  await pg.waitForTimeout(1200);
};

{
  const pg = await open();
  const b = await plotBox(pg);
  check(!!b, "hit area exists by default (tooltip is on without the key)");
  const cx = b.x + b.w * 0.4, cy = b.y + b.h / 2;

  check(!(await state(pg)).visible, "panel starts hidden");
  await pg.mouse.move(cx, cy);
  let s = await state(pg);
  check(s.visible && /Temperature/.test(s.text), "hover shows the panel", s.text.split("\n")[0]);
  check(s.guideShown && s.dots >= 1, "hover shows guide line and curve markers", `${s.dots} markers`);
  const hoverX = s.guideX;
  await pg.mouse.move(cx + 60, cy);
  s = await state(pg);
  check(s.guideX > hoverX, "guide follows the pointer");
  check(s.live === "", "hover does not spam the screen-reader region");
  await pg.mouse.move(b.x - 20, cy);
  check(!(await state(pg)).visible, "leaving the plot hides a hover panel");

  await pg.mouse.click(cx, cy);
  s = await state(pg);
  const pinnedText = s.text;
  check(s.visible && s.live.length > 0, "click pins and announces", s.live.slice(0, 40));
  await pg.mouse.move(cx + 120, cy);
  check((await state(pg)).text === pinnedText, "pinned panel ignores hover");
  await pg.mouse.click(cx, cy);
  check(!(await state(pg)).visible, "clicking the same hour again unpins");

  await pg.mouse.click(cx, cy);
  await pg.locator("meteogram-card #chart svg").first().click({ position: { x: 450, y: 6 }, force: true });
  check(!(await state(pg)).visible, "tap elsewhere on the chart closes it");

  await pg.mouse.click(b.x + 1, cy);
  s = await state(pg);
  check(s.visible && s.left >= 0, "panel inside the card at the left edge", `x=${s.left}`);
  await pg.mouse.click(b.x + b.w - 1, cy);
  s = await state(pg);
  check(s.visible && s.left + s.width <= s.svgW + 1, "panel inside the card at the right edge",
    `right=${Math.round(s.left + s.width)} of ${s.svgW}`);
  await pg.mouse.click(b.x + b.w - 1, cy);

  // ---- keyboard only
  await pg.locator("meteogram-card .readout-hit").focus();
  await pg.keyboard.press("ArrowRight");
  const first = await state(pg);
  check(first.visible && first.live.length > 0, "first arrow opens the panel and announces");
  await pg.keyboard.press("ArrowRight");
  const second = await state(pg);
  check(second.guideX > first.guideX && second.text !== first.text, "right arrow moves one slot");
  await pg.keyboard.press("End");
  const end = await state(pg);
  check(end.guideX > second.guideX, "End jumps to the last slot");
  await pg.keyboard.press("Home");
  check((await state(pg)).guideX === first.guideX, "Home jumps to the first slot");
  await pg.keyboard.press("Escape");
  check(!(await state(pg)).visible, "Escape closes");
  const aria = await pg.evaluate(() => {
    const r = document.querySelector("meteogram-card").shadowRoot.querySelector(".readout-hit");
    return { tab: r.getAttribute("tabindex"), role: r.getAttribute("role"), label: r.getAttribute("aria-label"),
      live: document.querySelector("meteogram-card").shadowRoot.getElementById("readout-live").getAttribute("aria-live") };
  });
  check(aria.tab === "0" && aria.role === "application" && aria.label?.length > 10 && aria.live === "polite",
    "focusable, labelled, polite live region");

  // ---- redraw with a pinned hour
  await pg.keyboard.press("ArrowRight");
  await pg.keyboard.press("ArrowRight");
  await pg.keyboard.press("ArrowRight");
  const before = await state(pg);
  const timeLine = before.text.split(/(?=Temperature)/)[0];
  await redrawn(pg, () => { const c = document.querySelector("meteogram-card");
    c.setConfig({ ...(c._config ?? {}), show_wind: false }); });
  const after = await state(pg);
  check(after.visible && after.text === before.text, "pinned hour survives a redraw", timeLine);
  const focusKept = await pg.waitForFunction(() =>
    document.querySelector("meteogram-card").shadowRoot.activeElement?.getAttribute("class") === "readout-hit",
    null, { timeout: 3000 }).then(() => true, () => false);
  check(focusKept, "keyboard focus survives a redraw");
  await pg.keyboard.press("End");
  await redrawn(pg, () => { const c = document.querySelector("meteogram-card");
    c.setConfig({ ...(c._config ?? {}), show_wind: true, meteogram_hours: "12h" }); });
  const gone = await state(pg);
  check(!gone.visible, "pinned hour that left the window closes, never retargets", gone.text.slice(0, 30));

  // ---- off switch
  await redrawn(pg, () => { const c = document.querySelector("meteogram-card");
    c.setConfig({ ...(c._config ?? {}), meteogram_hours: "48h", tooltip: false }); });
  check((await plotBox(pg)) === null, "tooltip: false removes the hit area");
  await redrawn(pg, () => { const c = document.querySelector("meteogram-card");
    c.setConfig({ ...(c._config ?? {}), tooltip: true }); });
  check((await plotBox(pg)) !== null, "tooltip: true brings it back");
  await pg.context().close();
}

{
  // ---- touch: a tap pins, and vertical scrolling is left to the browser
  const pg = await open({ hasTouch: true, isMobile: false });
  const b = await plotBox(pg);
  await pg.touchscreen.tap(b.x + b.w * 0.5, b.y + b.h / 2);
  const s = await state(pg);
  check(s.visible && /Temperature/.test(s.text), "tap pins the panel");
  const ta = await pg.evaluate(() => getComputedStyle(
    document.querySelector("meteogram-card").shadowRoot.querySelector(".readout-hit")).touchAction);
  check(ta === "pan-y", "hit area leaves vertical scrolling alone", ta);
  await pg.context().close();
}

check(errors.length === 0, "no page errors", errors[0] ?? "");
await browser.close(); server.close();
console.log(failed ? "readout: FAILED" : "readout: ok");
process.exit(failed ? 1 : 0);
