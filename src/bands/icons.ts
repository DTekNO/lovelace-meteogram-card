import * as d3 from "../d3-lite";
import { ANIMATION_MS, type ChartCtx } from "./shared";

/**
 * Draw weather icons at each time step
 */
export function drawWeatherIcons(ctx: ChartCtx, 
    chart: any,
    symbolCode: string[],
    temperatureConverted: (number|null)[],
    x: any,
    yTemp: any,
    data: any,
    N: number
) {
    // If denseWeatherIcons is true, show all icons (interval 1)
    // Otherwise, space icons so they don't overlap (e.g., 44px per icon)
    const minIconSpacing = 44; // px, icon is 40px wide
    const chartWidth = ctx.card._chartWidth || 400;
    const maxIcons = Math.floor(chartWidth / minIconSpacing);
    const iconInterval = ctx.card.denseWeatherIcons
        ? 1
        : Math.max(1, Math.ceil(N / maxIcons));

    // Keyed by forecast time, so an icon follows its hour as the window advances
    // rather than being rebuilt at whatever slot it lands in.
    const rows = symbolCode.map((code, i) => ({
        code, idx: i, t: data.time?.[i] ? +data.time[i] : i,
    }));

    /** The met.no symbol this slot should show, after the entity mapping. */
    const iconFor = (d: any): string => {
        let name = d.code;
        if (!name) return "";
        if (ctx.card.entityId && ctx.card.entityId !== 'none' && ctx.card._weatherEntityApiInstance) {
            const forecastTime = data.time[d.idx];
            const isDay = ctx.card.isDaytimeAt(forecastTime);
            name = window.mapHaConditionToMetnoSymbol
                ? window.mapHaConditionToMetnoSymbol(d.code, forecastTime, isDay)
                : d.code;
        }
        return name
            .replace(/^lightssleet/, 'lightsleet')
            .replace(/^lightssnow/, 'lightsnow')
            .replace(/^lightrainshowers$/, 'lightrainshowersday')
            .replace(/^rainshowers$/, 'rainshowersday')
            .replace(/^heavyrainshowers$/, 'heavyrainshowersday');
    };

    /**
     * Put the icon into its box, but only when it is not already there.
     *
     * The fetch is asynchronous and appends a div. Now that the element survives a
     * redraw, calling this unconditionally would stack a fresh div on every draw —
     * so the name currently rendered is recorded on the node and compared first.
     */
    const paint = (node: any, d: any, visible: boolean) => {
        if (!visible) {
            node.textContent = "";
            node.__icon = null;
            return;
        }
        const name = iconFor(d);
        if (!name || node.__icon === name) return;
        node.__icon = name;
        if (!ctx.card.getIconSVG) return;
        ctx.card.getIconSVG(name).then((svgContent: string) => {
            if (!svgContent || node.__icon !== name) return;
            node.textContent = "";
            const div = document.createElement('div');
            div.style.width = '40px';
            div.style.height = '40px';
            div.innerHTML = svgContent;
            node.appendChild(div);
        });
    };

    const iconX = (d: any) => x(d.idx) - 20;
    const iconY = (d: any) => {
        const temp = temperatureConverted[d.idx];
        return temp !== null ? yTemp(temp) - 40 : -999;
    };
    const iconVisible = (d: any) =>
        temperatureConverted[d.idx] !== null && d.idx % iconInterval === 0;

    const icons = chart.selectAll("foreignObject.weather-icon")
        .data(rows, (d: any) => d.t);
    icons.exit().remove();

    const enteredIcons = icons.enter().append("foreignObject")
        .attr("class", "weather-icon")
        .attr("x", iconX)
        .attr("y", iconY)
        .attr("width", 40)
        .attr("height", 40)
        .attr("opacity", (d: any) => iconVisible(d) ? 1 : 0);

    const allIcons = enteredIcons.merge(icons);
    // Opacity is set outright rather than transitioned: which slots carry an icon is
    // decided by index against the spacing interval, so it flips as the window
    // slides, and fading that in and out would draw the eye to bookkeeping.
    allIcons.attr("opacity", (d: any) => iconVisible(d) ? 1 : 0);
    if (ctx.animating) {
        icons.transition().duration(ANIMATION_MS)
            .ease(d3.easeCubicOut).attr("x", iconX).attr("y", iconY);
    } else {
        icons.attr("x", iconX).attr("y", iconY);
    }
    allIcons.each((d: any, i: number, nodes: any) => paint(nodes[i], d, iconVisible(d)));
    allIcons.order();
}
