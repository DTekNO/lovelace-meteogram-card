import { mapHaConditionToMetnoSymbol } from "./weather-entity";
import { type BandArgs, type ChartCtx } from "./bands/shared";
import { drawTemperatureLine } from "./bands/temperature";
import { drawCloudBand } from "./bands/cloud";
import { drawPressureLine } from "./bands/pressure";
import { drawRainBars } from "./bands/rain";
import { drawWindBand } from "./bands/wind";
import { drawWeatherIcons } from "./bands/icons";
import { drawGridOutline, drawBottomHourLabels, drawChartGrid, drawDateLabels } from "./bands/axes";
import { drawTemperatureLabels } from "./bands/temp-labels";
import { drawPressureStrip } from "./bands/pressure-strip";
import { drawSunStrip } from "./bands/sun-strip";

// meteogram-chart.ts
// Handles all SVG/D3 chart rendering for MeteogramCard

// Make the mapping function available globally for chart rendering
if (typeof window !== "undefined") {
  window.mapHaConditionToMetnoSymbol = mapHaConditionToMetnoSymbol;
}

export { ANIMATION_MS } from "./bands/shared";

/**
 * The viewer's operating-system setting for less motion. Read at each draw rather than
 * once, so changing it while the page is open takes effect on the next update. With it
 * on, every change is placed outright: the data still updates, nothing slides or grows.
 */
export function prefersReducedMotion(): boolean {
    return typeof window !== "undefined"
        && typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export class MeteogramChart implements ChartCtx {
    readonly card: any;
    constructor(cardInstance: any) {
        this.card = cardInstance;
    }

    drawGridOutline(...a: BandArgs<typeof drawGridOutline>) { return drawGridOutline(this, ...a); }

    drawBottomHourLabels(...a: BandArgs<typeof drawBottomHourLabels>) { return drawBottomHourLabels(this, ...a); }

    drawChartGrid(...a: BandArgs<typeof drawChartGrid>) { return drawChartGrid(this, ...a); }

    drawDateLabels(...a: BandArgs<typeof drawDateLabels>) { return drawDateLabels(this, ...a); }

    drawWeatherIcons(...a: BandArgs<typeof drawWeatherIcons>) { return drawWeatherIcons(this, ...a); }

    drawWindBand(...a: BandArgs<typeof drawWindBand>) { return drawWindBand(this, ...a); }

    drawSunStrip(...a: BandArgs<typeof drawSunStrip>) { return drawSunStrip(this, ...a); }

    drawRainBars(...a: BandArgs<typeof drawRainBars>) { return drawRainBars(this, ...a); }

    drawPressureLine(...a: BandArgs<typeof drawPressureLine>) { return drawPressureLine(this, ...a); }

    drawTemperatureLabels(...a: BandArgs<typeof drawTemperatureLabels>) { return drawTemperatureLabels(this, ...a); }

    drawPressureStrip(...a: BandArgs<typeof drawPressureStrip>) { return drawPressureStrip(this, ...a); }

    drawCloudBand(...a: BandArgs<typeof drawCloudBand>) { return drawCloudBand(this, ...a); }

    drawTemperatureLine(...a: BandArgs<typeof drawTemperatureLine>) { return drawTemperatureLine(this, ...a); }

    /**
     * Whether this draw should move things or just place them.
     *
     * Off for a resize: elements sliding to new positions while the card is still being
     * dragged is noise. On for everything else, including the first draw, where the
     * enter transitions bring the chart in — and which is the only trigger anyone can
     * reach on demand, a forecast changing only once an hour.
     */
    get animating(): boolean {
        return !!this.card.animateChanges
            && !prefersReducedMotion()
            && !this.card._chartResized
            && !this.card._remountDraw;
    }











}
