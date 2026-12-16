import * as d3 from "../d3-lite";
import { persistentPath, type ChartCtx } from "./shared";

export function drawPressureLine(ctx: ChartCtx, chart: any, pressure: (number|null)[], x: any, yPressure: any) {
//
    const pressureLine = d3.line<number | null>()
        .defined((d: number | null) => d !== null && typeof d === "number" && !isNaN(d))
        .x((_: number | null, i: number) => x(i))
        .y((d: number | null) => yPressure(d as number));

    persistentPath(ctx, chart, "pressure-line", pressureLine(pressure) ?? "",
        // Ensure no area fill, let CSS handle stroke
        (sel: any) => sel.attr("fill", "none")).datum(pressure);
}
