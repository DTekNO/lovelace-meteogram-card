import { trnslt } from "../translations";
import { precipSlots, parseRadius, type PrecipSlot } from "../precip";
import { ANIMATION_MS, type ChartCtx } from "./shared";

/** Corner radius of the rain bars, from --meteogram-rain-bar-radius (default 3px). */
export function rainRadius(ctx: ChartCtx): number {
    return parseRadius(getComputedStyle(ctx.card).getPropertyValue('--meteogram-rain-bar-radius'));
}

export function drawRainBars(ctx: ChartCtx, 
    chart: any,
    rain: (number|null)[],
    rainMin: (number|null)[],
    rainMax: (number|null)[],
    N: number,
    /** Forecast times, used as the join key — see joinBars. */
    time: Date[],
    x: any,
    yPrecip: any,
    dx: number,
    legendX?: number,
    legendY?: number
) {
    const barWidth = dx * 0.8;

    // Stage 3 of animating updates: the bars are a keyed join.
    //
    // Keyed by hour index, so a bar keeps its identity between redraws — the same
    // hour's bar grows or shrinks instead of being destroyed and rebuilt. Rain is
    // the case worth doing first because bars genuinely appear and vanish as the
    // forecast changes, which is what enter and exit are for.
    //
    // The labels below are still enter-only, so they are cleared by hand here: the
    // rain layer no longer clears itself, because a join needs its elements to
    // survive the draw in order to match them.
    chart.selectAll(".rain-label, .rain-max-label").remove();

    const animate = ctx.animating;
    const DUR = ANIMATION_MS;
    const radius = rainRadius(ctx, );
    const baseline = yPrecip(0);
    const MIN_H = 2;
    // Geometry of a slot's bar: range slots span min..max, others zero..expected.
    const barTop = (d: PrecipSlot) => {
        const top = yPrecip(d.hasRange ? d.max : d.expected);
        return Math.min(top, baseline - MIN_H);
    };
    const barBottom = (d: PrecipSlot) => (d.hasRange ? Math.min(yPrecip(d.min), baseline) : baseline);
    const barY = (d: PrecipSlot) => Math.min(barTop(d), barBottom(d) - MIN_H);
    const barHeight = (d: PrecipSlot) => Math.max(MIN_H, barBottom(d) - barTop(d));
    const barX = (d: PrecipSlot) => x(d.index) + dx / 2 - barWidth / 2;
    const rx = Math.min(barWidth / 2, radius);

    /**
     * Join one set of bars, growing new ones out of the baseline and shrinking
     * departing ones back into it. Keyed by forecast time (d.t), not index: the
     * forecast window slides, and a bar must follow its hour.
     */
    const joinBars = (cls: string, rows: PrecipSlot[]): any => {
        const sel = chart.selectAll(`rect.${cls}`).data(rows, (d: any) => d.t);

        const leaving = sel.exit();
        if (animate) {
            leaving.transition().duration(DUR)
                .attr("y", baseline).attr("height", 0).remove();
        } else {
            leaving.remove();
        }

        const entering = sel.enter().append("rect")
            .attr("class", cls)
            .attr("x", barX)
            .attr("y", barY)
            .attr("width", barWidth)
            .attr("height", barHeight)
            .attr("rx", rx)
            .attr("ry", rx)
            .attr("fill", "currentColor");
        if (animate) entering.attr("y", baseline).attr("height", 0);

        const all = entering.merge(sel);
        if (animate) {
            all.transition().duration(DUR)
                .attr("x", barX).attr("y", barY)
                .attr("width", barWidth)
                .attr("height", barHeight)
                .attr("rx", rx).attr("ry", rx);
        } else {
            all.attr("x", barX).attr("y", barY)
                .attr("width", barWidth)
                .attr("height", barHeight)
                .attr("rx", rx).attr("ry", rx);
        }
        all.order();
        return all;
    };

    const slots = precipSlots(rain, rainMin, rainMax, time, N);
    // Range slots: one rounded min..max bar. Others: zero..expected, rounded top.
    joinBars("rain-max-bar", slots.filter(s => s.hasRange));
    joinBars("rain-bar", slots.filter(s => !s.hasRange)).raise();

    // Expected-amount marker inside the range: a rule across the bar.
    {
        const rows = slots.filter(s => s.hasRange);
        const sel = chart.selectAll("line.rain-expected").data(rows, (d: any) => d.t);
        sel.exit().remove();
        const ent = sel.enter().append("line").attr("class", "rain-expected");
        const all = ent.merge(sel);
        const set = (g: any) => g
            .attr("x1", barX).attr("x2", (d: PrecipSlot) => barX(d) + barWidth)
            .attr("y1", (d: PrecipSlot) => yPrecip(d.expected))
            .attr("y2", (d: PrecipSlot) => yPrecip(d.expected));
        if (animate) {
            ent.call(set);
            all.transition().duration(DUR).call(set);
        } else {
            all.call(set);
        }
        all.raise();
    }

    // Labels: the top of each bar (max for range slots, expected otherwise),
    // thinned by width so neighbours never overlap. Larger values win.
    const labelRows = slots.map((d) => {
        const v = d.hasRange ? d.max : d.expected;
        return { ...d, value: v, labelText: v < 1 ? v.toFixed(1) : v.toFixed(0), xPos: x(d.index) + dx / 2, width: 0 };
    });
    const tempRainText = chart.append("text")
        .attr("class", "rain-label")
        .style("visibility", "hidden");
    for (const d of labelRows) {
        tempRainText.text(d.labelText);
        d.width = (tempRainText.node() as SVGTextElement).getBBox().width;
    }
    tempRainText.remove();

    const minGap = 4;
    const rainLabelsToShow = new Set<number>();
    const occupiedRanges: Array<{start: number, end: number}> = [];
    for (const label of [...labelRows].sort((a, b) => b.value - a.value)) {
        const start = label.xPos - label.width / 2;
        const end = label.xPos + label.width / 2;
        if (!occupiedRanges.some(r => (start - minGap < r.end) && (end + minGap > r.start))) {
            rainLabelsToShow.add(label.index);
            occupiedRanges.push({start, end});
        }
    }

    chart.selectAll(".rain-label")
        .data(labelRows)
        .enter()
        .append("text")
        .attr("class", "rain-label")
        .attr("x", (d: any) => d.xPos)
        .attr("y", (d: any) => barY(d) - 4) // 4px above the top of the bar
        .attr("text-anchor", "middle")
        .text((d: any) => d.labelText)
        .attr("opacity", (d: any) => rainLabelsToShow.has(d.index) ? 1 : 0);

    // Add precipitation legend if coordinates are provided
    if (legendX !== undefined && legendY !== undefined) {
        const precipUnit = ctx.card.getSystemPrecipitationUnit();
            chart.append("text")
                .attr("class", "legend legend-rain")
                .attr("x", legendX)
                .attr("y", legendY)
                .attr("text-anchor", "start")
                .text(trnslt(ctx.card.hass, "ui.card.meteogram.attributes.precipitation", "Precipitation") + ` (${precipUnit})`);
    }
}
