import * as d3 from "d3";
import { trnslt } from "../translations";
import { persistentPath, type ChartCtx } from "./shared";

export function drawTemperatureLine(ctx: ChartCtx, chart: any, temperature: (number|null)[], x: any, yTemp: any, legendX?: number, legendY?: number) {

    // Create a gradient that transitions from blue (cold/below freezing) to red (warm/above freezing)
    // Use userSpaceOnUse so we can position gradient stops at exact Y coordinates
    // The layer is no longer cleared for us — the path has to survive for the
    // transition below to have anywhere to start from. Everything else in here is
    // still rebuilt each draw, so it is removed by hand until it too is converted.
    chart.selectAll(":scope > *:not(path.temp-line)").remove();

    const gradientId = `temp-gradient-${Math.random().toString(36).substr(2, 9)}`;
    
    const defs = chart.append("defs");
    
    // Get the temperature domain and calculate actual Y positions
    const tempDomain = yTemp.domain(); // [min, max] in temperature units
    const minTemp = tempDomain[0];
    const maxTemp = tempDomain[1];
    const minTempY = yTemp(minTemp); // Bottom of temperature range
    const maxTempY = yTemp(maxTemp); // Top of temperature range
    
    
    const gradient = defs.append("linearGradient")
        .attr("id", gradientId)
        .attr("gradientUnits", "userSpaceOnUse")  // Use absolute SVG coordinates
        .attr("x1", 0)
        .attr("y1", maxTempY)    // Y position of warmest temperature
        .attr("x2", 0)
        .attr("y2", minTempY);   // Y position of coldest temperature

    // Calculate the Y position of 0°C
    const freezingPoint = 0;
    const freezingYPos = yTemp(freezingPoint);
    const gradientRange = minTempY - maxTempY; // Total Y distance of gradient
    

    // Helper function to calculate offset percentage within the gradient
    const calcOffset = (yPos: number): number => {
        return ((yPos - maxTempY) / gradientRange) * 100;
    };

    // Create gradient stops
    const gradientStops: Array<{temp: number, offset: number, color: string}> = [];
    
    // If freezing point is below the visible range (all temps above freezing)
    if (minTemp > freezingPoint) {
        // Warm colors: orange at coolest (still above 0°C) to deep red at warmest
        gradientStops.push({temp: maxTemp, offset: 0, color: maxTemp >= 20 ? "#cc0000" : "#ff3300"});
        gradient.append("stop")
            .attr("offset", "0%")
            .attr("stop-color", maxTemp >= 20 ? "#cc0000" : "#ff3300");
        
        // Add 20°C transition if in range
        if (maxTemp > 20 && minTemp < 20) {
            const temp20Y = yTemp(20);
            const offset20 = calcOffset(temp20Y);
            gradientStops.push({temp: 20, offset: offset20, color: "#cc0000"});
            gradient.append("stop")
                .attr("offset", `${offset20.toFixed(1)}%`)
                .attr("stop-color", "#cc0000");
        }
        
        gradientStops.push({temp: minTemp, offset: 100, color: "#ff9933"});
        gradient.append("stop")
            .attr("offset", "100%")
            .attr("stop-color", "#ff9933");
    }
    // If freezing point is above the visible range (all temps below freezing)
    else if (maxTemp < freezingPoint) {
        // Cold colors: light blue at warmest (still below 0°C) to deep blue at coldest
        gradientStops.push({temp: maxTemp, offset: 0, color: "#66b3ff"});
        gradient.append("stop")
            .attr("offset", "0%")
            .attr("stop-color", "#66b3ff");
        
        // Add -5°C transition if in range
        if (maxTemp > -5 && minTemp < -5) {
            const tempMinus5Y = yTemp(-5);
            const offsetMinus5 = calcOffset(tempMinus5Y);
            gradientStops.push({temp: -5, offset: offsetMinus5, color: "#0066cc"});
            gradient.append("stop")
                .attr("offset", `${offsetMinus5.toFixed(1)}%`)
                .attr("stop-color", "#0066cc");
        }
        
        gradientStops.push({temp: minTemp, offset: 100, color: minTemp <= -5 ? "#003d7a" : "#0066cc"});
        gradient.append("stop")
            .attr("offset", "100%")
            .attr("stop-color", minTemp <= -5 ? "#003d7a" : "#0066cc");
    }
    // Freezing point is within the visible range - transition AT 0°C
    else {
        
        const freezingOffset = calcOffset(freezingYPos);
        
        // Warmest temperature - check if >= 20°C for deep red
        const warmestColor = maxTemp >= 20 ? "#cc0000" : "#ff3300";
        gradientStops.push({temp: maxTemp, offset: 0, color: warmestColor});
        gradient.append("stop")
            .attr("offset", "0%")
            .attr("stop-color", warmestColor);

        // Add 20°C deep red transition if in range
        if (maxTemp > 20 && 20 > freezingPoint) {
            const temp20Y = yTemp(20);
            const offset20 = calcOffset(temp20Y);
            gradientStops.push({temp: 20, offset: offset20, color: "#cc0000"});
            gradient.append("stop")
                .attr("offset", `${offset20.toFixed(1)}%`)
                .attr("stop-color", "#cc0000");
        }

        // Add 10°C orange-red transition if in range
        if (maxTemp > 10 && minTemp < 10 && 10 > freezingPoint) {
            const temp10Y = yTemp(10);
            const offset10 = calcOffset(temp10Y);
            gradientStops.push({temp: 10, offset: offset10, color: "#ff6600"});
            gradient.append("stop")
                .attr("offset", `${offset10.toFixed(1)}%`)
                .attr("stop-color", "#ff6600");
        }

        // At freezing point from above: light orange (warm side of transition)
        gradientStops.push({temp: freezingPoint, offset: freezingOffset, color: "#ff9933"});
        gradient.append("stop")
            .attr("offset", `${freezingOffset.toFixed(1)}%`)
            .attr("stop-color", "#ff9933");
        
        // At freezing point from below: light blue (cold side of transition)
        gradientStops.push({temp: freezingPoint, offset: freezingOffset, color: "#66b3ff"});
        gradient.append("stop")
            .attr("offset", `${freezingOffset.toFixed(1)}%`)
            .attr("stop-color", "#66b3ff");

        // Add -5°C deep blue transition if in range
        if (minTemp < -5 && maxTemp > -5 && -5 < freezingPoint) {
            const tempMinus5Y = yTemp(-5);
            const offsetMinus5 = calcOffset(tempMinus5Y);
            gradientStops.push({temp: -5, offset: offsetMinus5, color: "#0066cc"});
            gradient.append("stop")
                .attr("offset", `${offsetMinus5.toFixed(1)}%`)
                .attr("stop-color", "#0066cc");
        }

        // Coldest temperature - check if <= -5°C for very deep blue
        const coldestColor = minTemp <= -5 ? "#003d7a" : "#0066cc";
        gradientStops.push({temp: minTemp, offset: 100, color: coldestColor});
        gradient.append("stop")
            .attr("offset", "100%")
            .attr("stop-color", coldestColor);
    }

    ctx.card._debugLog(
        `[gradient] ${gradientId}: ${minTemp.toFixed(1)}..${maxTemp.toFixed(1)}\u00B0C, `
        + `${gradientStops.length} stops`, gradientStops);

    const line = d3.line<number | null>()
        .defined((d: number | null) => d !== null)
        .x((_: number | null, i: number) => x(i))
        .y((_: number | null, i: number) => temperature[i] !== null ? yTemp(temperature[i]) : 0)
        .curve(d3.curveMonotoneX);

    
    // Check if user has set a custom color that would override the gradient
    const tempLineColorVar = getComputedStyle(ctx.card).getPropertyValue('--meteogram-temp-line-color');
    const hasCustomColor = tempLineColorVar && tempLineColorVar.trim();
    
    if (hasCustomColor) {
        ctx.card._debugLog(`⚠️ CSS variable --meteogram-temp-line-color is set to "${tempLineColorVar.trim()}" - using custom color instead of gradient`);
    }
    
    // One persistent element, so d3 interpolates from wherever the line currently
    // is straight out of the DOM.
    const tempPath = persistentPath(ctx, chart, "temp-line", line(temperature) ?? "");
    tempPath.datum(temperature);
    
    // Apply either custom color or gradient
    if (hasCustomColor) {
        tempPath.style("stroke", tempLineColorVar.trim());
    } else {
        tempPath.attr("stroke", `url(#${gradientId})`);
    }

    // Verify the gradient was added to the DOM
    const gradientElement = chart.select(`#${gradientId}`);
    if (gradientElement.empty()) {
        ctx.card._debugLog(`⚠️ WARNING: Gradient element #${gradientId} not found in DOM!`);
    } else {
        const stops = gradientElement.selectAll('stop');
    }

        // Always draw axis label (if not in focussed mode)
        if (!ctx.card.focussed && ctx.card.displayMode !== "core") {
            chart.append("text")
                .attr("class", "axis-label")
                .attr("text-anchor", "middle")
                .attr("transform", `translate(${-ctx.card._margin.left + 20},${yTemp.range()[0] / 2}) rotate(-90)`)
                .text(trnslt(ctx.card.hass, "ui.card.meteogram.attributes.temperature", "Temperature") + " (" + ctx.card._tempUnit + ")");
        }

        // Draw colored top legend if coordinates are provided
        if (legendX !== undefined && legendY !== undefined) {
            chart.append("text")
                .attr("class", "legend legend-temp")
                .attr("x", legendX)
                .attr("y", legendY)
                .attr("text-anchor", "start")
                .text(trnslt(ctx.card.hass, "ui.card.meteogram.attributes.temperature", "Temperature") + " (" + ctx.card._tempUnit + ")");
        }
        

}
