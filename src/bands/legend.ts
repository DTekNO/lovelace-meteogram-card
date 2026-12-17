import { fitLegend, type LegendEntry } from "../legend";
import type { ChartCtx } from "./shared";

/** Draws the legend row of display_mode full. Rebuilt on every draw (it is a few nodes). */
export function drawLegend(_ctx: ChartCtx, layer: any, entries: LegendEntry[], left: number, y: number,
    width: number, fontPx: number) {
    layer.attr("transform", `translate(${left},${y})`);
    const fit = fitLegend(entries, width, fontPx);
    for (const e of fit) {
        const g = layer.append("g").attr("class", `legend-entry legend-${e.key}`).attr("transform", `translate(${e.x},0)`);
        // Swatches are drawn around the text's vertical middle (y = -fontPx / 3).
        const m = -fontPx / 3;
        let sw = 18;
        if (e.key === "temperature") {
            g.append("path").attr("class", "legend-temp").attr("d", `M0,${m + 3} C5,${m - 5} 11,${m + 6} 16,${m - 3}`);
        } else if (e.key === "rain") {
            g.append("rect").attr("class", "legend-rain").attr("x", 3).attr("y", m - 5).attr("width", 10).attr("height", 10).attr("rx", 3);
        } else if (e.key === "wind") {
            // Four triangles: the gust colour steps, lowest first.
            sw = 40;
            for (let k = 0; k < 4; k++) {
                g.append("polygon").attr("class", `wind-pointer gust-${k}`)
                    .attr("points", "0,-5 4,5 -4,5").attr("transform", `translate(${5 + k * 10},${m})`);
            }
        } else if (e.key === "cloud") {
            g.append("rect").attr("class", "legend-cloud").attr("x", 0).attr("y", m - 4).attr("width", 16).attr("height", 8).attr("rx", 3);
        } else {
            g.append("rect").attr("class", "pressure-run fall").attr("x", 0).attr("y", m - 2).attr("width", 8).attr("height", 5).attr("rx", 1.5);
            g.append("rect").attr("class", "pressure-run rise").attr("x", 9).attr("y", m - 2).attr("width", 8).attr("height", 5).attr("rx", 1.5);
        }
        g.append("text").attr("class", "legend-text").attr("x", sw + 4).attr("y", 0).text(e.text);
    }
}
