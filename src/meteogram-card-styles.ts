import { css } from "lit";

export const meteogramCardStyles = css`
    :host {
        /* Phase 5.6: one type scale. Everything drawn in the chart takes one of these
           three sizes; --meteogram-label-font-size moves the whole scale. */
        --mg-fs-label: var(--meteogram-label-font-size, 0.875rem);
        --mg-fs-small: calc(var(--mg-fs-label) * 0.85);
        --mg-fs-date: var(--mg-fs-label);
        display: block;
        box-sizing: border-box;
        height: 100%;
        width: 100%;
        max-width: 100%;
        max-height: 100%;
    }

    ha-card {
        display: flex;
        flex-direction: column;
        height: 100%;
        width: 100%;
        box-sizing: border-box;
        overflow: hidden;
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #222);
    }

    .card-header {
        padding: 16px 16px 0 16px;
        font-size: 1.25em;
        font-weight: 500;
        line-height: 1.2;
        color: var(--primary-text-color, #222);
    }

    .card-content {
        position: relative;
        flex: 1 1 auto;
        display: flex;
        flex-direction: column;
        justify-content: flex-start;
        align-items: stretch;
        padding: 0 16px 16px 16px;
        box-sizing: border-box;
        min-height: 0;
        min-width: 0;
        overflow: hidden;
    }

    /* The chart's own size must never feed back into the card's height.
     *
     * In a panel dashboard nothing above the card fixes its height, so height:100% walks
     * up a chain of auto-height ancestors and resolves to "as tall as the content" — and
     * the content is the svg we just drew. Measuring the container then measures our own
     * output, and every draw adds the few pixels of slack between the two, so the card
     * ratchets taller until it fills the screen. That is issue #46.
     *
     * Taking #chart out of flow with position:absolute breaks the loop at the source: an
     * absolutely positioned box contributes nothing to its parent's height, so the
     * wrapper's height is decided before we draw and cannot be moved by what we draw.
     * The wrapper then needs a height of its own from somewhere that is not us, which is
     * exactly what aspect-ratio provides — see .chart-wrap below.
     */
    .chart-wrap {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 180px;
        box-sizing: border-box;
    }

    #chart {
        position: absolute;
        inset: 0;
        box-sizing: border-box;
        overflow: hidden;
        display: flex;
        align-items: stretch;
        justify-content: stretch;
    }

    .error {
        color: var(--error-color, #b71c1c);
        padding: 16px;
    }

    .temp-line {
        stroke-width: 3;
        fill: none;
    }
    

    /* Phase 7.2: light-theme defaults are darkened where they fell under 3:1 (graphics)
       or 4.5:1 (text) against a white card; the dark-theme defaults already pass. */
    .rain-bar {
        fill: var(--meteogram-rain-bar-color, #0277bd);
        opacity: 0.8;
    }
    :host([dark]) .rain-bar {
        fill: var(--meteogram-rain-bar-color, deepskyblue);
    }

    .rain-max-bar {
        fill: var(--meteogram-rain-range-color, var(--meteogram-rain-max-bar-color, #7fdbff));
        opacity: 0.5;
    }
    :host([dark]) .rain-max-bar {
        fill: var(--meteogram-rain-range-color, var(--meteogram-rain-max-bar-color, #7fdbff));
    }

    .rain-label {
        font: var(--mg-fs-label) sans-serif;
        text-anchor: middle;
        font-weight: bold;
        fill: var(--meteogram-rain-label-color, #0058a3);
    }
    :host([dark]) .rain-label {
        fill: var(--meteogram-rain-label-color, #a3d8ff);
    }

    .rain-expected {
        stroke: var(--meteogram-rain-bar-color, #0277bd);
        stroke-width: 2;
        stroke-linecap: round;
    }
    :host([dark]) .rain-expected {
        stroke: var(--meteogram-rain-bar-color, deepskyblue);
    }

    .wind-pointer {
        fill: var(--meteogram-wind-barb-color, #1976d2);
    }
    .wind-pointer-calm {
        fill: none;
        stroke: var(--meteogram-wind-barb-color, #1976d2);
        stroke-width: 1.5;
    }
    /* Gust colour steps (doc/THEMING.md): below 8 m/s the base colour above, then amber,
       red, purple from 8, 14 and 20.8 m/s of the stronger of speed and gust. All pass 3:1
       on the card background; the numbers under the pointer carry the value as well. */
    :host([dark]) .wind-pointer { fill: var(--meteogram-wind-barb-color, #64b5f6); }
    :host([dark]) .wind-pointer-calm { stroke: var(--meteogram-wind-barb-color, #64b5f6); }
    .wind-pointer.gust-1 { fill: var(--meteogram-wind-gust-1-color, #a65f00); }
    .wind-pointer.gust-2 { fill: var(--meteogram-wind-gust-2-color, #c62828); }
    .wind-pointer.gust-3 { fill: var(--meteogram-wind-gust-3-color, #6a1b9a); }
    .wind-pointer-calm.gust-1 { stroke: var(--meteogram-wind-gust-1-color, #a65f00); }
    .wind-pointer-calm.gust-2 { stroke: var(--meteogram-wind-gust-2-color, #c62828); }
    .wind-pointer-calm.gust-3 { stroke: var(--meteogram-wind-gust-3-color, #6a1b9a); }
    :host([dark]) .wind-pointer.gust-1 { fill: var(--meteogram-wind-gust-1-color, #ffb300); }
    :host([dark]) .wind-pointer.gust-2 { fill: var(--meteogram-wind-gust-2-color, #ff7043); }
    :host([dark]) .wind-pointer.gust-3 { fill: var(--meteogram-wind-gust-3-color, #e040fb); }
    :host([dark]) .wind-pointer-calm.gust-1 { stroke: var(--meteogram-wind-gust-1-color, #ffb300); }
    :host([dark]) .wind-pointer-calm.gust-2 { stroke: var(--meteogram-wind-gust-2-color, #ff7043); }
    :host([dark]) .wind-pointer-calm.gust-3 { stroke: var(--meteogram-wind-gust-3-color, #e040fb); }
    .wind-speed {
        font: 600 var(--mg-fs-label) sans-serif;
        fill: var(--primary-text-color, #222);
    }
    .wind-gust {
        font: var(--mg-fs-small) sans-serif;
        fill: var(--secondary-text-color, #727272);
    }
    :host([dark]) .wind-speed {
        fill: var(--primary-text-color, #fff);
    }
    :host([dark]) .wind-gust {
        fill: var(--secondary-text-color, #b0b0b0);
    }

    .top-date-label {
        font: var(--mg-fs-date) sans-serif;
        fill: var(--primary-text-color, #222);
        font-weight: bold;
        dominant-baseline: hanging;
    }
    :host([dark]) .top-date-label {
        fill: var(--primary-text-color, #fff);
    }

    .bottom-hour-label {
        font: var(--mg-fs-label) sans-serif;
        fill: var(--meteogram-timescale-color, #946200);
    }
    :host([dark]) .bottom-hour-label {
        fill: var(--meteogram-timescale-color, #ffd54f);
    }

    /* Day/night strip. Deliberately low-contrast: it is an axis annotation sitting
       beside the date labels, not a data series competing with the chart. */
    .sun-strip-day {
        fill: var(--meteogram-sun-day-color, #f6c445);
        opacity: 0.85;
    }
    .sun-strip-night {
        fill: var(--meteogram-sun-night-color, #4a5b8c);
        opacity: 0.85;
    }
    /* The sunrise/sunset mark: an mdi icon, optionally followed by the time.
       weather-sunset-up and weather-sunset-down differ only by the direction of a small
       arrow, which does not read at 16px, so colour carries the distinction and the
       arrow confirms it. Each takes the hue of the band it leads into — amber into
       daylight, blue-grey into night — but a step deeper than the band itself, since
       the strip's fills are tuned to sit behind a tick and these sit on the card. */
    .sun-strip-glyph {
        opacity: 0.9;
    }
    .sun-strip-rise path,
    .sun-strip-rise foreignObject {
        fill: var(--meteogram-sunrise-color, #b36f00);
        color: var(--meteogram-sunrise-color, #b36f00);
    }
    .sun-strip-set path,
    .sun-strip-set foreignObject {
        fill: var(--meteogram-sunset-color, #4a5b8c);
        color: var(--meteogram-sunset-color, #4a5b8c);
    }
    /* On a dark card both need lifting off the ground rather than inverting. */
    :host([dark]) .sun-strip-rise path,
    :host([dark]) .sun-strip-rise foreignObject {
        fill: var(--meteogram-sunrise-color, #f6c445);
        color: var(--meteogram-sunrise-color, #f6c445);
    }
    :host([dark]) .sun-strip-set path,
    :host([dark]) .sun-strip-set foreignObject {
        fill: var(--meteogram-sunset-color, #93a4d8);
        color: var(--meteogram-sunset-color, #93a4d8);
    }
    /* The time beside the icon reads as an axis label, so it takes the same size as
       the card's other labels. */
    .sun-strip-glyph-timed {
        fill: var(--meteogram-timescale-color, currentColor);
        font-size: var(--mg-fs-label);
        /* The times sit in a row and change by the minute; lining figures stop the
           column jittering as the digits change width. */
        font-variant-numeric: tabular-nums;
    }
    /* Midnight, marked inside the strip now that the day-boundary ticks no longer
       overshoot into this space. One neutral translucent colour rather than a light or
       a dark one: the tick crosses both the amber daylight and the blue-grey night, and
       anything tinted disappears against one of them. */
    .sun-strip-tick {
        stroke: var(--meteogram-sun-tick-color, rgba(0, 0, 0, 0.45));
        /* Same weight as the day-boundary tick it replaced, so midnight looks like the
           same mark whether the strip is on or off. Solid, not dashed: the dash pattern
           the overshoot uses would render as a single dash over 10px. */
        stroke-width: 3;
    }
    :host([dark]) .sun-strip-tick {
        stroke: var(--meteogram-sun-tick-color, rgba(255, 255, 255, 0.45));
    }
    :host([dark]) .sun-strip-day {
        fill: var(--meteogram-sun-day-color, #d8a72c);
    }
    :host([dark]) .sun-strip-night {
        fill: var(--meteogram-sun-night-color, #2b3557);
    }

    /* Touch targets for the strip. The native <title> on each segment covers hover and
       assistive technology; a hover tooltip never appears on a tablet, so the same text
       is also reachable by tapping. Filled transparent rather than none, because
       fill:none does not receive pointer events. */
    .sun-strip-hit {
        fill: transparent;
        cursor: pointer;
    }
    .sun-strip-tip-box, .readout-tip-box {
        fill: var(--card-background-color, #fff);
        stroke: var(--divider-color, rgba(0, 0, 0, 0.25));
        stroke-width: 1;
    }
    /* The panel sits over the plot, so under the pointer it would take the hover away from
       the hit area and the panel would flicker off and on. */
    .readout-tip {
        pointer-events: none;
    }
    .readout-guide {
        stroke: var(--secondary-text-color, #666);
        stroke-width: 1;
        stroke-dasharray: 3 3;
        pointer-events: none;
    }
    .readout-dot {
        fill: var(--card-background-color, #fff);
        stroke: var(--primary-text-color, #222);
        stroke-width: 2;
        pointer-events: none;
    }
    .readout-hit {
        fill: transparent;
        cursor: crosshair;
        outline: none;
    }
    .readout-hit:focus-visible {
        stroke: var(--primary-color, #03a9f4);
        stroke-width: 2;
    }
    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    .sun-strip-tip-text, .readout-tip-text {
        font-size: var(--mg-fs-label);
        fill: var(--primary-text-color, #222);
    }

    .wind-band-bg {
        fill: transparent;
    }

    /* .attribution is not used, move its styles to .attribution-icon-wrapper for correct layout */
    .attribution-icon-wrapper {
        font-size: 0.85em;
        color: var(--secondary-text-color);
        text-align: left;
        background: rgba(255, 255, 255, 0.7);
        padding: 2px 8px;
        border-radius: 6px;
        pointer-events: auto;
    }
    :host([dark]) .attribution-icon-wrapper {
        background: transparent;
    }

    /* display_mode: full only: the legend row under the hour labels. */
    .legend-text {
        font: var(--mg-fs-small) sans-serif;
        fill: var(--secondary-text-color, #5f5f5f);
    }
    :host([dark]) .legend-text {
        fill: var(--secondary-text-color, #b0b0b0);
    }
    .legend-temp {
        fill: none;
        stroke: var(--meteogram-temp-warm, #ff6600);
        stroke-width: 3;
        stroke-linecap: round;
    }
    .legend-rain {
        fill: var(--meteogram-rain-bar-color, #0277bd);
        opacity: 0.8;
    }
    :host([dark]) .legend-rain {
        fill: var(--meteogram-rain-bar-color, deepskyblue);
    }
    .legend-cloud {
        fill: var(--meteogram-cloud-color, #b0bec5);
        opacity: 0.6;
    }
    :host([dark]) .legend-cloud {
        fill: var(--meteogram-cloud-color, #eceff1);
    }
    .layer-legend .pressure-run { fill-opacity: 0.8; }

    .cloud-area {
        fill: var(--meteogram-cloud-color, #b0bec5);
        opacity: 0.42;
    }
    :host([dark]) .cloud-area {
        fill: var(--meteogram-cloud-color, #eceff1);
        opacity: 0.55;
    }

    .twentyfourh-line-wind,
    .day-tic {
        stroke: var(--meteogram-grid-color, #b8c4d9);
    }
    :host([dark]) .twentyfourh-line-wind,
    :host([dark]) .day-tic {
        stroke: var(--meteogram-grid-color, #444);
    }
    /* Phase 5.1: the only grid left, one faint line per midnight. */
    .day-tic {
        stroke-width: 1;
        stroke-dasharray: 2, 4;
        opacity: 0.55;
    }
    /* Phase 5.2: values written on the curve. The halo keeps them legible over bars. */
    .temp-label {
        font: 600 var(--mg-fs-small) sans-serif;
        fill: var(--meteogram-axis-label-color, #222);
        paint-order: stroke;
        stroke: var(--meteogram-label-halo-color, #fff);
        stroke-width: 3px;
        stroke-linejoin: round;
        pointer-events: none;
    }
    :host([dark]) .temp-label {
        fill: var(--meteogram-axis-label-color, #fff);
        stroke: var(--meteogram-label-halo-color, #1c1c1c);
    }
    .temp-label-now { font-weight: 800; }
    /* Phase 5.4: pressure trend strip. Falling is warm, rising is cool; on dark the
       colours are the brighter ones so a stronger band still reads as stronger. */
    .pressure-run.fall { fill: var(--meteogram-pressure-fall-color, #d84315); }
    .pressure-run.rise { fill: var(--meteogram-pressure-rise-color, #1565c0); }
    :host([dark]) .pressure-run.fall { fill: var(--meteogram-pressure-fall-color, #ff8a65); }
    :host([dark]) .pressure-run.rise { fill: var(--meteogram-pressure-rise-color, #64b5f6); }
    .twentyfourh-line-wind {
        stroke-width: 2.5;
        stroke-dasharray: 6, 5;
        opacity: 0.5;
    }


    /* Top left, in the margin outside the temperature axis and level with the date
       labels. It used to sit top right, where it overlapped the last date label — the
       right-hand label is the one pushed inward to stay on the card, so the two were
       competing for the same corner. The left margin is empty by construction: the plot
       starts after it. */
    .attribution-icon-wrapper {
        position: absolute;
        /* Set from the layout at draw time so the icon stays level with the date labels
           whatever moves above the plot. The fallback only applies before the first
           draw. */
        top: var(--meteogram-attribution-top, 24px);
        /* 44px target (Phase 7.3) that still ends inside the 40px margin: it starts
           4px outside the card content, which is padding, not clipped. */
        left: -4px;
        z-index: 3;
        display: flex;
        align-items: center;
        justify-content: flex-start;
        height: 44px;
        width: 44px;
    }
    .attribution-icon {
        cursor: pointer;
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 44px;
        min-height: 44px;
        outline: none;
    }
    .attribution-icon:focus-visible {
        outline: 2px solid var(--primary-color, #03a9f4);
        outline-offset: -2px;
        border-radius: 6px;
    }
    .attribution-tooltip {
        display: none;
        position: absolute;
        top: 120%;
        /* Opens rightward, following the icon to the left-hand margin. */
        left: 0;
        background: rgba(255,255,255,0.98);
        color: #222;
        border: 1px solid #bbb;
        border-radius: 8px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.12);
        padding: 8px 12px;
        min-width: 220px;
        max-width: 340px;
        /* The redraw list can reach twenty entries and the panel stays open while a card
           is being resized, so it has to be able to run out of room without running off
           the screen — on a phone the list is the part that would be lost. */
        max-height: 60vh;
        overflow-y: auto;
        font-size: 0.97em;
        z-index: 10;
        white-space: normal;
        pointer-events: none;
    }
    .attribution-icon:focus .attribution-tooltip,
    .attribution-icon:hover .attribution-tooltip,
    .attribution-tooltip.open {
        display: block;
        pointer-events: auto;
    }
`;
