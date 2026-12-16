import { pressureRuns } from "../pressure-trend";
import type { ChartCtx } from "./shared";

/** Strength of each band's colour, steady to quickly. Steady is not drawn at all. */
const BAND_ALPHA = [0, 0.35, 0.65, 1];

/**
 * Phase 5.4: pressure as a thin strip under the plot. One solid rect per run (never
 * translucent hour cells, which leak a seam), warm for falling and cool for rising,
 * stronger colour for a faster change. A run whose change slows toward its end is
 * lightened as a whole ("more slowly") by up to 30 %.
 */
export function drawPressureStrip(_ctx: ChartCtx, svg: any, time: Date[], pressure: (number | null)[],
    x: any, margin: { left: number }, y: number, height: number) {
    const n = time.length;
    // A run spans from half-way to the previous slot to half-way to the next.
    const xEdge = (i: number) => (i <= 0 ? x(0) : i >= n ? x(n - 1) : (x(i - 1) + x(i)) / 2);
    const runs = n > 1 ? pressureRuns(time, pressure).filter((r) => r.dir !== 0) : [];
    let g = svg.select(":scope > g.pressure-strip");
    if (g.empty()) g = svg.append("g").attr("class", "pressure-strip");
    g.attr("transform", `translate(${margin.left},${y})`);

    const sel = g.selectAll("rect.pressure-run").data(runs, (r: any) => `${+time[r.from]}`);
    sel.exit().remove();
    sel.enter().append("rect").merge(sel)
        .attr("class", (r: any) => `pressure-run ${r.dir < 0 ? "fall" : "rise"}`)
        .attr("x", (r: any) => xEdge(r.from))
        .attr("width", (r: any) => Math.max(1, xEdge(r.to + 1) - xEdge(r.from)))
        .attr("y", 0)
        .attr("height", height)
        .attr("rx", 1.5)
        .attr("fill-opacity", (r: any) => (BAND_ALPHA[r.band] * (1 - 0.3 * (1 - r.taper))).toFixed(2))
        .attr("data-band", (r: any) => r.band);
}
