import { ANIMATION_MS, type ChartCtx } from "./shared";

/**
 * The four border lines. They persist across redraws and are only moved, so a resize or
 * a change of plot height does not rebuild them. Top and right/left are heavier than
 * the bottom, as they always were.
 */
export function drawGridOutline(ctx: ChartCtx, chart: any) {
    const w = ctx.card._chartWidth;
    const h = ctx.card._chartHeight;
    // [x1, x2, y1, y2, stroke-width]
    const edges: Array<[number, number, number, number, number | null]> = [
        [0, w, 0, 0, 3],
        [0, w, h, h, null],
        [w, w, 0, h, 3],
        [0, 0, 0, h, 3],
    ];
    const sel = chart.selectAll("line.line").data(edges);
    const entering = sel.enter().append("line").attr("class", "line");
    const all = entering.merge(sel);
    all.attr("x1", (e: any) => e[0]).attr("x2", (e: any) => e[1])
        .attr("y1", (e: any) => e[2]).attr("y2", (e: any) => e[3])
        .attr("stroke", "var(--meteogram-grid-color, #e0e0e0)")
        .attr("stroke-width", (e: any) => e[4]);
    // The bottom edge has the default width; an attribute left at null is removed.
}

export function drawBottomHourLabels(ctx: ChartCtx, svg: any, time: Date[], margin: any, x: any, windBandHeight: number, _width: number) {
    const hourLabelY = margin.top + ctx.card._chartHeight + windBandHeight + 15;
    
    // Detect transition from hourly to 6-hourly data
    let transitionIdx = time.length;
    for (let i = 1; i < time.length - 1; i++) {
        const interval1 = (time[i].getTime() - time[i - 1].getTime()) / (1000 * 60 * 60);
        const interval2 = (time[i + 1].getTime() - time[i].getTime()) / (1000 * 60 * 60);
        
        if (interval1 <= 1.5 && interval2 > 3) {
            transitionIdx = i + 1;
            break;
        }
    }
    
    // Create a temporary text element to measure label widths
    const tempText = svg.append("text")
        .attr("class", "bottom-hour-label")
        .style("visibility", "hidden");
    
    // Format all hour strings and measure their widths
    const labelData = time.map((d: Date, i: number) => {
        const hourStr = d.getHours().toString().padStart(2, '0');
        tempText.text(hourStr);
        const bbox = (tempText.node() as SVGTextElement).getBBox();
        
        return {
            index: i,
            hour: d.getHours(),
            hourStr: hourStr,
            // The join key. It lives in the datum because the key function also runs on
            // the previous draw's data, where an index would point into the wrong series.
            t: d.getTime(),
            xPos: margin.left + x(i),
            width: bbox.width,
            isHighRes: i < transitionIdx
        };
    });
    
    tempText.remove();
    
    const avgLabelWidth = labelData.reduce((sum, d) => sum + d.width, 0) / labelData.length;
    const minSpacing = avgLabelWidth + 8;
    
    // Separate high-res and low-res sections
    const highResLabels = labelData.filter(d => d.isHighRes);
    const lowResLabels = labelData.filter(d => !d.isHighRes);
    
    const labelsToShow: number[] = [];
    
    // Strategy: Start from low-res section (establish pattern at day boundaries),
    // then work backwards into high-res section with compatible interval
    
    let patternHours: number[] = [];
    
    // Low-res section: establish pattern using consistent data point intervals
    if (lowResLabels.length > 0) {
        // Find labels at or near day boundaries (hour 0 or close to it) to use as starting point
        const dayBoundaries = lowResLabels.filter(d => {
            const distToMidnight = Math.min(Math.abs(d.hour - 0), Math.abs(d.hour - 24));
            return distToMidnight <= 1; // Strict midnight check
        });
        
        // Determine starting index: prefer midnight, otherwise use first point
        let startIdx = 0;
        let anchorHour = lowResLabels[0].hour;
        
        if (dayBoundaries.length > 0) {
            // Find the index in lowResLabels array
            startIdx = lowResLabels.findIndex(d => d.index === dayBoundaries[0].index);
            anchorHour = dayBoundaries[0].hour;
        }
        
        // Try different step sizes: every 2nd point (12h for 6h data), every 4th point (24h for 6h data)
        const stepSizes = [2, 4];
        let selectedPattern: typeof lowResLabels = [];
        let selectedStep = 2;
        
        for (const step of stepSizes) {
            const pattern: typeof lowResLabels = [];
            
            // Select every Nth point starting from startIdx
            for (let i = startIdx; i < lowResLabels.length; i += step) {
                pattern.push(lowResLabels[i]);
            }
            
            if (pattern.length < 1) continue;
            
            // Verify spacing
            let spacingOk = true;
            if (pattern.length >= 2) {
                for (let i = 1; i < pattern.length; i++) {
                    const spacing = pattern[i].xPos - pattern[i - 1].xPos;
                    if (spacing < minSpacing) {
                        spacingOk = false;
                        break;
                    }
                }
            }
            
            if (spacingOk) {
                selectedPattern = pattern;
                selectedStep = step;
                break;
            }
        }
        
        if (selectedPattern.length > 0) {
            selectedPattern.forEach(d => labelsToShow.push(d.index));
            // Establish the hour pattern for high-res section
            // Step 2 = 12h intervals, step 4 = 24h intervals (assuming 6h low-res data)
            if (selectedStep === 2) {
                patternHours = [anchorHour, (anchorHour + 12) % 24];
            } else {
                patternHours = [anchorHour];
            }
        } else {
            // Fallback: show only at day boundaries or first point
            if (dayBoundaries.length > 0) {
                dayBoundaries.forEach(d => labelsToShow.push(d.index));
                patternHours = [dayBoundaries[0].hour];
            } else {
                labelsToShow.push(lowResLabels[0].index);
                patternHours = [lowResLabels[0].hour];
            }
        }
    }
    
    // Fallback: if no pattern established yet (no low-res data), establish from high-res data
    if (patternHours.length === 0 && highResLabels.length > 0) {
        // Find labels at or near day boundaries in high-res data
        const dayBoundaries = highResLabels.filter(d => {
            const distToMidnight = Math.min(Math.abs(d.hour - 0), Math.abs(d.hour - 24));
            return distToMidnight <= 1; // Strict boundary check for hourly data
        });
        
        if (dayBoundaries.length > 0) {
            // Use midnight as anchor
            const anchorHour = dayBoundaries[0].hour;
            
            // Try progressive intervals: 2h, 3h, 4h, 6h, 12h
            const testIntervals = [2, 3, 4, 6, 12];
            let foundPattern = false;
            
            for (const interval of testIntervals) {
                const candidates = highResLabels.filter(d => {
                    const hourDiff = (d.hour - anchorHour + 24) % 24;
                    return hourDiff % interval === 0;
                });
                
                if (candidates.length < 2) continue;
                
                // Check spacing
                let hasEnoughSpace = true;
                for (let i = 1; i < candidates.length; i++) {
                    const spacing = candidates[i].xPos - candidates[i - 1].xPos;
                    if (spacing < minSpacing) {
                        hasEnoughSpace = false;
                        break;
                    }
                }
                
                if (hasEnoughSpace) {
                    candidates.forEach(d => labelsToShow.push(d.index));
                    patternHours = [anchorHour]; // Pattern established
                    foundPattern = true;
                    break;
                }
            }
            
            if (!foundPattern) {
                // Last resort: show only day boundaries
                dayBoundaries.forEach(d => labelsToShow.push(d.index));
                patternHours = [anchorHour];
            }
        } else {
            // No day boundaries found, use evenly spaced labels
            const totalLabels = highResLabels.length;
            let step = 1;
            
            // Calculate step to ensure minimum spacing
            while (step < totalLabels) {
                const testIndices = [];
                for (let i = 0; i < totalLabels; i += step) {
                    testIndices.push(i);
                }
                
                if (testIndices.length < 2) break;
                
                let hasEnoughSpace = true;
                for (let i = 1; i < testIndices.length; i++) {
                    const spacing = highResLabels[testIndices[i]].xPos - highResLabels[testIndices[i - 1]].xPos;
                    if (spacing < minSpacing) {
                        hasEnoughSpace = false;
                        break;
                    }
                }
                
                if (hasEnoughSpace) {
                    testIndices.forEach(i => labelsToShow.push(highResLabels[i].index));
                    patternHours = [highResLabels[0].hour]; // Use first hour as pattern
                    break;
                }
                
                step++;
            }
            
            // Ultimate fallback: show first and last
            if (labelsToShow.length === 0) {
                labelsToShow.push(highResLabels[0].index);
                if (highResLabels.length > 1) {
                    labelsToShow.push(highResLabels[highResLabels.length - 1].index);
                }
                patternHours = [highResLabels[0].hour];
            }
        }
    }
    
    // High-res section: match the pattern established in low-res (only if pattern came from low-res data)
    if (highResLabels.length > 0 && patternHours.length > 0 && lowResLabels.length > 0) {
        // Get x positions of already-selected labels (from low-res section)
        const existingLabelPositions = labelsToShow.map(idx => labelData[idx].xPos);
        
        // Try 2-hour intervals that align with the low-res pattern
        const anchorHour = patternHours[0];
        
        // Test different intervals (2h, 3h, 4h) that maintain alignment
        const intervals = [2, 3, 4];
        let selectedHighRes: typeof highResLabels = [];
        
        for (const interval of intervals) {
            // Filter to hours that match: anchorHour + N * interval (mod 24)
            let candidates = highResLabels.filter(d => {
                const hourDiff = (d.hour - anchorHour + 24) % 24;
                return hourDiff % interval === 0;
            });
            
            // Filter out candidates too close to existing labels (from low-res section)
            candidates = candidates.filter(d => {
                for (const existingPos of existingLabelPositions) {
                    if (Math.abs(d.xPos - existingPos) < minSpacing) {
                        return false;
                    }
                }
                return true;
            });
            
            if (candidates.length < 2) continue;
            
            // Check spacing between candidates themselves
            let hasEnoughSpace = true;
            for (let i = 1; i < candidates.length; i++) {
                const spacing = candidates[i].xPos - candidates[i - 1].xPos;
                if (spacing < minSpacing) {
                    hasEnoughSpace = false;
                    break;
                }
            }
            
            if (hasEnoughSpace) {
                selectedHighRes = candidates;
                break;
            }
        }
        
        if (selectedHighRes.length > 0) {
            selectedHighRes.forEach(d => labelsToShow.push(d.index));
        } else {
            // Fallback: show first high-res label if not too close to existing labels
            let addedFirst = false;
            for (const existingPos of existingLabelPositions) {
                if (Math.abs(highResLabels[0].xPos - existingPos) < minSpacing) {
                    addedFirst = true;
                    break;
                }
            }
            if (!addedFirst) {
                labelsToShow.push(highResLabels[0].index);
            }
            
            // Try to add last high-res label if spacing allows
            if (highResLabels.length > 1) {
                let canAddLast = true;
                for (const existingPos of existingLabelPositions) {
                    if (Math.abs(highResLabels[highResLabels.length - 1].xPos - existingPos) < minSpacing) {
                        canAddLast = false;
                        break;
                    }
                }
                if (canAddLast) {
                    labelsToShow.push(highResLabels[highResLabels.length - 1].index);
                }
            }
        }
    }
    
    // Keyed by forecast time so a label follows its hour when the window slides.
    const sel = svg.selectAll("text.bottom-hour-label")
        .data(labelData, (d: any) => d.t);
    sel.exit().remove();
    const xOf = (d: any) => d.xPos;
    const opacityOf = (d: any) => labelsToShow.includes(d.index) ? 1 : 0;
    const entering = sel.enter().append("text")
        .attr("class", "bottom-hour-label")
        .attr("x", xOf).attr("y", hourLabelY)
        .attr("text-anchor", "middle")
        .attr("opacity", opacityOf);
    const all = entering.merge(sel);
    all.text((d: any) => d.hourStr);
    moveLabels(ctx, sel, xOf, opacityOf, hourLabelY);
    all.order();
}

/**
 * Labels that were already on the chart move to their new place when this draw animates
 * and snap otherwise. Entering ones were placed when they were appended.
 */
function moveLabels(ctx: ChartCtx, existing: any, x: (d: any, i: number) => number, opacity: (d: any, i: number) => number, y: number) {
    existing.attr("y", y);
    if (ctx.animating) {
        existing.transition().duration(ANIMATION_MS).attr("x", x).attr("opacity", opacity);
    } else {
        existing.attr("x", x).attr("opacity", opacity);
    }
}

export function drawChartGrid(ctx: ChartCtx, svg: any, chart: any, d3: any, x: any, yTemp: any, N: number, margin: any, dayStarts: number[], tickOvershoot: number = 12) {
    // Day boundary ticks. They normally poke 12px above the top line to mark
    // midnight; with the sun strip enabled that space belongs to the strip, which
    // marks midnight itself, so the caller passes 0 and the tick stops at the line.
    const tickLength = tickOvershoot;
    const tickX = (d: number) => margin.left + x(d);
    const tics = svg.selectAll("line.day-tic").data(dayStarts);
    tics.exit().remove();
    tics.enter().append("line").attr("class", "day-tic")
        .attr("x1", tickX).attr("x2", tickX)
        .attr("y1", margin.top - tickLength)
        .attr("y2", ctx.card._chartHeight + margin.top);
    tics.attr("x1", tickX).attr("x2", tickX)
        .attr("y1", margin.top - tickLength)
        .attr("y2", ctx.card._chartHeight + margin.top);
    // Stroke, width and opacity come from the stylesheet, which already has a
    // `.day-tic` rule using --meteogram-grid-color. They used to be set inline here
    // as #1a237e, and an inline attribute beats the rule — so the variable existed,
    // was documented, and did nothing.

    // The groups below persist; calling an axis again updates its ticks in place.
    const group = (cls: string) => {
        const g = chart.select(`:scope > g.${cls}`);
        return g.empty() ? chart.append("g").attr("class", cls) : g;
    };

    // Always add temperature Y axis (left side)
    group("temperature-axis")
        .call(d3.axisLeft(yTemp)
            .tickFormat((d: any) => `${d}`));

    // Temperature Y axis for horizontal grid lines (no numbers)
    group("grid")
        .call(d3.axisLeft(yTemp)
            .tickSize(-ctx.card._chartWidth)
            .tickFormat(() => ""));

    // Vertical gridlines
    const cols = group("xgrid").selectAll("line").data(d3.range(N));
    cols.exit().remove();
    cols.enter().append("line")
        .attr("x1", (i: number) => x(i)).attr("x2", (i: number) => x(i))
        .attr("y1", 0).attr("y2", ctx.card._chartHeight)
        .attr("stroke", "currentColor")
        .attr("stroke-width", 1);
    cols.attr("x1", (i: number) => x(i)).attr("x2", (i: number) => x(i))
        .attr("y2", ctx.card._chartHeight);
}

 /**
 * Draw date labels at the top of the chart
 */
export function drawDateLabels(ctx: ChartCtx, 
    svg: any,
    time: Date[],
    dayStarts: number[],
    margin: { top: number; right: number; bottom: number; left: number },
    x: any,
    chartWidth: number,
    dateLabelY: number
) {
    // Keyed by the day's timestamp; focussed mode has no date row, which is an empty join.
    // The key is carried in the datum: the key function also runs on the previous draw's
    // data, where an index into this draw's `time` would be wrong or out of range.
    const rows = ctx.card.focussed ? [] : dayStarts.map((d, i) => ({ d, i, t: time[d].getTime() }));
    type Row = { d: number; i: number; t: number };
    const xOf = (r: Row) => {
        const rawX = margin.left + x(r.d);
        // Ensure the last label does not go outside the chart area
        return r.i === dayStarts.length - 1 ? Math.min(rawX, margin.left + chartWidth - 80) : rawX;
    };
    // A label is shown when at least 100px lie between it and the one shown before it;
    // the last day is always shown (it is also pulled in from the edge above), so earlier
    // labels that would collide with it give way. Over a long span this thins the row to
    // every other or every third day instead of leaving only the first and last.
    const shown = new Set<number>();
    {
        let lastX = -Infinity;
        const lastRow = rows.length - 1;
        const lastXPos = lastRow >= 0 ? xOf(rows[lastRow]) : 0;
        rows.forEach((r, k) => {
            if (k === lastRow) return;
            const px = margin.left + x(r.d);
            if (px - lastX >= 100 && lastXPos - px >= 100) { shown.add(r.i); lastX = px; }
        });
        if (lastRow >= 0) shown.add(rows[lastRow].i);
    }
    const opacityOf = (r: Row) => (shown.has(r.i) ? 1 : 0);
    const sel = svg.selectAll("text.top-date-label").data(rows, (r: Row) => r.t);
    sel.exit().remove();
    const entering = sel.enter().append("text")
        .attr("class", "top-date-label")
        .attr("x", xOf)
        .attr("y", dateLabelY)
        .attr("text-anchor", "start")
        .attr("opacity", opacityOf);
    const all = entering.merge(sel);
    // Use HA locale for date formatting
    const haLocale = ctx.card.getHaLocale();
    all.text((r: Row) => new Date(r.t).toLocaleDateString(haLocale, {weekday: "short", day: "2-digit", month: "short"}));
    sel.attr("y", dateLabelY);
    if (ctx.animating) {
        sel.transition().duration(ANIMATION_MS).attr("x", xOf).attr("opacity", opacityOf);
    } else {
        sel.attr("x", xOf).attr("opacity", opacityOf);
    }
    all.order();
}
