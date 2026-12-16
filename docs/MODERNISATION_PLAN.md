# Modernisation plan — Meteogram Card

Written 2026-12-16 against `main` at `30ebbcf` (package version 2026.11.2). Status: **proposal for
review**. No card code was changed in producing it. It was written from reading `src/`, `test/`,
`README.md`, `AGENTS.md`, `ANIMATION.md`, `doc/ROADMAP.md`, `doc/DEV.md`, the changelogs and the
CI workflows. `npm install` was not run, so the unit and browser tests were read, not executed;
every "how to verify" below assumes a normal dev machine.

Wanted by the owner: a **leaner look**; **tooltips with weather details**; **rain bars with rounded
ends showing maximum and minimum precipitation** where the data has it — plus whatever else makes
sense (config/editor, accessibility, performance, theming, tests, build).

---

## 1. Review findings

### 1.1 What the card is

A Lit web component (`custom:meteogram-card`) drawing one SVG chart with D3: temperature curve with
gradient, rain/snow bars, cloud band, pressure curve, wind barbs, weather icons, a day/night strip
and date/hour labels. Data comes from a Home Assistant `weather` entity (subscription, HA 2023.9+)
or directly from met.no (browser `fetch`, `localStorage` cache). ~7.8k lines of TypeScript, 13
translation files, a HACS-distributed single `dist/meteogram-card.js`.

### 1.2 Architecture

| Area | State | Note |
|---|---|---|
| `src/meteogram-card-class.ts` | **5052 lines, ~80 methods** | Lifecycle, two data sources, both timers, visibility handling, sizing, diagnostics, info panel, render. The "god class" the ESLint config itself mentions. |
| `src/meteogram-chart.ts` | 1849 lines | One class, one `draw*` method per band. Each drawer owns a `<g>` layer; most are keyed d3 joins (animation work, `ANIMATION.md`). Axes/grid/labels/legends are **not** yet joins. |
| `src/layout.ts` | 154 lines, unit tested | Good: one pure function decides every band position. Still carries "legacy" constants whose own comments say they are wrong (dead space in core/focussed modes). |
| `src/weather-api.ts` (935), `weather-entity.ts` (873) | OK, heavily guarded | The met.no rules in `AGENTS.md` are load-bearing and well tested (`test/fetch-guards.mjs`, `error-report.test.ts`, `api-status.test.ts`). **Not to be touched by this plan.** |
| `src/config-form.ts` + `meteogram-card-editor.ts` | Modern: HA schema form | Rewritten recently; labels/helpers translated; no cross-field help, no preview. |
| `src/solar.ts`, `conversions.ts`, `translations.ts`, `api-status.ts` | Small, pure, tested | Good model for how new logic should be written. |
| Styles | Lit `css` + `styles:` config → CSS custom properties on host | Dark-mode override via `modes: dark`. Two config formats (old one rejected). Some colours are still chosen in JS. |

### 1.3 Rendering approach

* D3 drawing into a persistent SVG, one layer per band; keyed joins on forecast **timestamp** (the
  traps are documented and were each hit once).
* Geometry from `chartLayout()`; bands declared to it.
* Byte-level snapshot compare (`test/snapshot.mjs`, `compare.mjs`) plus `geometry.mjs` guard
  refactors. A remarkable amount of regression infrastructure for a small card — keep it.
* The x scale is **by index**, while met.no is hourly then 6-hourly. Every feature that needs "which
  time is this x" has to work around that (wind barbs, pressure window, tap → hour). Recurring
  theme in `ROADMAP.md`.

### 1.4 Precipitation — the state of the user's #1 item

* `rainMin` is fetched (met.no `precipitation_amount_min`; entity `precipitation_min`), validated,
  cached, unit-converted, sliced — **and never drawn**.
* `rainMax` is drawn as a second, lighter, zero-anchored bar *behind* the rain bar
  (`drawRainBars`, `meteogram-chart.ts:1127`). So a "maximum" exists, a *range* does not.
* Bars are square `rect`s, `height = … * 0.7` (an unexplained fudge), with a 2 px floor.
* Labels (`rain-label`, `rain-max-label`) are enter-only and are removed by hand every redraw — not
  yet joined/animated.
* The range exists for **few users**: met.no only supplies it in the Nordic model area, and HA's
  weather entity has no standard min/max field (`precipitation_min/max` are read opportunistically).
  So the fall-back (single bar, today's look) is the common case and must look deliberate.
  Note `README.md` says the card "uses the complete endpoint to retrieve precipitation probability"
  — `precipitation_probability` is not read anywhere that I found; verify and fix the README.

### 1.5 Interaction / tooltips

* The only interactive element is the sun strip: native `<title>` for hover **plus** a custom tap
  panel (positioning, dismissal, namespaced handler, `test/sun-tap.mjs`). It is a good prototype of
  the machinery a readout needs and should be **generalised, not duplicated**.
* No readout for any other series (issue #31). Wind barbs have to be decoded by eye.
* The info icon has `tabindex`, `aria-label`, `aria-expanded`; the chart does not.

### 1.6 Weaknesses and drift

1. **God class** — `meteogram-card-class.ts`; any change risks the fetch/timer paths.
2. **Documentation drift.** `AGENTS.md` says D3 is "loaded globally (`window.d3`)"; the code imports
   and bundles it and `ensureD3Loaded()` is an empty stub. `types.ts` still has `show_rain`,
   `focussed`, and a `display_mode` union that omits `minimal` (docs mention it). Release notes exist
   in `RELEASE_NOTES.md` **and** `doc/RELEASE_NOTES.md`. `doc/DEV.md` documents a cache key that no
   longer matches `AGENTS.md`. `doc/` (existing) vs `docs/` (this plan) — see open questions.
3. **Repo clutter:** `tmp/new 6.txt` (a pasted DOM dump), two standalone D3 prototype HTML files in
   `src/`, `lovelace-meteogram-card.iml`, `test.html` + `dev.html`.
4. **Bundle:** `import * as d3 from 'd3'` pulls all of D3 into a single un-split file served to
   dashboards. Only scale/shape/selection/transition/axis/time-format are used.
5. **Build config:** `tsconfig` target `es2019` vs terser `ecma: 2020`; Rollup comment says "Keep
   comments" next to `comments: false`; no type-check step in CI (`rollup-plugin-typescript` with
   `noEmitOnError` is the only gate; ESLint is not run in CI).
6. **CI:** `npm test` runs **only on release**. PRs/pushes run HACS validation only. The ~25
   Playwright scripts (`test:browser`) are never run by CI and need `dist/` built first; the
   `test:browser` npm script lists 8 of the ~20 `.mjs` files.
7. **Accessibility:** SVG has no `role`/accessible name/description; information is colour- and
   position-only; no keyboard route to values; `animate` ignores `prefers-reduced-motion`; the
   sun-strip hit targets are pointer-only.
8. **Look:** dense — frame, grid, two value axes, legend, date row, hour row, wind band, cloud band,
   icons that sit 40 px above the curve and collide with its peaks (`ROADMAP.md`).
9. **Layout model leftovers:** `LEGACY_TOP_RESERVE` mismatches leave ~20 px (core) / ~10 px
   (focussed) of dead space at the bottom.
10. **Fetch-path fragility** is documented and guarded (good) but means any change touching
    `weather-api.ts` has a high cost — this plan routes around it deliberately.

---

## 2. Existing plans and their status

| Source | What it holds | Status |
|---|---|---|
| `doc/ROADMAP.md` (last reassessed 2026-08-21, "clean look" section added after) | Six phases + "clean look" design essay, "Phase 7" readout, seven open review questions | **Status: for review — none of the clean-look decisions were ever answered, and none of the phases is built.** Phase 4 (precipitation range) was marked "do this first" and is still not started. |
| `next-gen` branch (~800 lines header/imagery) | Phase 2–3 sketch | Never wired in, 124+ commits behind. **Discard** (the roadmap agrees). |
| `ANIMATION.md` | Staged refactor to persistent SVG + keyed joins | Stages 1, 2, 5 done; stage 3 done for line/rain/cloud/pressure/wind/icons; **open:** axes/grid/labels/legends joins; stage 4 (transitions, `animate`) wired but partly default-off; SVG hand-over to replacement element "parked" (cosmetic 200 ms blank). |
| `AGENTS.md` "Future Development Notes" | Configurable gradient, frost zone, cache compression, multi-entity comparison | Unscheduled wish list. Only "configurable gradient" overlaps this plan (theming). |
| Issue #31 (readout), #24/#46 (sizing) | Readout requested; sizing fixed | #31 open → this plan's Phase 2. |

**This plan supersedes the *ordering* in `ROADMAP.md`, not its analysis.** The design reasoning there
(resolution-driven decisions, pressure trend bands, wind-arrow direction hazard, in-place labelling)
is good and is referenced rather than repeated. Where this plan decides something the roadmap left
open, it says so; the user's brief (lean look, tooltips, rounded min/max rain bars) answers several
of the roadmap's questions already (see §6).

---

## 3. Goals and non-goals

**Goals**

1. A leaner, calmer chart by default-compatible opt-in, then by default once proven.
2. A tooltip/readout showing the full detail for any hour, usable by tap, hover and keyboard.
3. Rain bars: rounded, one bar per hour spanning min→max with the expected amount marked; clean
   fallback when no range exists.
4. Smaller, faster bundle; a card class that can be changed without touching the fetch path.
5. Accessible by default; themeable with documented tokens.
6. CI that runs the lint, type-check, unit and browser tests on every PR.

**Non-goals / hard constraints**

* **No change to how the card talks to met.no.** Nothing in this plan adds a request, header,
  timer or second path (`AGENTS.md` rules 1–11). Multi-resolution reads series already in the
  payload. Any step touching `weather-api.ts` beyond *parsing* more fields from the same response
  needs `test/fetch-guards.mjs` + `error-report.test.ts` green and a real-browser check.
* No breaking YAML. New behaviour is opt-in via new keys until a deliberate default flip, announced
  in release notes (wind direction convention especially).
* Keyed joins on timestamp, bands declared to `layout.ts`, all three display modes kept.
* No new runtime dependencies (remove, if anything).

---

## 4. Phases

Conventions: each step is one PR, ships on its own as a calendar-versioned release (`2026.12.x`,
betas via tag suffix, as the release workflow already allows), and leaves the card working. "Files"
lists what is expected to change; "Verify" is how to prove it. `snapshot` = `node test/snapshot.mjs`
+ `compare.mjs` (byte-exact no-op proof); `geometry` = `test/geometry.mjs`; `unit` = `npm test`;
`browser` = `npm run build && npm run test:browser`.

### Phase 0 — Safety net and housekeeping (no user-visible change)

**0.1 CI that actually gates.** Add a workflow on `pull_request` and `push`: `npm ci`, `npm run
lint`, `tsc --noEmit`, `npm test`, `npm run build`, then the browser tests (Playwright with
`npx playwright install --with-deps chromium`). Make `test:browser` run *every* `test/*.mjs` that is
meant to run (a small runner script) instead of a hand-maintained list of 8.
*Outcome:* a PR with a broken test cannot merge. *Files:* `.github/workflows/ci.yml`,
`package.json`, `test/run-browser.mjs`. *Verify:* open a PR that deliberately breaks one test; CI
red.

**0.2 Baseline numbers.** Record bundle size (raw/gzip), draw time for the 48 h and 240 h fixtures,
and snapshot hash in `docs/BASELINE.md`; add a size check to CI that fails on +10 %. *Files:*
`docs/BASELINE.md`, `tools/size-check.mjs`. *Verify:* run locally; CI prints the delta.

**0.3 Clean up the repo.** Delete `tmp/new 6.txt`, the `.iml`; move the two `src/*.html` D3
prototypes to `doc/prototypes/` (or delete); collapse the two release-notes files into one;
make `doc/DEV.md` match `AGENTS.md` for cache keys. *Verify:* `npm run build` + `unit` unchanged;
`git grep "new 6"` empty.

**0.4 Fix drift in docs and types.** `AGENTS.md`: D3 is bundled, not global; drop `ensureD3Loaded`;
`types.ts`: remove `show_rain`/stale comments, include `minimal`; fix README claim about
precipitation probability (or implement it — see questions). *Verify:* `tsc --noEmit`, lint, `unit`.

**0.5 Decide where plans live** (`doc/` vs `docs/`) and merge this file with `ROADMAP.md` into one
status-tracked roadmap (see open question Q9). *Files:* docs only.

### Phase 1 — Rain: rounded min/max range bars *(first feature; the roadmap's own "do this first")*

Constraint carried from `ANIMATION.md`: keep the join keyed on `d.t`, enter/update/exit intact.

**1.1 Pure precipitation model.** New `src/precip.ts` with
`precipSlots(data, N) → {t, index, expected, min, max, hasRange}[]`. Rules: `expected` from `rain`;
`min`/`max` used only when both are numbers and `min ≤ expected ≤ max` (clamp and flag otherwise);
`hasRange` is **per slot** (met.no gives the range only for the hourly part, not 6-hourly); series
absent → no range. Replaces the scattered `_dataAvailability.precipitationMinMax` checks in the
drawer. *Files:* `src/precip.ts`, `test/precip.test.ts`. *Verify:* `unit` with cases: full range,
no range, hourly-then-6-hourly mix, `min>expected`, nulls, zero.

**1.2 One rounded bar per slot.** In `drawRainBars` replace the two zero-anchored bars with a single
rounded `rect` per slot: top at `yPrecip(max)`, bottom at `yPrecip(min)` for range slots, and
zero→expected for slots without range (today's look, now with rounded top). `rx = min(barWidth/2,
radius)`, radius a token (default 3 px). Floor: a trace of rain stays ≥ 2 px tall. Drop the `*0.7`
fudge only after confirming against the fixtures what it compensates for (document the finding).
Keep `joinBars` and exit-to-baseline. *Files:* `meteogram-chart.ts` (`drawRainBars`), `precip.ts`.
*Verify:* `geometry` (bar bounds inside plot), `redraw`/`join` browser tests, new browser test
`rain-range.mjs`: exit/enter with a shrinking range animates without NaN; screenshot of the Nordic
fixture and of a non-Nordic fixture compared by eye. `snapshot` will legitimately change; re-capture.

**1.3 Expected-amount marker.** Draw the expected value inside the range as a rule or a darker inset
segment (decide by eye on the wet fixture; must stay visible when min≈max). Appears only for range
slots; non-range slots are already "expected". *Verify:* browser screenshot at 48 h and 120 h;
`geometry`.

**1.4 Labels.** Join (not enter-only) the labels; show `max` (or the range, `0.4–1.2`) at the bar
top, de-cluttered with the existing width-based thinning; keep the 1-decimal/0-decimal rule and unit.
*Verify:* `redraw` test (no leaked `.rain-label`), 240 h fixture stays legible.

**1.5 Theming and docs.** Tokens `meteogram-rain-bar-color` (existing), `meteogram-rain-range-color`
(replaces the max colour; old name still honoured), `meteogram-rain-bar-radius`. README table and
`STYLES.md` updated; the "range is absent for most people" text rewritten for the new look.
*Verify:* `unit` for the style-variable parser; visual check in dark mode.

*Optional 1.6 (see Q4):* if the user wants ranges outside the Nordic area, derive a *probability
band* from `precipitation_probability` (already in met.no's "complete" product) — a fetch-path-free
parse change only. Not started without an answer.

### Phase 2 — Tooltips / point readout (issue #31)

Design rules from the roadmap stand: tap first, hover as convenience, one panel (not one per series),
missing fields are *omitted not blanked*, panel keyed on time, honest about 6-hour slots.

**2.1 Slot lookup and formatter (pure).** `src/readout.ts`: `slotAtX(x, times, scale)` →
`{index, t, spanHours}` (nearest slot with its interval, so a 6-hourly point reports "14:00–20:00");
`describeSlot(data, i, units, lang)` → ordered rows (temperature, feels-like if available, condition
text from the symbol code, precipitation *expected + range*, wind *speed/gust/from-direction as
compass + degrees*, cloud %, pressure, sun state). Uses existing `conversions.ts` and `translations.ts`.
*Verify:* `unit` with the real fixture (hourly and 6-hourly slot, each field missing in turn).

**2.2 Generalise the sun-strip panel into a shared overlay.** Extract the panel code from
`drawSunStrip` into `src/tooltip.ts` (`showAt(rootSvg, anchorX, content)`, `hide`, positioning that
keeps it inside the card, dismissal, namespaced events); the sun strip is re-implemented on it.
*Files:* `tooltip.ts`, `meteogram-chart.ts`. *Verify:* `sun-tap.mjs` unchanged and green; `snapshot`
no-op for the chart (panel is created lazily).

**2.3 Hit layer + cursor guide.** One transparent `rect` over the plot (topmost layer, below the sun
strip hits) handling `pointermove` (mouse/pen: show on hover with a thin vertical guide and point
markers on the curve) and `click`/touch (pin; second tap elsewhere or Esc dismisses). Disabled when
`tooltip: false`. Must not break scrolling on touch (`touch-action: pan-y`). *Verify:* new
`readout.mjs` browser test: hover shows, tap pins, tap outside closes, panel stays inside card at
both edges, no listeners left after remount (extend `listener-leak.mjs`).

**2.4 Survive redraws.** The panel pins to a timestamp: on redraw it moves with that hour; if the
hour left the window it closes. Never retargets silently. *Verify:* `redraw.mjs`-style test advancing
the fixture one hour with a pinned panel.

**2.5 Keyboard and screen reader.** The plot becomes focusable (`tabindex=0`, `role="application"`
or a roving listbox): ←/→ move by slot, Home/End jump, Esc closes; the panel text is mirrored into an
`aria-live="polite"` region. See Phase 5 for the rest of a11y. *Verify:* browser test with keyboard
only; axe scan (Phase 8).

**2.6 Config + docs.** `tooltip: true` (default true once 2.3–2.5 are green), editor toggle, README
section including the wind-from convention. *Verify:* editor renders the toggle; YAML without the key
behaves as default.

### Phase 3 — Foundations for a leaner look (refactors, each snapshot-proven no-ops)

The lean look touches nearly every drawer; doing it inside two 1.8k/5k-line files is the main risk.
Do these first.

**3.1 Split `meteogram-chart.ts` into per-band modules** (`bands/temperature.ts`, `rain.ts`, `wind.ts`,
`cloud.ts`, `pressure.ts`, `sun-strip.ts`, `axes.ts`, `icons.ts`) with a thin orchestrator.
One band per PR. *Verify each:* `snapshot` byte-identical, `geometry`, `unit`, `browser`.
**3.2 Extract the data/fetch half of the card class** (`controllers/` — forecast source, timers,
visibility) as Lit reactive controllers *without changing any behaviour or file the met.no rules
name* beyond moving it; `test/fetch-guards.mjs` and `cache-expiry.mjs` must pass untouched. Do this
last in the phase and only if 3.1 went smoothly; it is the riskiest item in the plan and is optional
for the user-facing goals. *Verify:* all fetch tests, `multi-card`, `reconnect`, `handoff`.
**3.3 Finish the keyed joins** for axes, grid, date and hour labels, legends (`ANIMATION.md` stage
3 tail) and make `animate` honour `prefers-reduced-motion`. *Verify:* `snapshot` (or `geometry` where
wrappers are added), `redraw`.
**3.4 Retire the legacy layout constants** (`LEGACY_TOP_RESERVE`) so `slack` is zero in every mode,
behind a snapshot re-capture and `layout.test.ts` updates. *Verify:* `layout.test.ts`,
`panel-ratchet.mjs`, `panel-growth.mjs`, visual check of core/focussed.

### Phase 4 — Multi-resolution series (prerequisite for in-place labels at long spans)

**4.1 Parse `next_6_hours`/`next_12_hours` fully** into separate series from the *same* response
(entity mode: derive 6/12-hour aggregates from hourly data). Cache format version bump with
migration; required-arrays check updated. *Careful:* parsing only — no fetch change; run fetch
guards. *Files:* `weather-api.ts` (parser only), `weather-entity.ts`, `types.ts`.
**4.2 Choose resolution from the span** (≤72 h hourly, ≤168 h 3-hourly style aggregation, beyond
that 6 h), with `resolution: auto|hourly|6h` config. *Verify:* `unit` on the aggregation (precip
sums, temperature mean/extremes, wind vector mean, symbol = most severe); `geometry` at 240 h.
**4.3 Make x time-based, not index-based**, so slots with different intervals draw correctly and
`slotAtX` (2.1) becomes exact. *Verify:* `snapshot` re-capture, `join.mjs`, readout tests.

### Phase 5 — The leaner look (opt-in `look: lean`, default flip later)

Decisions follow the brief; the roadmap's open questions are listed in §6. Everything is behind one
config key so existing dashboards do not change: `look: classic | lean` (default `classic` until
5.7). Every step ships independently under that key.

**5.1 Frame and grid recede.** Lean: no outer frame, grid reduced to faint day separators, no axis
lines. *Verify:* `geometry`, screenshots light/dark, `compare` shows classic unchanged.
**5.2 Axes → in-place values.** Drop the temperature and pressure axes; label the current value and
each day's high/low on the curve (needs 4.x at long spans; before that lean is limited to ≤72 h and
falls back to classic grid beyond it, stated in docs). *Verify:* `unit` for the "which points to
label" function; screenshot at 24/48/120 h.
**5.3 Icon band.** Move weather icons from "40 px above the curve" to a fixed band so they never
collide with labels (roadmap decision #1, subject to Q1). Band declared to `layout.ts`.
**5.4 Pressure as a trend strip** using the roadmap's decided bands (0.8/2.5/4.0 hPa/day, 4 h minimum
run, one solid rect per run); `show_pressure` keeps the curve available. Pure `pressureRuns()` with
unit tests against the recorded fixture (28/63/101/45 hours).
**5.5 Wind.** `wind_style: barbs | arrows` (barbs untouched, still in knots). Arrows carry the
compass letter and the tooltip states the convention (roadmap hazard). Default stays barbs. *Verify:*
`unit` for the direction convention; screenshot both.
**5.6 Typography and density.** One type scale via tokens, fewer legend entries (the readout names
series), tighter vertical rhythm in `layout.ts`. *Verify:* `layout.test.ts`.
**5.7 Flip the default** to `lean` in a *minor* release with a visible release-note headline and an
easy `look: classic` escape; only after two releases of opt-in feedback.

### Phase 6 — Config and editor

**6.1 Config normalisation module.** One `normaliseConfig()` (pure, tested) handling legacy keys
(`focussed`, `show_rain`, old `styles:` format), defaults (shared with `CARD_DEFAULTS`) and
validation with friendly console warnings; `setConfig` calls it. *Verify:* `unit` with every legacy
shape in README/release notes.
**6.2 Editor additions** for `look`, `tooltip`, `wind_style`, `resolution`, rain radius; grouped
sections; helper text; keep the "no `assertConfig`" rule. *Verify:* editor loads in the dev harness
with YAML that has none of the new keys; `config-form` unit test on schema shape.
**6.3 Card integration extras:** `getStubConfig()` that pre-fills a sensible weather entity,
`getCardSize`/`getGridOptions` (sections view min/max rows/columns), `getConfigForm` preview.
*Verify:* add-card dialog shows the card with data; sections view resizes.
**6.4 Style tokens in the editor** (colour pickers for 6–8 key tokens) — optional.

### Phase 7 — Accessibility

**7.1 SVG semantics:** `role="img"` + `aria-labelledby` pointing at a generated `<title>`/`<desc>`
summary ("Forecast for the next 48 h: high 12 °, low 4 °, rain expected Thursday 14:00–17:00…").
**7.2 Not by colour alone:** rain and temperature differences use position/shape/labels too; check
contrast of every token default in both themes (target 4.5:1 for text, 3:1 for graphics).
**7.3 Reduced motion** (done in 3.3), **focus styles** for the plot and info icon, 44 px minimum hit
targets for the sun strip and tooltip trigger.
**7.4 Automated checks:** axe-core in a Playwright test on the dev harness, in CI.

### Phase 8 — Performance and build

**8.1 Tree-shake D3:** replace `import * as d3 from 'd3'` with the specific `d3-scale`,
`d3-shape`, `d3-selection`, `d3-transition`, `d3-array`, `d3-time-format` imports. Target: ≥ 40 %
smaller bundle (to be measured against 0.2). *Verify:* `snapshot` no-op, size-check.
**8.2 Build modernisation:** align `tsconfig` target with terser (`es2020`+), drop the misleading
comment, add `tsc --noEmit` script, consider Vite/esbuild only if Rollup becomes a burden (not
proposed by default). *Verify:* CI build, load `dist` in dev harness.
**8.3 Runtime work:** debounce `ResizeObserver` redraws to one per frame; skip redraw when the data
hash and size are unchanged (partly present); lazy-draw when off-screen (IntersectionObserver
exists); measure with the 240 h fixture, budget < 30 ms per redraw. *Verify:* a timing assertion in
`redraw.mjs`, numbers in `BASELINE.md`.
**8.4 Dependencies:** keep `lit` and D3 modules current; `npm audit` in CI (informational).

### Phase 9 — Theming

**9.1 Token inventory:** one documented list (`docs/THEMING.md`) of all `--meteogram-*` variables
with defaults for light/dark and mapping to HA theme variables (`--primary-text-color`,
`--divider-color`, `--secondary-text-color`); remove colours chosen in JS (gradient stops become
tokens: `meteogram-temp-cold/mid/warm`).
**9.2 Follow HA theming properly:** derive the dark-mode switch from HA's own theme signal where
available rather than only the card's `modes: dark`, keeping the old keys working. *Verify:* theme
switch test in the dev harness; `styles:` unit test.
**9.3 Presets:** `look: lean` ships a calm palette; optional `palette: default | mono | high-contrast`.

### Phase 10 — Tests and quality (continuous, but with concrete steps)

**10.1 Convert the Playwright `.mjs` scripts to one runner** (shared server, shared fixtures, one
report) — `@playwright/test` if desired; keep scripts' assertions. **10.2 Visual regression:**
screenshot baselines for classic and lean × light/dark × 24/48/240 h, stored in-repo, updated
deliberately. **10.3 Coverage** for pure modules (target ≥ 90 % for `precip`, `readout`,
`pressureRuns`, `normaliseConfig`, `layout`). **10.4 Real-browser met.no check** (manual, documented
procedure) to be run before any release touching transport, per `AGENTS.md` "CORS wall".
**10.5 Contract test** for entity forecasts (HA's `weather/subscribe_forecast` message shape) with a
recorded message.

### Phase 11 — Deferred / later

Current-conditions header and imagery (`ROADMAP.md` phases 2/3, rewrite not port, needs a layout
band); cloud-band review once the header exists; SVG hand-over between replacement elements
(`ANIMATION.md`, cosmetic); multi-entity comparison; configurable frost zone.

---

## 5. Suggested release order

| Release | Contents |
|---|---|
| 2026.12.x | 0.1–0.5 (CI, housekeeping, docs) |
| 2026.12.y / 2027.1.x | **Phase 1 (rain range)** — a first visible win |
| 2027.1.x–2027.2.x | **Phase 2 (tooltip)** — in parallel with Phase 3.1 if two people/agents are working |
| 2027.2.x | Phase 3 (foundations), Phase 8.1–8.2 (smaller bundle) |
| 2027.3.x | Phase 4 (resolution) then Phase 5.1–5.5 (lean, opt-in), Phase 6, Phase 7 |
| 2027.4.x+ | 5.7 default flip, Phase 9, 10, then Phase 11 as wanted |

Phases 1 and 2 do not depend on anything else and can go first; 5 depends on 3.1 and 4.

## 6. How the roadmap's open questions are now treated

| Roadmap question | Treatment here |
|---|---|
| 1 Icons: band or on-curve | Proposed: fixed band (5.3). **Q1.** |
| 2 Temperature labels | Current + daily high/low (5.2). |
| 3 Tint as coarse scale | Try as an optional token, easy to reject (5.2). **Q2.** |
| 4 Pressure | Trend strip, curve kept behind `show_pressure` (5.4). |
| 5 Gusts | Decide by mock-up in 5.5 (second number vs range). **Q3.** |
| 6 Hour axis | Kept; only value axes go (5.2). |
| 7 Clean look ships with multi-res | Yes — Phase 4 before 5.2 at long spans; lean falls back to classic grid until then. |

## 7. Risks

| Risk | Mitigation |
|---|---|
| **Breaking met.no compliance** → ban for every user | No fetch-path edits (§3); parse-only changes in 4.1 guarded by `fetch-guards.mjs`; real-browser check (10.4). |
| Refactor regressions in a 5k-line class | Snapshot byte-compare per step; split chart first; 3.2 optional. |
| Lean look hides information users read | Opt-in `look`, tooltip lands *before* it, classic stays available. |
| Rain range is absent for most users, so the headline feature looks unchanged | The fallback bar is redesigned too (rounded, same palette); Q4 (probability band) could widen coverage. |
| Hover tooltips useless on tablets | Tap-first design, keyboard support, tested with touch emulation. |
| Index-based x scale breaks readout at 6 h slots | Slot-span aware lookup (2.1) now; time-based scale in 4.3. |
| Wind arrow direction convention differs from barbs | Opt-in, compass letter, tooltip states it, default unchanged. |
| Snapshot tests churn on legitimate visual change | Re-capture deliberately per PR; `geometry` stays the invariant. |
| Cache format change (4.1) breaks stale caches | Versioned cache with migration; existing validation clears corrupt entries. |
| HA/WebKit custom-element-in-SVG pitfall | Keep plain markup/SVG only (`ANIMATION.md` warning); no `ha-*` inside the SVG. |
| Tests could not be run while writing this plan | First action of Phase 0: run `npm ci && npm test && npm run build && npm run test:browser` and record the baseline. |

## 8. Open questions for the owner

1. **Icons:** fixed band away from the curve, or stay on the curve with labels inside the turns?
2. **Background temperature tint** as a coarse scale in the lean look — try it, or skip?
3. **Gusts** in the lean wind band: second number, a range (`9–14`), or a lighter chevron?
4. **Rain range outside the Nordic area:** should the card derive a *probability band* from met.no's
   `precipitation_probability` (parse-only), or show a plain rounded bar there and leave the range for
   Nordic users and entities that supply min/max?
5. **Tooltip default:** on by default from the first release, or opt-in for one release?
6. **Lean look default:** opt-in `look: lean` first and flip later (proposed), or ship lean as the new
   default straight away with `look: classic` as the escape hatch?
7. **Wind default:** keep barbs (knots, for the glider-pilot user) as default, or move to arrows? The
   plan keeps barbs.
8. **Splitting the card class (3.2)** is the riskiest item and not needed for the goals — do it, or
   stop after splitting the chart?
9. **Where plans live:** this file is in `docs/` as asked, but the repo already has `doc/` with
   `ROADMAP.md`, `STYLES.md`, `DEV.md`. Merge into `doc/`, or move everything to `docs/`?
10. **Browser/HA baseline:** is raising the minimum (e.g. HA 2024.x, evergreen browsers; dropping
    Safari 14) acceptable? It would allow `es2020+`, CSS `:has()`, and simplify the bundle.
11. **Build tool:** stay on Rollup, or move to Vite/esbuild? Not proposed unless wanted.
12. **Versioning:** keep calendar versions, with betas via tag suffix as now?
13. **Does the owner want the header/imagery work (Phases 2/3 of the roadmap) at all,** or should it
    be dropped from the roadmap?
