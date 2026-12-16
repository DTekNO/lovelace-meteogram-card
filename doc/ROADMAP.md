# Meteogram Card Roadmap

Originally written 2025-10-02 on the `next-gen` branch, brought onto `main` and
reassessed 2026-08-21, then expanded with the clean-look direction. The original text is in this file's history; what follows keeps
the same six phases and says where each one actually stands, because 124 commits have
landed since it was written and they did not leave every phase where it was.

**Status: for review.** The clean-look section below is a description to react to, not a
decision. It lists seven open questions at the end; those want answering before any of it
is built.

## Where next-gen got to

`next-gen` branched at `ded2d1e`, was last touched 2025-11-24, and is now 124 commits
behind. It predates the animation work, the editor rewrite, the layout rework, the panel
sizing fix and the diagnostics panel, so it cannot be merged — anything wanted from it
has to be rewritten against the current chart.

About 800 lines were written there, all of it Phase 2–3:

| file | lines |
|---|---|
| `src/meteogram-weather-header.ts` | 217 |
| `src/meteogram-header-integration.ts` | 250 |
| `src/weather-header-images.ts` | 113 |
| `src/cartoon-weather-svgs.ts` | 214 |

It is all to be discarded — any implementation starts clean.

**None of it is wired in.** `meteogram-card-class.ts` on that branch never imports any of
it, so it has never run as part of the card. Treat it as a sketch of an approach, not as
working code.

The only chart change on the branch is unrelated to any phase: weather icons shrunk from
40px to 30px, temperature labels added beneath them, and a `console.log('Icon spacing
debug:', …)` left behind.

---

## The clean look — what it means and what it costs

The direction is subtractive: **take the frame away and let the data carry itself.** Grid
lines, the temperature and pressure axes, and the axis labels all go, or become invisible
until wanted. Nothing about the underlying chart is wrong; it is scaffolding-heavy, and
the scaffolding is most of what the eye lands on first.

Any implementation starts clean. Nothing on `next-gen` is worth carrying over.

### The problem the subtraction creates

An axis is a *shared* reference: one column of numbers serves every point on the curve.
Take it away and every value that mattered has to be readable **in place**, which means
ink at the point rather than ink at the edge.

That trade only works when there are few points on screen. At the 48-hour span there are
about 48 slots; at 240 hours there are 240 and a bar is a pixel wide. You cannot label
anything at that density, so a decluttered chart at 240 hours would be *less* readable
than the current one, not more — it would be an unlabelled squiggle.

**So decluttering and multi-resolution are one project, not two.** Phase 5's 6-hourly and
12-hourly series are what make in-place labelling possible on the long spans. Doing the
clean look without it produces something that only works at 48 hours.

That is the single biggest thing this reassessment changes about the plan.

### Temperature — the reading problem, stated concretely

Today, reading the current temperature or a day's maximum means finding the curve,
tracking left to the axis, and interpolating between gridlines. Worse, the weather icons
are positioned at `yTemp(temp) - 40` — they **follow the curve**, sitting 40px above it —
so at exactly the peaks a maximum is read from, an icon is in the way.

Candidate: write the values on the curve and drop the axis.

- **What to label.** Not every point — that is noise. The values actually read are the
  current temperature and each day's maximum and minimum. Over five days that is about
  eleven labels, which is sparse enough to be legible.
- **Where.** Maxima want their label above the curve and minima below, which is where the
  icons currently are. **The icon placement has to be resolved first** — either icons move
  to a fixed band away from the curve, or labels flip to the inside of each turn. This is
  the first real design decision and everything else in the temperature work waits on it.
- **Open question:** with no axis at all, is a coarse sense of "how warm" lost? A faint
  warm-to-cool background tint behind the plot would restore it without lines or numbers.
  Worth trying, easy to reject.
- **Open question:** does the curve still need a *scale*, or only values? If two days have
  very different ranges the curve shape is misleading without one — a flat-looking day
  might span ten degrees.

### Pressure — a trend strip, not a curve

Measured against the recorded forecast, which settles why the curve reads as noise:

- It spans **21.1 hPa** (998.3 to 1019.4) across the file. An hour's change is typically
  0.3 hPa — about 1.4% of the plot height. Invisible by construction.
- The absolute value is not information a household reader can use. 1008 against 1009
  means nothing without a barometer's worth of context.
- Only **21 of 85** hours reach the conventional 1.6 hPa/3h threshold for a
  "rising/falling" call. Three quarters of the time the honest answer is *steady*, which
  a curve cannot say and a label can.

**The proposal: a thin trend strip, in the same vocabulary as the sun strip.** Spans of
rising / steady / falling rather than a line, so it answers "is it coming or going" and
does not pretend to be readable to a value. Everything already exists to draw it — the
sun strip is the same shape of thing, and `layout.ts` already knows how to reserve a band.

**One thing that has to be right, and was not obvious.** The window used to compute the
trend must scale with the forecast's own resolution. met.no is hourly for the first days
and 6-hourly after; a fixed 6-hour window spans several samples early and exactly one
sample late, so late in the forecast it flips between just-over and just-under the
threshold on every step. Measured: a fixed window gives **31 runs** and looks like
confetti, of which most of the tail is an artefact of sampling rather than weather.

Scaling the window to at least four samples and at least six hours gives **14 runs**,
dominated by long spans — 23h falling, 15h falling, 24h rising, 54h rising, 42h steady.
That reads.

This is the third place the resolution change has driven a design decision, after the
in-place labelling and the wind band. It is not a detail of Phase 5; it is a property of
the data that everything else has to accommodate.

Worth keeping `show_pressure` so the curve remains available for anyone who wants it,
on the same reasoning as the wind barbs.

#### The standard vocabulary — and why it cannot be used as written

There *is* a defined scale, confirmed against the Met Office's own tables. It belongs to
the synoptic station report, so it is a trailing three-hour measure of an observed
barometer:

| Term | Change in the preceding three hours |
|---|---|
| rising / falling **slowly** | 0.1 – 1.5 hPa |
| rising / falling | 1.6 – 3.5 hPa |
| rising / falling **quickly** | 3.6 – 6.0 hPa |
| rising / falling **very rapidly** | more than 6.0 hPa |
| rising / falling **more slowly** | still moving the same way, at a progressively slower rate |
| **now** rising / falling | was falling (rising) or steady, but at observation time definitely turned |

The published table is worth reading carefully: its *very rapidly* row carries the
description of the **reversal** case, not a magnitude, so the two bottom rows appear to
have merged somewhere in reproduction. Either reading rules the term out for us — see the
decision below.

The Shipping Forecast does not use this. Its synopsis describes a *system* — position,
central pressure, and movement in knots (*slowly* under 15, *steadily* 15–25, *rather
quickly* 25–35, *rapidly* 35–45, *very rapidly* over 45) — plus **deepening** and
**filling** for the low itself. None of it transfers to pressure at one point.

**Applied to the recorded forecast the station scale collapses.** The largest three-hour
change anywhere in the hourly region is **1.4 hPa**, so every hour lands in the lowest
band: 48 h *falling slowly*, 6 h *rising slowly*, 1 h *steady*. The thresholds are
calibrated for a barometer reading, where 0.1 hPa is real; a forecast is smoothed, so its
three-hour deltas are systematically smaller and the scale never leaves its floor.

Nor can *rapidly* ever fire on a two-day view: the steepest sustained rate in the whole
ten-day file is **5.4 hPa/day**, against a WMO "rapidly" of 16 hPa/day.

**Conclusion — borrow the words, recalibrate the numbers.** *Falling slowly* is what a
reader recognises, but 0.1 hPa is not the threshold that makes it true of a forecast.
And the two useful terms here are the ones that are not numeric: *more slowly* and *now
rising* describe the turn, which is the thing a household reader actually wants.

#### Two measures, two jobs

They should not compete for the same slot:

- **A three-hour tendency, standard scale, as a *now* reading** — one glyph plus a word,
  in the header or the tooltip. This is where the official vocabulary is honest, because
  it is being used for what it was defined for.
- **A long centred window for the strip.** The barometer analogy holds: what matters is
  which side of the needle you are on, and with forecast data ahead of us the strip can
  commit to a direction until it actually changes, rather than re-deciding hourly.

The graded-depth treatment (colour depth tracking rate, rather than named bands) came out
of this: it shows *more slowly* as a fade without needing a threshold to cross.

#### Decided: three bands, a steady, and a taper

- **Three magnitude bands plus steady**, in the standard's own words — *steady*, *rising /
  falling slowly*, *rising / falling*, *rising / falling quickly*.
- **Thresholds recalibrated to 0.8 / 2.5 / 4.0 hPa per day** over the centred two-day
  window. On the recorded forecast that gives 28 hours steady, then 63, 101 and 45 — all
  four populated, where the published thresholds put 100% of it in one band.
- **`very rapidly` is dropped.** As a magnitude it is 6 hPa/3h — 48 per day, against a
  forecast maximum of 5.4, so it could never fire. As the table's own description has it,
  it is a reversal rather than a rate and belongs with *now rising*, not on an intensity
  ladder. Either way it earns no colour.
- **The published bands stay unaltered for the header's *now* reading.** Only the strip's
  thresholds move. A three-hour tendency at one moment is exactly what the scale was
  defined to measure, so it should say *falling slowly* when a barometer would.
- **`more slowly` is a modifier, not a band.** It applies on top of the other three — you
  can be falling quickly more slowly — so giving it a colour would steal hours from the
  bands and the strip would stop meaning intensity. It is drawn as a lightening of
  whichever band is already there.
- **Drawing rules, both learned the hard way.** Draw each band run as one solid rect, not
  as translucent hour-cells over a base — an overlay leaks the base through every
  antialiased seam and the strip comes out looking hatched. And enforce a **four-hour
  minimum run**: a band that holds for a single hour is a rounding artefact, and at strip
  width it draws as a sliver that reads as a rendering fault.
- **The ramp inverts between themes.** On light, deeper colour is the stronger band; on
  dark, deeper disappears into the ground, so stronger has to mean brighter.
- **The taper must be measured against the run, not the previous hour.** Comparing
  neighbours makes it flicker on and off hour by hour, which is the same confetti the long
  window was chosen to avoid. Taken as a fade from each run's peak toward its end it is
  monotone: the deep fall through d1 pales as it bottoms out, the long climb fades from d6.

### Pressure — the original note

The pressure trace goes. It is a second y axis, a second curve, and a second legend for
something most users do not read, and it is a large share of the clutter for a small
share of the value.

What is worth keeping is not the value but the **change** — falling pressure is the part
that means something. Candidates, none costing chart space:

- A trend glyph with the three-hour delta, in the header or beside the attribution.
- A tint or marker on the plot only when the fall is steep enough to matter, so it is
  silent on ordinary days.
- Nothing at all unless switched on, with `show_pressure` kept for those who want it.

**Open question:** is this a header element, an in-plot annotation, or a conditional
warning? They imply quite different work.

### Wind — a public-facing option, not a replacement

**Both notations ship. Whatever is done here is configurable.**

The reason to move away from barbs was never that they are bad — they are a professional
station-model notation, they encode speed to five knots in the space of a glyph, and they
are the most compact thing available. The reason is that they are aimed at meteorologists
and this card is aimed at a household.

But at least one user flies gliders and plans trips with them, and that is not an edge
case to be designed away. Barbs read in **knots**, which is why: `meteogram-chart.ts`
converts to knots and draws pennants at 50, feathers at 10 and half-feathers at 5. That is
aviation and marine units, deliberately. Nothing about the barb rendering should be
"improved" — it is correct as it stands and its correctness is the point.

So the wind band gets a style setting rather than a rewrite. `show_wind` stays as the
on/off; a new key selects the notation.

**The hazard, and it is a real one.** The two conventions point in opposite directions:

| notation | the glyph points |
|---|---|
| barbs (today) | towards where the wind comes **from** |
| Met Office arrows | towards where the wind is **going** |

Verified against the Met Office's own guide: *"The arrow shows the direction that the wind
is blowing. The letter shows the direction the wind is blowing from."* The card currently
does `rotate(dir)` straight from met.no's `wind_from_direction`, which is the barb
convention.

Two modes in one card, drawing the same wind 180° apart, with nothing on screen to say
which is which. Mitigations worth taking together rather than choosing between:

- Carry the compass letter beside the arrow, as the Met Office does. It is almost
  certainly why they do it.
- Say so in the tooltip.
- Be loud about it in the release note, and louder if the default changes.

**Open — what the default should be.** Arrows serve the larger audience, but changing the
default silently rotates every existing card's wind glyphs by half a turn. Leaving barbs
as the default means most users never see the friendlier option. This wants deciding
deliberately, not inheriting.

**Also open — how far the "technical offering" goes.** If barbs are staying for people
doing real planning with them, the question is whether that is all they get, or whether
the technical mode should also carry what such a user actually needs: gust explicitly
labelled, units in knots, and the numbers rather than the glyph. Worth asking the pilot.

A forecast card is not a flight-planning instrument, and the documentation should not
imply otherwise however it is being used.

### Wind — chevrons and numbers, in the UK Met Office style

Replace the meteorological barbs with a row of direction chevrons above a numeric speed,
on its own band. Barbs are precise and compact but need training to read; a chevron and a
number are instantly legible.

- **Gusts must show too. Decided (owner): a second, lighter number**, as on the Met Office web interface. The other options considered were: a second, lighter number; a range (`9–14`); or a
  lighter chevron behind the main one. A range reads well and takes the least room, but
  hides which is which — worth mocking up all three.
- **Width is the constraint, and it points back at resolution.** A legible speed label
  needs roughly 40px. At 48 hours that fits; at 240 it does not, by a factor of five. So
  the wind band is either resolution-dependent (numbers when coarse, something denser when
  fine) or it drives the decision to show fewer points. Another place the clean look and
  Phase 5 turn out to be the same job.
- The band is already declared to `layout.ts` as `windBand`; changing its contents is
  safe, changing its height means updating the layout model.

### What replaces the grid as a time reference

Grid lines currently do double duty: value reference *and* "where does tomorrow start".
Removing them takes both. The second job still has to be done — candidates are alternating
day background bands at very low contrast, or day labels alone with no rule beneath them.

**Open question:** is the hour axis going too, or only the temperature and pressure ones?
Time is the one axis where a shared reference is hard to replace, because every point
needs it and no point can carry it.

### For review

1. Icons: move to a fixed band, or keep them on the curve and place labels inside the
   turns?
2. Temperature: label current plus daily max/min, or something else?
3. Is a background tint wanted as a coarse scale, or is that clutter by another name?
4. Pressure: header glyph, conditional annotation, or gone entirely?
5. Gusts: **decided — second number** (Met Office style).
6. Does the hour axis survive?
7. Confirm that the clean look ships *with* multi-resolution rather than before it.

## Phase 4 — Precipitation as a range · **do this first**

Draw one bar per hour spanning **rainMin to rainMax**, with the expected amount marked
inside it, the way weather cards show a temperature range. Rounded ends.

This is first because most of it is already in place and unused:

- `rainMin` is fetched from met.no's `precipitation_amount_min`, validated, unit
  converted, sliced to the span, and handed to the chart — **and never drawn**. It is
  dead data all the way to the renderer.
- `rainMax` *is* drawn, but as a separate lighter bar behind the main one, both growing
  from zero. So the card already shows a maximum; what it does not show is the range.

Work:

1. Replace the two zero-anchored bars with a single rect per hour: `y` from `rainMax`,
   height down to `rainMin`, `rx` for the rounded ends.
2. Mark the expected `rain` inside the range — a darker inset segment or a rule across
   the bar. Decide by eye against a wet forecast; the range is often narrow and the mark
   must not vanish.
3. Where `rainMin` and `rainMax` are absent — met.no publishes them only inside the
   Nordic area, and most weather entities never supply them — fall back to today's
   zero-anchored bar. This is the common case, not an edge case.
4. Keep the join keyed on `d.t` and the enter/update/exit split intact, or animation
   breaks. See `ANIMATION.md`.

Watch out for: the y scale is currently anchored at zero for rain, and a min-anchored
bar changes what "height" means in the exit transition — the animated exit drops bars to
`baseline` with `height 0`, which is still right, but check it against a shrinking range
rather than assuming.

**Note:** no prototype of this exists. Nothing on any branch draws a min-anchored or
rounded rain bar; the closest is the max-behind-rain pair on `main`, which predates
`next-gen`.

## Phase 5 — Multi-resolution zoom · **aged best**

met.no's `locationforecast` payload carries `next_6_hours` and `next_12_hours` beside
`next_1_hours`, and the parser already reads `next_6_hours` as a fallback when the hourly
block is missing (`weather-api.ts:448`). What it does not do is offer them as a
*resolution*.

This matters more than it did in October, because the card now routinely runs a 240-hour
span where hourly resolution is meaningless past day three and the bars are a pixel wide.

Work: parse all three intervals into separate series, pick one from the configured span
(or let the user tap to change), and rescale. The chart already redraws cleanly on a
config change, so the plumbing is the work rather than the rendering.

## Phases 2 & 3 — Current-conditions header and header imagery · **dropped**

Dropped by the owner (December 2026): it was an early experiment they no longer want.
The unmerged `next-gen` branch that held the sketch can be discarded. Nothing in the
card depends on it.

## Phase 1 — Remove the grid and axes · **superseded**

Described in "The clean look" above, which replaces this phase. Kept as a heading only
so the original numbering still resolves.

The warning that came out of the reassessment stands: the axis bands (`legendBand`,
`dateBand`, `windBand`, `hourLabelBand`) are inputs to `layout.ts`, which computes the
plot rectangle from them, and both #24 and #46 were sizing bugs in that code. Removing
axes is a change to the geometry model, not a rendering change. `test/layout.test.ts` and
`test/geometry.mjs` are the safety net; the byte-level snapshot will legitimately change.

## Phase 6 — Cloud cover · **moot**

This waited on the header (Phases 2/3), which is dropped. The cloud band stays as it is.

## Phase 7 — A readout at a point · [#31](https://github.com/DTekNO/lovelace-meteogram-card/issues/31)

Requested: click or hover a position and see the forecast for that hour, the way
ApexCharts and the HA history card do. The reporter's own case is the strongest one —
they were reading the wind and realised the barbs have to be decoded, with no way to ask
the card what it actually meant.

**This is not a side feature. It is the missing half of the clean look.** Everything above
proposes removing value references: the grid goes, the temperature axis goes, the pressure
axis goes, and in-place labels carry what is left. That trades a reference anyone can read
at any point for a few labelled points — which is the right trade for glanceability, and
leaves "what exactly is it at 3pm tomorrow" unanswerable. A readout answers it on demand
without putting anything back on the chart. The two features argue for each other:
subtraction is easier to justify when the detail is a tap away, and the readout is worth
more once the axes are gone.

So it should not wait for the clean look. Built first, it de-risks it.

### What already exists

More than it appears. The sun strip is a worked example of this exact interaction: a
tap target per segment, a panel that positions itself, dismissal on a tap anywhere else,
namespaced so it cannot clobber another handler, and `test/sun-tap.mjs` driving it in a
real browser. A forecast readout is the same shape of thing over the whole plot rather
than one band, and it should reuse that machinery rather than grow a second copy.

### What has to be decided

- **Hover and tap are not the same feature.** This card usually lives on a wall tablet,
  where hover does not exist — the sun strip's times were `<title>` only and were
  therefore unreachable on the device the card most often runs on. Whatever is built has
  to work by tap, with hover as the desktop convenience. It cannot be a `<title>`.
- **One panel or one per series.** The request offers both readings: every attribute at
  that time, or a single box showing all of them. A single box is likely right — it is
  one hit target rather than six overlapping ones, and it answers "what is this hour
  like" rather than "what is this pixel".
- **What the panel says when a field is missing.** Most entities publish neither
  pressure nor a precipitation range, and met.no publishes the range only inside the
  Nordic area. A readout makes absence visible in a way the chart never did — a chart
  simply omits a curve, but a labelled panel with a blank row is conspicuous.
- **Whether the panel survives a redraw.** The chart animates hourly and the forecast
  advances underneath it. A panel pinned to an hour must either travel with that hour —
  it is keyed on `d.t` like everything else — or dismiss itself. Silently retargeting to
  whatever now occupies that x position would be the worst of the three.

### The resolution problem, for the fourth time

met.no is hourly for the first days and six-hourly after, and the x scale is by index. A
tap two-thirds of the way along the plot does not land on an hour; it lands in a
six-hour interval, and the honest answer there is a range or a coarser label, not a
confident single hour. Nearest-point snapping would return an exact-looking time that is
up to three hours out.

This is the fourth design decision the resolution change has driven, after in-place
labelling, the wind band and the pressure window. It is now a property of the data that
every feature has to accommodate, and it is the first thing to check in any new one.

---

---

## Order

1. **Phase 4 — precipitation range.** Small, self-contained, independent of the clean
   look, and it uses data already being fetched and discarded. Good first move whatever
   is decided about the rest.
2. **Phase 5 — multi-resolution.** Promoted: it is a prerequisite for the clean look, not
   a parallel feature. In-place labels need few points.
3. **The clean look** — icons and temperature labels, then pressure, then wind. Sequenced
   internally by the icon decision, which blocks the temperature work.
4. ~~Phases 2/3 — header~~ and ~~Phase 6 — cloud cover~~: dropped (see above). The
   pressure trend therefore needs a home other than a header.

**Phase 7 — the readout** sits outside that sequence and could come first. It is
independent of everything above, it is the one item requested by a user rather than
chosen from inside, and it strengthens the argument for the clean look rather than
depending on it. The sun strip already carries most of the machinery.

## Constraints that apply to all of it

- Keyed joins on `d.t`, never the array index; enter/update/exit preserved. `ANIMATION.md`
  lists the traps, and every one of them was hit at least once.
- Any new band is declared to `layout.ts`. Nothing computes its own geometry.
- The byte-level snapshot compare (`test/snapshot.mjs` + `compare.mjs`) is the proof a
  refactor changed nothing; `test/geometry.mjs` is what still means something when the
  markup legitimately changes.
- Optional forecast fields are usually absent. met.no publishes the precipitation range
  only inside the Nordic area, and most weather entities supply neither it nor pressure.
  Every feature built on an optional field needs its missing case designed, not bolted on.
- Backward compatibility with existing YAML, and all three display modes kept working.

---

# Modernisation plan (2026-12)

Everything above is the older roadmap, kept for its reasoning. This section is the
current, phased plan; where the two disagree, this section wins (it carries the owner
decisions of 2026-12-16). The phase list is unchanged from the plan as written:
Phase 0 safety net, 1 rain range bars, 2 tooltips, 3 foundations, 4 multi-resolution
series, 5 the leaner look (incl. wind pointers), 6 config and editor, 7 accessibility,
8 performance and build, 9 theming, 10 tests, 11 deferred.

**Standing rule for every phase: the direct met.no calls (`src/weather-api.ts`,
`src/api-status.ts`, the timers) are not changed, and the HTTP header time limits
(`Expires`, `Last-Modified`, caching) are kept or made stricter.** See
*Rules for talking to met.no* in `AGENTS.md`.

## Modernisation plan — Meteogram Card

Written 2026-12-16 against `main` at `30ebbcf` (package version 2026.11.2). Status: **proposal for
review**. No card code was changed in producing it. It was written from reading `src/`, `test/`,
`README.md`, `AGENTS.md`, `ANIMATION.md`, `doc/ROADMAP.md`, `doc/DEV.md`, the changelogs and the
CI workflows. `npm install` was not run, so the unit and browser tests were read, not executed;
every "how to verify" below assumes a normal dev machine.

Wanted by the owner: a **leaner look**; **tooltips with weather details**; **rain bars with rounded
ends showing maximum and minimum precipitation** where the data has it — plus whatever else makes
sense (config/editor, accessibility, performance, theming, tests, build).

---

### 1. Review findings

#### 1.1 What the card is

A Lit web component (`custom:meteogram-card`) drawing one SVG chart with D3: temperature curve with
gradient, rain/snow bars, cloud band, pressure curve, wind barbs, weather icons, a day/night strip
and date/hour labels. Data comes from a Home Assistant `weather` entity (subscription, HA 2023.9+)
or directly from met.no (browser `fetch`, `localStorage` cache). ~7.8k lines of TypeScript, 13
translation files, a HACS-distributed single `dist/meteogram-card.js`.

#### 1.2 Architecture

| Area | State | Note |
|---|---|---|
| `src/meteogram-card-class.ts` | **5052 lines, ~80 methods** | Lifecycle, two data sources, both timers, visibility handling, sizing, diagnostics, info panel, render. The "god class" the ESLint config itself mentions. |
| `src/meteogram-chart.ts` | 74 lines | Thin orchestrator: `MeteogramChart` forwards each `draw*` call to a band module in `src/bands/` (`temperature`, `rain`, `wind`, `cloud`, `pressure`, `sun-strip`, `axes`, `icons`; `shared.ts` holds the context type, `ANIMATION_MS` and `persistentPath`). Each drawer owns a `<g>` layer; most are keyed d3 joins (animation work, `ANIMATION.md`). Axes/grid/labels/legends are **not** yet joins. |
| `src/layout.ts` | 154 lines, unit tested | Good: one pure function decides every band position. Still carries "legacy" constants whose own comments say they are wrong (dead space in core/focussed modes). |
| `src/weather-api.ts` (935), `weather-entity.ts` (873) | OK, heavily guarded | The met.no rules in `AGENTS.md` are load-bearing and well tested (`test/fetch-guards.mjs`, `error-report.test.ts`, `api-status.test.ts`). **Not to be touched by this plan.** |
| `src/config-form.ts` + `meteogram-card-editor.ts` | Modern: HA schema form | Rewritten recently; labels/helpers translated; no cross-field help, no preview. |
| `src/solar.ts`, `conversions.ts`, `translations.ts`, `api-status.ts` | Small, pure, tested | Good model for how new logic should be written. |
| Styles | Lit `css` + `styles:` config → CSS custom properties on host | Dark-mode override via `modes: dark`. Two config formats (old one rejected). Some colours are still chosen in JS. |

#### 1.3 Rendering approach

* D3 drawing into a persistent SVG, one layer per band; keyed joins on forecast **timestamp** (the
  traps are documented and were each hit once).
* Geometry from `chartLayout()`; bands declared to it.
* Byte-level snapshot compare (`test/snapshot.mjs`, `compare.mjs`) plus `geometry.mjs` guard
  refactors. A remarkable amount of regression infrastructure for a small card — keep it.
* The x scale is **by index**, while met.no is hourly then 6-hourly. Every feature that needs "which
  time is this x" has to work around that (wind barbs, pressure window, tap → hour). Recurring
  theme in `ROADMAP.md`.

#### 1.4 Precipitation — the state of the user's #1 item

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

#### 1.5 Interaction / tooltips

* The only interactive element is the sun strip: native `<title>` for hover **plus** a custom tap
  panel (positioning, dismissal, namespaced handler, `test/sun-tap.mjs`). It is a good prototype of
  the machinery a readout needs and should be **generalised, not duplicated**.
* No readout for any other series (issue #31). Wind barbs have to be decoded by eye.
* The info icon has `tabindex`, `aria-label`, `aria-expanded`; the chart does not.

#### 1.6 Weaknesses and drift

1. **God class** — `meteogram-card-class.ts`; any change risks the fetch/timer paths.
2. **Documentation drift.** `AGENTS.md` says D3 is "loaded globally (`window.d3`)"; the code imports
   and bundles it and `ensureD3Loaded()` is an empty stub. `types.ts` still has `show_rain`,
   `focussed`, and a `display_mode` union that omits `minimal` (docs mention it). Release notes exist
   in `RELEASE_NOTES.md` **and** `doc/RELEASE_NOTES.md`. `doc/DEV.md` documents a cache key that no
   longer matches `AGENTS.md`. Plans now live in `doc/` (this file).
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

### 2. Existing plans and their status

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

### 3. Goals and non-goals

**Goals**

1. A leaner, calmer chart that **replaces** the current look outright (owner decision 2026-12-16: no opt-in period, no `look: classic`).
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
* No breaking YAML: existing config keeps loading. The lean look replaces the old one outright (owner decision); keys that only tuned the old look are ignored with a console notice. Wind barbs are replaced outright by triangular pointers (owner decision), announced in release notes.
* Keyed joins on timestamp, bands declared to `layout.ts`, all three display modes kept.
* No new runtime dependencies (remove, if anything).

---

### 4. Phases

Conventions: each step is one PR, ships on its own as a calendar-versioned release (`2026.12.x`,
betas via tag suffix, as the release workflow already allows), and leaves the card working. "Files"
lists what is expected to change; "Verify" is how to prove it. `snapshot` = `node test/snapshot.mjs`
+ `compare.mjs` (byte-exact no-op proof); `geometry` = `test/geometry.mjs`; `unit` = `npm test`;
`browser` = `npm run build && npm run test:browser`.

#### Phase 0 — Safety net and housekeeping (no user-visible change) · **done 2026-12-16** (0.1–0.5; lint is clean and gated in CI; 0.4 drift fixes are in)

**0.1 CI that actually gates.** Add a workflow on `pull_request` and `push`: `npm ci`, `npm run
lint`, `tsc --noEmit`, `npm test`, `npm run build`, then the browser tests (Playwright with
`npx playwright install --with-deps chromium`). Make `test:browser` run *every* `test/*.mjs` that is
meant to run (a small runner script) instead of a hand-maintained list of 8.
*Outcome:* a PR with a broken test cannot merge. *Files:* `.github/workflows/ci.yml`,
`package.json`, `test/run-browser.mjs`. *Verify:* open a PR that deliberately breaks one test; CI
red.

**0.2 Baseline numbers.** Record bundle size (raw/gzip), draw time for the 48 h and 240 h fixtures,
and snapshot hash in `doc/BASELINE.md`; add a size check to CI that fails on +10 %. *Files:*
`doc/BASELINE.md`, `tools/size-check.mjs`. *Verify:* run locally; CI prints the delta.

**0.3 Clean up the repo.** Delete `tmp/new 6.txt`, the `.iml`; move the two `src/*.html` D3
prototypes to `doc/prototypes/` (or delete); collapse the two release-notes files into one;
make `doc/DEV.md` match `AGENTS.md` for cache keys. *Verify:* `npm run build` + `unit` unchanged;
`git grep "new 6"` empty.

**0.4 Fix drift in docs and types.** `AGENTS.md`: D3 is bundled, not global; drop `ensureD3Loaded`;
`types.ts`: remove `show_rain`/stale comments, include `minimal`; fix README claim about
precipitation probability (or implement it — see questions). *Verify:* `tsc --noEmit`, lint, `unit`.

**0.5 Decide where plans live** (`doc/`) and merge this file with `ROADMAP.md` into one
status-tracked roadmap (see open question Q9). *Files:* docs only.

#### Phase 1 — Rain: rounded min/max range bars *(first feature; the roadmap's own "do this first")*

**Status: implemented (1.1–1.5 except docs).** `src/precip.ts` (`precipSlots`, unit-tested), one rounded
rect per slot in `drawRainBars` (range slots min→max class `rain-max-bar`, others zero→expected class
`rain-bar`), expected-amount rule `line.rain-expected`, labels show max at the bar top, tokens
`--meteogram-rain-range-color` (old `-max-bar-color` still honoured) and `--meteogram-rain-bar-radius`
(default 3 px). The `*0.7` height fudge was dropped: bars now use the true scale. Browser test
`test/rain-range.mjs`. Still open: README/STYLES.md token docs (1.5), `rain-max-label` removed.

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

#### Phase 2 — Tooltips / point readout (issue #31)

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

**2.6 Config + docs.** `tooltip: true`, **on by default from the first release (owner decision)**; ships only once 2.3–2.5 are green, editor toggle, README
section including the wind-from convention. *Verify:* editor renders the toggle; YAML without the key
behaves as default.

#### Phase 3 — Foundations for a leaner look (refactors, each snapshot-proven no-ops)

The lean look touches nearly every drawer; doing it inside two 1.8k/5k-line files is the main risk.
Do these first.

**3.1 (done) Split `meteogram-chart.ts` into per-band modules** (`bands/temperature.ts`, `rain.ts`, `wind.ts`,
`cloud.ts`, `pressure.ts`, `sun-strip.ts`, `axes.ts`, `icons.ts`) with a thin orchestrator.
One band per PR. *Verify each:* `snapshot` byte-identical, `geometry`, `unit`, `browser`.
**3.2 (DROPPED by owner: card class stays as is) Extract the data/fetch half of the card class** (`controllers/` — forecast source, timers,
visibility) as Lit reactive controllers *without changing any behaviour or file the met.no rules
name* beyond moving it; `test/fetch-guards.mjs` and `cache-expiry.mjs` must pass untouched. Do this
last in the phase and only if 3.1 went smoothly; it is the riskiest item in the plan and is optional
for the user-facing goals. *Verify:* all fetch tests, `multi-card`, `reconnect`, `handoff`.
**3.3 (done) Finish the keyed joins** for axes, grid, date and hour labels, legends (`ANIMATION.md` stage
3 tail) and make `animate` honour `prefers-reduced-motion`. *Verify:* `snapshot` (or `geometry` where
wrappers are added), `redraw`.
**3.4 (done) Retire the legacy layout constants** (`LEGACY_TOP_RESERVE`) so `slack` is zero in every mode,
behind a snapshot re-capture and `layout.test.ts` updates. *Verify:* `layout.test.ts`,
`panel-ratchet.mjs`, `panel-growth.mjs`, visual check of core/focussed.

#### Phase 4 — Multi-resolution series (prerequisite for in-place labels at long spans)

**4.1 Parse `next_6_hours`/`next_12_hours` fully** into separate series from the *same* response
(entity mode: derive 6/12-hour aggregates from hourly data). Cache format version bump with
migration; required-arrays check updated. *Careful:* parsing only — no fetch change; run fetch
guards. *Files:* `weather-api.ts` (parser only), `weather-entity.ts`, `types.ts`.
**4.2 Choose resolution from the span** (≤72 h hourly, ≤168 h 3-hourly style aggregation, beyond
that 6 h), with `resolution: auto|hourly|6h` config. *Verify:* `unit` on the aggregation (precip
sums, temperature mean/extremes, wind vector mean, symbol = most severe); `geometry` at 240 h.
**4.3 Make x time-based, not index-based**, so slots with different intervals draw correctly and
`slotAtX` (2.1) becomes exact. *Verify:* `snapshot` re-capture, `join.mjs`, readout tests.

#### Phase 5 — The leaner look (replaces the current look; no `look` key)

Decisions follow the brief; the roadmap's open questions are listed in §6. **Owner decision
(2026-12-16): lean is simply the default and replaces all other looks — there is no `look` config key
and no `classic` mode to keep alive.** Consequences: each step changes the one look directly, so each
ships as its own release with a release-note headline; the snapshot tests are re-captured deliberately
per step (no "classic unchanged" comparison); the tooltip (Phase 2) still lands first so nothing the
old axes/legend showed is lost; options that existed only to tune the old look (axis/legend toggles)
are mapped to the lean equivalent or ignored with a one-time console notice, never an error.

**5.1 Frame and grid recede.** Lean: no outer frame, grid reduced to faint day separators, no axis
lines. *Verify:* `geometry`, screenshots light/dark, `compare`/snapshots re-captured for the new look.
**5.2 Axes → in-place values.** Drop the temperature and pressure axes; label the current value and
each day's high/low on the curve (needs 4.x at long spans; before that lean is limited to ≤72 h and
keeps the faint grid beyond it, stated in docs). *Verify:* `unit` for the "which points to
label" function; screenshot at 24/48/120 h.
**5.3 Icons stay on the curve (decided by the owner).** Icons keep riding the temperature curve; no
fixed band. Instead, label placement avoids them: temperature labels (5.2) go inside the curve's turns
(peak labels below/inside a crest, trough labels above), and a pure `placeLabels()` function checks each
label box against icon boxes and nudges or drops the label on collision. The 40 px offset is replaced by
an offset that follows the local slope so icons clear peaks. No `layout.ts` band is added. *Verify:*
`unit` for `placeLabels()` (no overlaps on the recorded fixtures); screenshots at 24/48/120 h.
**5.4 Pressure as a trend strip** using the roadmap's decided bands (0.8/2.5/4.0 hPa/day, 4 h minimum
run, one solid rect per run); `show_pressure` keeps the curve available. Pure `pressureRuns()` with
unit tests against the recorded fixture (28/63/101/45 hours).
**5.5 Wind (owner decision 2026-12-16: no barbs).** Barbs are removed; there is no `wind_style` key. Each wind sample is a small **triangular pointer** (isoceles, tip = direction of travel) over the sustained speed number, with **gusts as a second, lighter number** (Met Office web style). The pointer points where the wind is **going**; the compass letter (the "from" direction) sits beside it and the tooltip states the convention, because this is the 180-degree hazard the roadmap names, and it now applies to every card, not only opt-in ones. Speed number follows the card's speed unit; knots stay available for the glider-pilot user via the unit setting. Optionally the triangle's size or fill steps up with speed (Beaufort-like bands, 3 steps max). Barb drawing code, `README` barb legend and the barb tests are deleted. **No design notes on the triangular pointer were found** in the repo, the earlier task's files or this context's memory (only the Met Office chevron decision); the shape details above are a proposal until the owner supplies the notes. *Verify:* `unit` for the direction convention (met.no `from` degrees to pointer rotation = from+180); screenshots at 24/48/120 h; release note announces that every card's wind glyphs change.
**5.6 Typography and density.** One type scale via tokens, fewer legend entries (the readout names
series), tighter vertical rhythm in `layout.ts`. *Verify:* `layout.test.ts`.
**5.7 Retire the old look's code.** Remove the dead frame/axis/legend drawing and the config keys only it used (kept parsed and ignored for one release, with a console notice), so only one look is maintained.

#### Phase 6 — Config and editor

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

#### Phase 7 — Accessibility

**7.1 SVG semantics:** `role="img"` + `aria-labelledby` pointing at a generated `<title>`/`<desc>`
summary ("Forecast for the next 48 h: high 12 °, low 4 °, rain expected Thursday 14:00–17:00…").
**7.2 Not by colour alone:** rain and temperature differences use position/shape/labels too; check
contrast of every token default in both themes (target 4.5:1 for text, 3:1 for graphics).
**7.3 Reduced motion** (done in 3.3), **focus styles** for the plot and info icon, 44 px minimum hit
targets for the sun strip and tooltip trigger.
**7.4 Automated checks:** axe-core in a Playwright test on the dev harness, in CI.

#### Phase 8 — Performance and build

**8.1 Tree-shake D3:** replace `import * as d3 from 'd3'` with the specific `d3-scale`,
`d3-shape`, `d3-selection`, `d3-transition`, `d3-array`, `d3-time-format` imports. Target: ≥ 40 %
smaller bundle (to be measured against 0.2). *Verify:* `snapshot` no-op, size-check.
**Done (2027.2.x branch):** `src/d3-lite.ts` re-exports only what the card uses from `d3-selection`, `d3-scale`, `d3-shape`, `d3-axis`, `d3-array`, `d3-format`, `d3-ease` and `d3-transition`. Bundle 784 959 B raw / 161 607 B gzip → 561 877 B / 87 086 B (−28 % raw, −46 % gzip); the snapshot differs only in random gradient ids. The raw size is dominated by `lit` and the card's own code, so the 40 % target is met for gzip, not raw.
**8.2 Build modernisation:** align `tsconfig` target and terser `ecma` at `es2022` (done early, with the baseline decision), drop the misleading
comment, add `tsc --noEmit` script, consider Vite/esbuild only if Rollup becomes a burden (not
proposed by default). *Verify:* CI build, load `dist` in dev harness.
**8.3 Runtime work:** debounce `ResizeObserver` redraws to one per frame; skip redraw when the data
hash and size are unchanged (partly present); lazy-draw when off-screen (IntersectionObserver
exists); measure with the 240 h fixture, budget < 30 ms per redraw. *Verify:* a timing assertion in
`redraw.mjs`, numbers in `BASELINE.md`.
**8.4 Dependencies:** keep `lit` and D3 modules current; `npm audit` in CI (informational).

#### Phase 9 — Theming

**9.1 Token inventory:** one documented list (`doc/THEMING.md`) of all `--meteogram-*` variables
with defaults for light/dark and mapping to HA theme variables (`--primary-text-color`,
`--divider-color`, `--secondary-text-color`); remove colours chosen in JS (gradient stops become
tokens: `meteogram-temp-cold/mid/warm`).
**9.2 Follow HA theming properly:** derive the dark-mode switch from HA's own theme signal where
available rather than only the card's `modes: dark`, keeping the old keys working. *Verify:* theme
switch test in the dev harness; `styles:` unit test.
**9.3 Presets:** The lean look's calm palette is the default; optional `palette: default | mono | high-contrast`.

#### Phase 10 — Tests and quality (continuous, but with concrete steps)

**10.1 Convert the Playwright `.mjs` scripts to one runner** (shared server, shared fixtures, one
report) — `@playwright/test` if desired; keep scripts' assertions. **10.2 Visual regression:**
screenshot baselines for the lean look × light/dark × 24/48/240 h, stored in-repo, updated
deliberately. **10.3 Coverage** for pure modules (target ≥ 90 % for `precip`, `readout`,
`pressureRuns`, `normaliseConfig`, `layout`). **10.4 Real-browser met.no check** (manual, documented
procedure) to be run before any release touching transport, per `AGENTS.md` "CORS wall".
**10.5 Contract test** for entity forecasts (HA's `weather/subscribe_forecast` message shape) with a
recorded message.

#### Phase 11 — Deferred / later

SVG hand-over between replacement elements
(`ANIMATION.md`, cosmetic); multi-entity comparison; configurable frost zone.

---

### 5. Suggested release order

| Release | Contents |
|---|---|
| 2026.12.x | 0.1–0.5 (CI, housekeeping, docs) |
| 2026.12.y / 2027.1.x | **Phase 1 (rain range)** — a first visible win |
| 2027.1.x–2027.2.x | **Phase 2 (tooltip)** — in parallel with Phase 3.1 if two people/agents are working |
| 2027.2.x | Phase 3 (foundations), Phase 8.1–8.2 (smaller bundle) |
| 2027.3.x | Phase 4 (resolution) then Phase 5.1–5.5 (lean look, replaces the old one), Phase 6, Phase 7 |
| 2027.4.x+ | 5.6–5.7, Phase 9, 10, then Phase 11 as wanted |

Phases 1 and 2 do not depend on anything else and can go first; 5 depends on 3.1 and 4.

### 6. How the roadmap's open questions are now treated

| Roadmap question | Treatment here |
|---|---|
| 1 Icons: band or on-curve | **Answered: stay on the curve**; labels placed inside the turns (5.3). |
| 2 Temperature labels | Current + daily high/low (5.2). |
| 3 Tint as coarse scale | **Answered: skip for now**; kept as a possible later improvement (section 9). |
| 4 Pressure | Trend strip, curve kept behind `show_pressure` (5.4). |
| 5 Gusts | **Answered by the owner: second number**, Met Office style (5.5). |
| 6 Hour axis | Kept; only value axes go (5.2). |
| 7 Clean look ships with multi-res | Yes — Phase 4 before 5.2 at long spans; lean keeps the faint grid beyond 72 h until then. |

### 7. Risks

| Risk | Mitigation |
|---|---|
| **Breaking met.no compliance** → ban for every user | No fetch-path edits (§3); parse-only changes in 4.1 guarded by `fetch-guards.mjs`; real-browser check (10.4). |
| Refactor regressions in a 5k-line class | Snapshot byte-compare per step; split chart first; 3.2 optional. |
| Lean look hides information users read | Tooltip lands *before* it so every value stays reachable; release notes headline each step; old config keys ignored with a notice, not an error. (No classic fallback by owner decision.) |
| Rain range is absent for most users, so the headline feature looks unchanged | The fallback bar is redesigned too (rounded, same palette); Q4 (probability band) could widen coverage. |
| Hover tooltips useless on tablets | Tap-first design, keyboard support, tested with touch emulation. |
| Index-based x scale breaks readout at 6 h slots | Slot-span aware lookup (2.1) now; time-based scale in 4.3. |
| Pointer shows where wind goes, barbs showed where it came from | Compass letter beside the pointer, tooltip states it, loud release note. |
| Snapshot tests churn on legitimate visual change | Re-capture deliberately per PR; `geometry` stays the invariant. |
| Cache format change (4.1) breaks stale caches | Versioned cache with migration; existing validation clears corrupt entries. |
| HA/WebKit custom-element-in-SVG pitfall | Keep plain markup/SVG only (`ANIMATION.md` warning); no `ha-*` inside the SVG. |
| Tests could not be run while writing this plan | First action of Phase 0: run `npm ci && npm test && npm run build && npm run test:browser` and record the baseline. |

### 8. Open questions for the owner

1. ~~Icons: fixed band or on the curve?~~ **Answered by the owner: stay on the curve**, labels inside the turns (5.3).
2. ~~Background temperature tint?~~ **Answered by the owner: skip for now**, keep in the plan as a potential later improvement (section 9).
3. ~~Gusts in the lean wind band?~~ **Answered by the owner: a second number**, in the Met Office web style.
4. **Rain range outside the Nordic area:** should the card derive a *probability band* from met.no's
   `precipitation_probability` (parse-only), or show a plain rounded bar there and leave the range for
   Nordic users and entities that supply min/max?
5. ~~Tooltip default?~~ **Answered by the owner: on by default from its first release** (`tooltip: false` turns it off).
6. ~~Lean look default?~~ **Answered by the owner: lean is the default and replaces all other looks** (no `look` key, no classic).
7. ~~Wind default?~~ **Answered by the owner: no barbs**; a triangular pointer replaces them (5.5). Open: the owner's earlier design notes on the pointer were not found; please supply them.
8. ~~Splitting the card class (3.2)?~~ **Answered by the owner: leave as is.** The 5052-line card class is not split; the plan stops after splitting the chart (3.1). Item 3.2 is dropped.
9. ~~Where plans live?~~ **Done: `doc/`.** The plan is a section of this file; the baseline is `doc/BASELINE.md`.
10. ~~Browser/HA baseline?~~ **Answered by the owner: raise to whatever is natural and required.** Decided floor: Chrome/Edge 111+, Firefox 121+, Safari 16.4+ (the first versions that all support `:has()`, container queries, `color-mix()` and ES2022); Home Assistant 2023.9+ (unchanged: forecast subscriptions are the real requirement, declared in `hacs.json`). Build target becomes `es2022` in 8.2.
11. ~~Build tool?~~ **Decided (owner delegated): stay on Rollup.** It already builds on GitHub Actions, gives a single ES file, and Vite/esbuild would add churn without a benefit for a one-file card. Revisit only if Rollup becomes a burden.
12. **Versioning:** keep calendar versions, with betas via tag suffix as now?
13. ~~Header/imagery work?~~ **Answered by the owner: dropped.** Removed from the roadmap; the cloud-band review is moot with it.

### 9. Later improvements (not scheduled)

- **Background temperature tint (lean look).** A coarse warm-to-cool tint behind the plot would
  restore the temperature scale once the value axes and gridlines are gone. The owner decided to
  skip it for now; keep it here as an optional token (for example `temperature_tint: true`, off by
  default) to revisit after the lean look has shipped. Not part of any phase above.

