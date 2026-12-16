# Baseline (Phase 0.2)

Recorded 2026-12-16 on version 2026.11.2 (Node 26, Playwright 1.65.2, Chromium headless shell 1255).

| Measure | Value | How |
|---|---|---|
| Bundle, raw | 780 787 B | `npm run build`, `node tools/size-check.mjs` |
| Bundle, gzip -9 | 159 151 B | same |
| Snapshot (SVG of the fixture) sha256 | `fbba31ba59b63c632b732e9580c0a317bfee1f0538710abdfb8c694ce5aac111` | `node test/snapshot.mjs 2>/dev/null \| sed -E 's/temp-gradient-[a-z0-9]+/temp-gradient-ID/g' \| sha256sum` — the random gradient id must be normalised or the hash changes every run |
| Unit tests | 90 passed (4 files) | `npm test` |
| Browser tests | 20 scripts, all pass | `npm run test:browser` |
| Lint | 29 errors, 34 warnings (`eslint src`) — **not gated in CI yet** | `npm run lint` |
| Draw time 48 h / 240 h | **not recorded** — deferred; needs a timing script | — |

`tools/size-check.mjs` fails when raw or gzip size grows more than 10 % over `docs/BASELINE.json`
(`node tools/size-check.mjs --update` rewrites it after an accepted change). CI runs it.
