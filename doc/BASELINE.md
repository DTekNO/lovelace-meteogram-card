# Baseline numbers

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
