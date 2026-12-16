import * as d3 from "../d3-lite";
import { convertWindSpeed } from "../conversions";
import { ANIMATION_MS, type ChartCtx } from "./shared";

/**
 * Draw wind band (barbs, grid, background, border)
 */
export function drawWindBand(ctx: ChartCtx, 
    svg: any,
    x: any,
    windBandHeight: number,
    margin: any,
    width: number,
    N: number,
    time: Date[],
    windSpeed: (number|null)[],
    windGust: (number|null)[],
    windDirection: (number|null)[],
    windSpeedUnit: string
) {
    const windBandYOffset = margin.top + ctx.card._chartHeight + (ctx.card._pressureBand ?? 0);
    // Select-or-append: the layer no longer clears itself, so appending a fresh
    // group each draw would stack a new copy of the whole band every time.
    // By structure, not a class: it is the layer's only child group, so no marker
    // attribute is needed and the serialised output is unchanged.
    let windBand = svg.select(":scope > g");
    if (windBand.empty()) {
        windBand = svg.append('g')
            .attr('transform', `translate(${margin.left},${windBandYOffset})`);
    } else {
        windBand.attr('transform', `translate(${margin.left},${windBandYOffset})`);
    }
    // Everything except the barb groups is still rebuilt each draw.
    windBand.selectAll(":scope > :not(g)").remove();

    // Even hour grid lines
    const twoHourIdx: number[] = [];
    for (let i = 0; i < N; i++) {
        if (time[i].getHours() % 2 === 0) twoHourIdx.push(i);
    }

    windBand.selectAll(".wind-band-grid")
        .data(twoHourIdx)
        .enter()
        .append("line")
        .attr("class", "wind-band-grid")
        .attr("x1", (i: number) => x(i))
        .attr("x2", (i: number) => x(i))
        .attr("y1", 0)
        .attr("y2", windBandHeight)
        .attr("stroke", "currentColor")
        .attr("stroke-width", 1);

    // Wind band border (outline)
    windBand.append("rect")
        .attr("class", "wind-band-outline")
        .attr("x", 0)
        .attr("y", 0)
        .attr("width", ctx.card._chartWidth)
        .attr("height", windBandHeight)
        .attr("stroke", "currentColor")
        .attr("stroke-width", 2)
        .attr("fill", "none");

    windBand.append("rect")
        .attr("class", "wind-band-bg")
        .attr("x", 0)
        .attr("y", 0)
        .attr("width", ctx.card._chartWidth)
        .attr("height", windBandHeight);

    // Day change lines in wind band
    const dayChangeIdx = [];
    for (let i = 1; i < N; i++) {
        if (time[i].getDate() !== time[i - 1].getDate()) dayChangeIdx.push(i);
    }
    windBand.selectAll(".twentyfourh-line-wind")
        .data(dayChangeIdx)
        .enter()
        .append("line")
        .attr("class", "twentyfourh-line-wind")
        .attr("x1", (i: number) => x(i))
        .attr("x2", (i: number) => x(i))
        .attr("y1", 0)
        .attr("y2", windBandHeight);

    // Detect where data transitions from hourly to 6-hourly
    // Check intervals throughout the dataset
    const intervals: number[] = [];
    for (let i = 1; i < N; i++) {
        const intervalHours = (time[i].getTime() - time[i-1].getTime()) / (1000 * 60 * 60);
        intervals.push(intervalHours);
    }
    
    // Find where transition happens (interval jumps from ~1h to 6h)
    let transitionIdx = N; // Default: no transition
    for (let i = 1; i < intervals.length; i++) {
        if (intervals[i-1] < 3 && intervals[i] >= 4) {
            transitionIdx = i;
            break;
        }
    }
    
    // Build indices for wind barbs
    const windBarbIndices: number[] = [];
    
    // For hourly section: use even hours, place barbs between them
    const highResIndices: number[] = [];
    for (let i = 0; i < Math.min(transitionIdx, N); i++) {
        if (time[i].getHours() % 2 === 0) highResIndices.push(i);
    }
    
    // For 6-hourly section: use all data points directly
    const lowResIndices: number[] = [];
    for (let i = transitionIdx; i < N; i++) {
        lowResIndices.push(i);
    }
    
    // Create wind length scale once for all barbs
    const minBarbLen = width < 400 ? 18 : 23;
    const maxBarbLen = width < 400 ? 30 : 38;
    const windLenScale = d3.scaleLinear()
        .domain([0, Math.max(15, (d3.max(windSpeed.filter((v): v is number => typeof v === 'number' && !isNaN(v))) ?? 20))])
        .range([minBarbLen, maxBarbLen]);
    
    // Now place wind barbs 
    const windBarbY = windBandHeight / 2;
    const barbs: Array<{ t: number; cx: number; speed: number;
                         gust: number | null; dir: number; len: number }> = [];
    
    // Draw high-resolution barbs (between even hours)
    for (let idx = 0; idx < highResIndices.length - 1; idx++) {
        const startIdx = highResIndices[idx];
        const endIdx = highResIndices[idx + 1];
        if (width < 400 && idx % 2 !== 0) continue;
        const centerX = (x(startIdx) + x(endIdx)) / 2;
        const dataIdx = Math.floor((startIdx + endIdx) / 2);
        const speed = windSpeed[dataIdx];
        const gust = windGust[dataIdx];
        const dir = windDirection[dataIdx];
        if (typeof speed !== 'number' || typeof dir !== 'number' || isNaN(speed) || isNaN(dir)) continue;
        
        // Convert wind speeds to knots for proper wind barb calculation
        const speedInKnots = convertWindSpeed(speed, windSpeedUnit, "kt");
        const gustInKnots = typeof gust === 'number' && !isNaN(gust) ? convertWindSpeed(gust, windSpeedUnit, "kt") : null;
        
        const barbLen = windLenScale(speed);
        barbs.push({ t: time[dataIdx] ? +time[dataIdx] : dataIdx, cx: centerX,
                     speed: speedInKnots, gust: gustInKnots, dir, len: barbLen });
    }
    
    // Draw low-resolution barbs (every other point for 6-hourly data = 12-hour intervals)
    for (let i = 0; i < lowResIndices.length; i++) {
        const dataIdx = lowResIndices[i];
        
        // For 6-hourly data, show every other point (12-hour intervals)
        // This is timezone-agnostic and adapts to when the data starts
        if (i % 2 !== 0) continue;
        
        if (width < 400 && i % 4 !== 0) continue; // On narrow screens, show every 24 hours (every 4th 6-hourly point)
        
        const speed = windSpeed[dataIdx];
        const gust = windGust[dataIdx];
        const dir = windDirection[dataIdx];
        
        if (typeof speed !== 'number' || typeof dir !== 'number' || isNaN(speed) || isNaN(dir)) continue;
        
        // Convert wind speeds to knots for proper wind barb calculation
        const speedInKnots = convertWindSpeed(speed, windSpeedUnit, "kt");
        const gustInKnots = typeof gust === 'number' && !isNaN(gust) ? convertWindSpeed(gust, windSpeedUnit, "kt") : null;
        
        const barbLen = windLenScale(speed);
        barbs.push({ t: time[dataIdx] ? +time[dataIdx] : dataIdx, cx: x(dataIdx),
                     speed: speedInKnots, gust: gustInKnots, dir, len: barbLen });
    }

    // One barb per forecast slot, keyed by time so a barb slides to its new position
    // as the window advances rather than being destroyed and rebuilt somewhere else.
    //
    // Selected by structure rather than a class: these groups are the only direct <g>
    // children of the wind band, so no marker attribute is needed and the serialised
    // output is unchanged.
    const scale = width < 400 ? 0.7 : 0.8;
    const placement = (d: any) =>
        `translate(${d.cx},${windBarbY}) rotate(${d.dir % 360}) scale(${scale})`;

    const sel = windBand.selectAll(":scope > g").data(barbs, (d: any) => d.t);
    sel.exit().remove();

    const entered = sel.enter().append("g").attr("transform", placement);
    entered.each((d: any, i: number, nodes: any) => {
        renderBarb(d3.select(nodes[i]), d.speed, d.gust, d.len);
    });

    const all = entered.merge(sel);
    // The glyph is redrawn rather than morphed: a barb is a discrete symbol, and
    // feathers growing out of each other would read as noise. Its *position* is what
    // carries the movement.
    sel.each((d: any, i: number, nodes: any) => {
        const g = d3.select(nodes[i]);
        g.selectAll("*").remove();
        renderBarb(g, d.speed, d.gust, d.len);
    });
    if (ctx.animating) {
        all.transition().duration(ANIMATION_MS)
            .ease(d3.easeCubicOut).attr("transform", placement);
    } else {
        all.attr("transform", placement);
    }
    all.order();
}

/**
 * Draw a wind barb at the given position
 */
export function drawWindBarb(
    g: any,
    x: number,
    y: number,
    speed: number,
    gust: number | null,
    dirDeg: number,
    len: number,
    scale = 0.8
) {
    const featherLong = 12;
    const featherShort = 6;
    const featherYOffset = 3;

    const barbGroup = g.append("g")
        .attr("transform", `translate(${x},${y}) rotate(${(dirDeg) % 360}) scale(${scale})`);
    renderBarb(barbGroup, speed, gust, len);
}

/**
 * The barb glyph itself, drawn into a group that is already positioned.
 *
 * Split out of drawWindBarb so the wind band can join on the positioned groups —
 * placement animates, the glyph is redrawn. drawWindBarb is kept as the one-shot
 * form it always was.
 */
export function renderBarb(barbGroup: any, speed: number, gust: number | null, len: number) {
    const featherLong = 12;
    const featherShort = 6;
    const featherYOffset = 3;
    const y0 = -len / 2, y1 = +len / 2;

    if (speed < 2) {
        barbGroup.append("circle")
            .attr("class", "wind-barb-calm")
            .attr("cx", 0)
            .attr("cy", 0)
            .attr("r", 4);
        return;
    }

    barbGroup.append("line")
        .attr("class", "wind-barb")
        .attr("x1", 0).attr("y1", y0)
        .attr("x2", 0).attr("y2", y1);

    barbGroup.append("circle")
        .attr("class", "wind-barb-dot")
        .attr("cx", 0)
        .attr("cy", y1)
        .attr("r", 4);

    let v = speed, wy = y0;
    const step = 7;
    
    // Calculate pennants (50 knots each), then full feathers (10 knots), then half feathers (5 knots)
    const n50 = Math.floor(v / 50);
    v -= n50 * 50;
    const n10 = Math.floor(v / 10);
    v -= n10 * 10;
    const n5 = Math.floor(v / 5);

    // Draw pennants (triangles) for 50 knot increments
    for (let i = 0; i < n50; i++, wy += step * 1.5) {
        const pennantHeight = 10;
        const pennantWidth = featherLong;
        barbGroup.append("polygon")
            .attr("class", "wind-barb-pennant")
            .attr("points", `0,${wy} ${pennantWidth},${wy + featherYOffset} 0,${wy + pennantHeight}`)
            .attr("fill", "currentColor")
            .attr("stroke", "currentColor")
            .attr("stroke-width", 1);
    }

    // Draw full feathers for 10 knot increments
    for (let i = 0; i < n10; i++, wy += step) {
        barbGroup.append("line")
            .attr("class", "wind-barb-feather")
            .attr("x1", 0).attr("y1", wy)
            .attr("x2", featherLong).attr("y2", wy + featherYOffset)
            .attr("stroke-width", 2);
    }

    // Draw half feathers for 5 knot increments
    for (let i = 0; i < n5; i++, wy += step) {
        barbGroup.append("line")
            .attr("class", "wind-barb-half")
            .attr("x1", 0).attr("y1", wy)
            .attr("x2", featherShort).attr("y2", wy + featherYOffset / 1.5)
            .attr("stroke-width", 2);
    }

    // Draw gust feathers on the opposite side (left side) in yellow/orange
    // Only show gusts if they are greater than sustained wind speed
    if (typeof gust === 'number' && !isNaN(gust) && gust > speed) {
        let gustWy = y0;
        let gustV = gust; // Show absolute gust speed, not difference
        const gustStep = 7;
        
        // Calculate gust pennants, feathers, and half-feathers (showing absolute gust speed)
        const gustN50 = Math.floor(gustV / 50);
        gustV -= gustN50 * 50;
        const gustN10 = Math.floor(gustV / 10);
        gustV -= gustN10 * 10;
        const gustN5 = Math.floor(gustV / 5);
        
        // Draw gust pennants on the left side for 50 knot increments
        for (let i = 0; i < gustN50; i++, gustWy += gustStep * 1.5) {
            const pennantHeight = 10;
            const pennantWidth = -featherLong; // Negative for left side
            barbGroup.append("polygon")
                .attr("class", "wind-barb-gust-pennant")
                .attr("points", `0,${gustWy} ${pennantWidth},${gustWy + featherYOffset} 0,${gustWy + pennantHeight}`)
                .attr("fill", "#FF8C00")
                .attr("stroke", "#FF8C00")
                .attr("stroke-width", 1);
        }
        
        // Draw gust feathers on the left side (negative x values)
        for (let i = 0; i < gustN10; i++, gustWy += gustStep) {
            barbGroup.append("line")
                .attr("class", "wind-barb-gust-feather")
                .attr("x1", 0).attr("y1", gustWy)
                .attr("x2", -featherLong).attr("y2", gustWy + featherYOffset)
                .attr("stroke", "#FF8C00") // Orange color for gusts
                .attr("stroke-width", 2);
        }
        
        for (let i = 0; i < gustN5; i++, gustWy += gustStep) {
            barbGroup.append("line")
                .attr("class", "wind-barb-gust-half")
                .attr("x1", 0).attr("y1", gustWy)
                .attr("x2", -featherShort).attr("y2", gustWy + featherYOffset / 1.5)
                .attr("stroke", "#FFA500") // Slightly lighter orange for half-feathers
                .attr("stroke-width", 2);
        }
    }
}
