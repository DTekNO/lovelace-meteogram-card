import * as d3 from "../d3-lite";
import { trnslt } from "../translations";
import { persistentLegend, persistentPath, type ChartCtx } from "./shared";

export function drawPressureLine(ctx: ChartCtx, chart: any, pressure: (number|null)[], x: any, yPressure: any, legendX?: number, legendY?: number) {
//
    const pressureLine = d3.line<number | null>()
        .defined((d: number | null) => d !== null && typeof d === "number" && !isNaN(d))
        .x((_: number | null, i: number) => x(i))
        .y((d: number | null) => yPressure(d as number));

    persistentPath(ctx, chart, "pressure-line", pressureLine(pressure) ?? "",
        // Ensure no area fill, let CSS handle stroke
        (sel: any) => sel.attr("fill", "none")).datum(pressure);

    // Phase 5.2: no value axis. The curve is optional (`show_pressure`); the trend strip
    // is what tells the story by default.
    chart.selectAll(":scope > g.pressure-axis, :scope > text.axis-label").remove();

    // Draw colored top legend if coordinates are provided
    persistentLegend(chart, "legend-pressure", legendX, legendY,
        trnslt(ctx.card.hass, "ui.card.meteogram.attributes.air_pressure", "Pressure") + " (" + ctx.card._pressureUnit + ")");
}
