# Baseline

Recorded 2026-12-16 on version 2026.11.2 (Node 26, Playwright 1.65.2, headless Chromium).

| Measure | Value | How |
|---|---|---|
| Bundle, raw | 780 787 B | `npm run build`, `node tools/size-check.mjs` |
| Bundle, gzip -9 | 159 151 B | same |
| Snapshot (SVG of the fixture) sha256 | `fbba31ba59b63c632b732e9580c0a317bfee1f0538710abdfb8c694ce5aac111` | `node test/snapshot.mjs 2>/dev/null \| sed -E 's/temp-gradient-[a-z0-9]+/temp-gradient-ID/g' \| sha256sum` — the random gradient id must be normalised or the hash changes every run |
| Unit tests | 90 passed (4 files) | `npm test` |
| Browser tests | 20 scripts, all pass | `npm run test:browser` |
| Lint | was 29 errors, 34 warnings; now 0 errors and gated in CI | `npm run lint` |

`tools/size-check.mjs` fails when raw or gzip size grows more than 10 % over `doc/BASELINE.json`
(`node tools/size-check.mjs --update` rewrites it after an accepted change). CI runs it.

## Draw time

`npm run build && npm run timing` redraws the card from the met.no fixture (clock frozen,
900×700 viewport, 15 draws after 2 warm-up draws) and prints median/min/max in ms. It
asserts nothing: compare only numbers from the same machine. If Playwright's browser is
installed elsewhere, set `CHROMIUM_PATH` to the executable.

Recorded 2026-12-16, headless Chromium 159, shared CI-style container (version 2026.11.2):

| Span | Median | Min | Max | SVG nodes |
|------|-------:|----:|----:|----------:|
| 48 h | 9.2 ms | 7.7 | 11.7 | 1494 |
| 240 h | 15.4 ms | 13.7 | 23.8 | 2586 |

Plan item 8.x budget: < 30 ms per redraw at 240 h.
