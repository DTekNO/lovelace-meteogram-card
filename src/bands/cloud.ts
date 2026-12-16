import * as d3 from "d3";
import { trnslt } from "../translations";
import { persistentPath, type ChartCtx } from "./shared";

export function drawCloudBand(ctx: ChartCtx, chart: any, cloudCover: (number|null)[], N: number, x: any, legendX?: number, legendY?: number) {
    // Filter out nulls for cloudCover array
    const cloudFiltered = cloudCover.map(c => c ?? 0);
    const bandTop = ctx.card._chartHeight * 0.01;
    const bandHeight = ctx.card._chartHeight * 0.20;
    const cloudBandPoints: [number, number][] = [];
    for (let i = 0; i < N; i++) {
        cloudBandPoints.push([x(i), bandTop + (bandHeight / 2) * (1 - cloudFiltered[i] / 100)]);
    }
    for (let i = N - 1; i >= 0; i--) {
        cloudBandPoints.push([x(i), bandTop + (bandHeight / 2) * (1 + cloudFiltered[i] / 100)]);
    }
    // Still cleared by hand: the legend below is built fresh each draw.
    chart.selectAll(":scope > *:not(path.cloud-area)").remove();
    persistentPath(ctx, chart, "cloud-area", d3.line()
        .x((d: [number, number]) => d[0])
        .y((d: [number, number]) => d[1])
        .curve(d3.curveLinearClosed)(cloudBandPoints) ?? "");
    // Render legend if legendX and legendY are provided
    if (legendX !== undefined && legendY !== undefined) {
        chart.append("text")
            .attr("class", "legend legend-cloud")
            .attr("x", legendX)
            .attr("y", legendY)
            .attr("text-anchor", "start")
            .text(trnslt(ctx.card.hass, "ui.card.meteogram.attributes.cloud_coverage", "Cloud Cover") + ` (%)`);
    }
}
