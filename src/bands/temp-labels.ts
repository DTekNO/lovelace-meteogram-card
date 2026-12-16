import { pickLabelPoints, placeLabels, type Box } from "../labels";
import { iconLayout } from "./icons";
import type { ChartCtx } from "./shared";

/**
 * Phase 5.2/5.3: the temperature's numbers, written on the curve instead of on an axis:
 * the current value and each day's high and low, placed clear of the weather icons.
 */
export function drawTemperatureLabels(ctx: ChartCtx, chart: any, time: Date[],
    temps: (number | null)[], x: any, yTemp: any, N: number, showIcons: boolean) {
    const px = (i: number) => x(i);
    const py = (i: number) => yTemp(temps[i] as number);
    const obstacles: Box[] = [];
    if (showIcons) {
        const { sparse, boxes } = iconLayout(ctx, temps, x, yTemp, N);
        boxes.forEach((b, i) => { if (sparse[i]) obstacles.push({ x: b.x, y: b.y, w: 40, h: 40 }); });
    }
    const bounds: Box = { x: 0, y: -ctx.card._margin.top + 2, w: ctx.card._chartWidth, h: ctx.card._chartHeight + ctx.card._margin.top - 2 };
    const textWidth = (s: string) => s.length * 6.5 + 4;
    const placed = placeLabels(pickLabelPoints(time, temps), px, py, obstacles,
        // Labels stay inside the plot: the band above is for the date row and the strip.
        { x: bounds.x, y: 0, w: bounds.w, h: ctx.card._chartHeight }, textWidth);

    const sel = chart.selectAll("text.temp-label").data(placed, (d: any) => `${+time[d.i]}`);
    sel.exit().remove();
    const entering = sel.enter().append("text").attr("class", "temp-label").attr("text-anchor", "middle");
    entering.merge(sel)
        .classed("temp-label-now", (d: any) => d.kind === "now")
        .attr("x", (d: any) => d.box.x + d.box.w / 2)
        .attr("y", (d: any) => d.textY)
        .text((d: any) => `${Math.round(d.value)}°`);

    // In dense mode the extra icons between the spaced ones are fair game: where a label
    // sits on one, the icon gives way (the label is what the reader came for).
    if (showIcons) {
        const { boxes } = iconLayout(ctx, temps, x, yTemp, N);
        const root: Element | null = chart.node()?.parentNode ?? null;
        const icons = root?.querySelectorAll(":scope > g.layer-icons > foreignObject.weather-icon") ?? [];
        icons.forEach((el: any) => {
            const d = el.__data__;
            const b = d && boxes[d.idx];
            if (!b) return;
            // A 2 px margin, as placeLabels keeps: edges that only touch still read as
            // overlapping once the icon is drawn.
            const hit = placed.some((l) => l.box.x - 2 < b.x + 40 && b.x < l.box.x + l.box.w + 2
                && l.box.y - 2 < b.y + 40 && b.y < l.box.y + l.box.h + 2);
            if (hit) el.setAttribute("opacity", "0");
        });
    }
}
