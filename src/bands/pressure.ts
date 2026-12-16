import * as d3 from "d3";
import { trnslt } from "../translations";
import { persistentPath, type ChartCtx } from "./shared";

export function drawPressureLine(ctx: ChartCtx, chart: any, pressure: (number|null)[], x: any, yPressure: any, legendX?: number, legendY?: number) {
//
    const pressureLine = d3.line<number | null>()
        .defined((d: number | null) => d !== null && typeof d === "number" && !isNaN(d))
        .x((_: number | null, i: number) => x(i))
        .y((d: number | null) => yPressure(d as number));

    // Still cleared by hand: the axis and legend below are built fresh each draw.
    chart.selectAll(":scope > *:not(path.pressure-line)").remove();
    persistentPath(ctx, chart, "pressure-line", pressureLine(pressure) ?? "",
        // Ensure no area fill, let CSS handle stroke
        (sel: any) => sel.attr("fill", "none")).datum(pressure);

    // Draw right-side pressure axis
    const pressureDomain = yPressure.domain();
    const minPressure = Math.ceil(pressureDomain[0] / 10) * 10; // Round to nearest 10
    const maxPressure = Math.floor(pressureDomain[1] / 10) * 10; // Round to nearest 10
    const pressureTicks = [];
    for (let p = minPressure; p <= maxPressure; p += 10) { // Increment by 10 instead of 1
        pressureTicks.push(p);
    }
    chart.append("g")
        .attr("class", "pressure-axis")
        .attr("transform", `translate(${ctx.card._chartWidth}, 0)`)
        .call(d3.axisRight(yPressure)
            .tickValues(pressureTicks)
            .tickFormat(d3.format('d') as any));

    // Always draw axis label (if not in focussed mode)
    if (!ctx.card.focussed && ctx.card.displayMode !== "core") {
        chart.append("text")
            .attr("class", "axis-label")
            .attr("text-anchor", "middle")
            .attr("transform", `translate(${ctx.card._chartWidth + ctx.card._margin.right-20},${yPressure.range()[0] / 2}) rotate(90)`)
            .text(trnslt(ctx.card.hass, "ui.card.meteogram.attributes.air_pressure", "Pressure") + " (" + ctx.card._pressureUnit + ")");
    }

    // Draw colored top legend if coordinates are provided
    if (legendX !== undefined && legendY !== undefined) {
        chart.append("text")
            .attr("class", "legend legend-pressure")
            .attr("x", legendX)
            .attr("y", legendY)
            .attr("text-anchor", "start")
            .text(trnslt(ctx.card.hass, "ui.card.meteogram.attributes.air_pressure", "Pressure") + " (" + ctx.card._pressureUnit + ")");
    }
}
