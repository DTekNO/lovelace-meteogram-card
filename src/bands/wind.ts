import * as d3 from "../d3-lite";
import { convertWindSpeed } from "../conversions";
import { ANIMATION_MS, type ChartCtx } from "./shared";

/** Minimum horizontal room one pointer with its numbers needs, in px. */
const MIN_GAP = 34;

export interface WindPointer {
    /** Slot time (ms) — the join key. */
    t: number;
    cx: number;
    speed: number;
    gust: number | null;
    /** Direction the wind blows TOWARDS, degrees clockwise from north. */
    towards: number;
    /** 0 calm, 1..3 size steps. */
    size: number;
    /** Gust colour step 0..3, see `gustLevel`. */
    level: number;
}

/** Gust colour steps start at these m/s: fresh breeze (Bf 5), near gale (Bf 7), storm (Bf 9). */
export const GUST_LIMITS_MS = [8, 14, 20.8];

/**
 * Colour step of a pointer, from the stronger of the sustained speed and the forecast
 * gust (both m/s): 0 below 8, 1 from 8, 2 from 14, 3 from 20.8. The steps follow the
 * Beaufort scale's breaks where wind starts to matter for people and garden furniture.
 */
export function gustLevel(speedMs: number, gustMs: number | null): number {
    const v = Math.max(speedMs, gustMs ?? 0);
    return GUST_LIMITS_MS.filter((l) => v >= l).length;
}

/** Size step from the speed in m/s: calm (<0.5), then <5, <10, 10 and above. */
export function pointerSize(speedMs: number): number {
    if (speedMs < 0.5) return 0;
    if (speedMs < 5) return 1;
    if (speedMs < 10) return 2;
    return 3;
}

/**
 * Pick the slots that get a pointer: every k-th slot, counted from the epoch rather
 * than from the first slot so the same slots stay chosen when the window slides, with k
 * the smallest step that keeps neighbours at least `minGap` px apart. Slots without
 * data are skipped. Pure, so it can be unit tested.
 */
export function pickWindSlots(xs: number[], ts: number[], ok: boolean[], minGap = MIN_GAP): number[] {
    const n = xs.length;
    if (n < 2) return ok[0] ? [0] : [];
    const med = (a: number[]) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
    const dx = med(xs.slice(1).map((v, i) => v - xs[i]));
    const dt = med(ts.slice(1).map((v, i) => v - ts[i]));
    const k = Math.max(1, Math.ceil(minGap / Math.max(dx, 1)));
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
        if (ok[i] && Math.round(ts[i] / dt) % k === 0) out.push(i);
    }
    return out;
}

const isNum = (v: unknown): v is number => typeof v === "number" && !isNaN(v);

/**
 * Wind band: one triangular pointer per chosen slot, its tip towards where the wind
 * goes (met.no reports where it comes FROM, so +180), three size steps, the speed
 * under it and the gust as a second, lighter number.
 */
export function drawWindBand(ctx: ChartCtx,
    svg: any,
    x: any,
    windBandHeight: number,
    margin: any,
    width: number,
    N: number,
    time: Date[],
    windSpeed: (number|null)[],
    windGust: (number|null)[],
    windDirection: (number|null)[],
    windSpeedUnit: string
) {
    const windBandYOffset = margin.top + ctx.card._chartHeight + (ctx.card._pressureBand ?? 0);
    // Select-or-append: the layer does not clear itself.
    let windBand = svg.select(":scope > g");
    if (windBand.empty()) {
        windBand = svg.append('g')
            .attr('transform', `translate(${margin.left},${windBandYOffset})`);
    } else {
        windBand.attr('transform', `translate(${margin.left},${windBandYOffset})`);
    }
    // Everything except the pointer groups is rebuilt each draw.
    windBand.selectAll(":scope > :not(g)").remove();

    windBand.append("rect")
        .attr("class", "wind-band-bg")
        .attr("x", 0)
        .attr("y", 0)
        .attr("width", ctx.card._chartWidth)
        .attr("height", windBandHeight);

    // Day change lines in the wind band
    const dayChangeIdx: number[] = [];
    for (let i = 1; i < N; i++) {
        if (time[i].getDate() !== time[i - 1].getDate()) dayChangeIdx.push(i);
    }
    windBand.selectAll(".twentyfourh-line-wind")
        .data(dayChangeIdx)
        .enter()
        .append("line")
        .attr("class", "twentyfourh-line-wind")
        .attr("x1", (i: number) => x(i))
        .attr("x2", (i: number) => x(i))
        .attr("y1", 0)
        .attr("y2", windBandHeight);

    const xs = Array.from({ length: N }, (_, i) => x(i) as number);
    const ok = Array.from({ length: N }, (_, i) => isNum(windSpeed[i]) && isNum(windDirection[i]));
    const gap = width < 400 ? MIN_GAP + 8 : MIN_GAP;
    const pointers: WindPointer[] = pickWindSlots(xs, time.slice(0, N).map(Number), ok, gap).map((i) => ({
        t: +time[i],
        cx: xs[i],
        speed: windSpeed[i] as number,
        gust: isNum(windGust[i]) ? (windGust[i] as number) : null,
        towards: ((windDirection[i] as number) + 180) % 360,
        size: pointerSize(convertWindSpeed(windSpeed[i] as number, windSpeedUnit, "m/s")),
        level: gustLevel(convertWindSpeed(windSpeed[i] as number, windSpeedUnit, "m/s"),
            isNum(windGust[i]) ? convertWindSpeed(windGust[i] as number, windSpeedUnit, "m/s") : null),
    }));

    const placement = (d: WindPointer) => `translate(${d.cx},0)`;
    const sel = windBand.selectAll(":scope > g").data(pointers, (d: WindPointer) => d.t);
    sel.exit().remove();
    const entered = sel.enter().append("g").attr("transform", placement);
    entered.each((d: WindPointer, i: number, nodes: any) => renderPointer(d3.select(nodes[i]), d));
    // The glyph is redrawn, only its position animates.
    sel.each((d: WindPointer, i: number, nodes: any) => {
        const g = d3.select(nodes[i]);
        g.selectAll("*").remove();
        renderPointer(g, d);
    });
    const all = entered.merge(sel);
    if (ctx.animating) {
        all.transition().duration(ANIMATION_MS).ease(d3.easeCubicOut).attr("transform", placement);
    } else {
        all.attr("transform", placement);
    }
    all.order();
}

/** The pointer and its numbers, drawn into a group already placed at the slot's x. */
export function renderPointer(g: any, d: WindPointer) {
    const cy = 12;
    if (d.size === 0) {
        g.append("circle").attr("class", `wind-pointer-calm gust-${d.level}`).attr("cx", 0).attr("cy", cy).attr("r", 3);
    } else {
        const h = [0, 9, 12, 15][d.size];
        const w = h * 0.7;
        g.append("polygon")
            .attr("class", `wind-pointer gust-${d.level}`)
            .attr("points", `0,${-h / 2} ${w / 2},${h / 2} ${-w / 2},${h / 2}`)
            .attr("transform", `translate(0,${cy}) rotate(${d.towards})`);
    }
    g.append("text").attr("class", "wind-speed").attr("x", 0).attr("y", 30)
        .attr("text-anchor", "middle").text(Math.round(d.speed));
    if (d.gust !== null && Math.round(d.gust) > Math.round(d.speed)) {
        g.append("text").attr("class", "wind-gust").attr("x", 0).attr("y", 42)
            .attr("text-anchor", "middle").text(Math.round(d.gust));
    }
}
