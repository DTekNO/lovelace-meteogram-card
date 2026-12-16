import * as d3 from "../d3-lite";
import { ANIMATION_MS, type ChartCtx } from "./shared";

/** Icon size and the gap its bottom keeps above the curve. */
const ICON = 40;
/** Most an icon is lifted to clear a slope beside its slot. */
const MAX_LIFT = 14;

/**
 * Where each icon goes and which are shown. One function, so the icons and the value
 * labels (which avoid them) agree on the boxes.
 *
 * Phase 5.3: the icon sits on the curve, but its height follows the curve's slope. The
 * old fixed 40 px offset put the icon's corner into the line on a steep climb and into
 * a peak; now the bottom edge clears the highest point of the curve under the icon's
 * width, capped at MAX_LIFT.
 */
export function iconLayout(ctx: ChartCtx, temps: (number | null)[], x: any, yTemp: any, N: number) {
    // If denseWeatherIcons is true, show all icons (interval 1)
    // Otherwise, space icons so they don't overlap (e.g., 44px per icon)
    const minIconSpacing = 44; // px, icon is 40px wide
    const chartWidth = ctx.card._chartWidth || 400;
    const maxIcons = Math.floor(chartWidth / minIconSpacing);
    // The spacing that keeps icons from touching. Dense mode shows every slot anyway;
    // `sparse` marks the ones that would remain without it, which value labels respect.
    const spacedInterval = Math.max(1, Math.ceil(N / maxIcons));
    const iconInterval = ctx.card.denseWeatherIcons ? 1 : spacedInterval;

    const px: number[] = [];
    const py: (number | null)[] = [];
    for (let i = 0; i < N; i++) {
        px.push(x(i));
        py.push(temps[i] === null || temps[i] === undefined ? null : yTemp(temps[i]));
    }
    /** Curve height at screen x, by straight lines between slots; null outside the data. */
    const yAt = (sx: number): number | null => {
        for (let i = 0; i + 1 < N; i++) {
            if (sx >= px[i] && sx <= px[i + 1] && py[i] !== null && py[i + 1] !== null) {
                const f = px[i + 1] === px[i] ? 0 : (sx - px[i]) / (px[i + 1] - px[i]);
                return (py[i] as number) + ((py[i + 1] as number) - (py[i] as number)) * f;
            }
        }
        return null;
    };
    const visible: boolean[] = [];
    const sparse: boolean[] = [];
    const boxes: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < N; i++) {
        visible.push(py[i] !== null && i % iconInterval === 0);
        sparse.push(py[i] !== null && i % spacedInterval === 0);
        if (py[i] === null) { boxes.push({ x: px[i] - ICON / 2, y: -999 }); continue; }
        let top = py[i] as number;
        for (const dx of [-20, -10, 10, 20]) {
            const v = yAt(px[i] + dx);
            if (v !== null && v < top) top = v;
        }
        const lift = Math.min(MAX_LIFT, (py[i] as number) - top);
        boxes.push({ x: px[i] - ICON / 2, y: (py[i] as number) - ICON - lift });
    }
    return { visible, sparse, boxes };
}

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
    const { visible, boxes } = iconLayout(ctx, temperatureConverted, x, yTemp, N);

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

    const iconX = (d: any) => boxes[d.idx]?.x ?? -999;
    const iconY = (d: any) => boxes[d.idx]?.y ?? -999;
    const iconVisible = (d: any) => visible[d.idx];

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
