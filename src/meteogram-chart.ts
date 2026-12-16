import { mapHaConditionToMetnoSymbol } from "./weather-entity";
import { type BandArgs, type ChartCtx } from "./bands/shared";
import { drawTemperatureLine } from "./bands/temperature";
import { drawCloudBand } from "./bands/cloud";
import { drawPressureLine } from "./bands/pressure";
import { drawRainBars } from "./bands/rain";
import { drawWindBand } from "./bands/wind";
import { drawWeatherIcons } from "./bands/icons";
import { drawSunStrip } from "./bands/sun-strip";

// meteogram-chart.ts
// Handles all SVG/D3 chart rendering for MeteogramCard

// Make the mapping function available globally for chart rendering
if (typeof window !== "undefined") {
  window.mapHaConditionToMetnoSymbol = mapHaConditionToMetnoSymbol;
}

export { ANIMATION_MS } from "./bands/shared";

export class MeteogramChart implements ChartCtx {
    readonly card: any;
    constructor(cardInstance: any) {
        this.card = cardInstance;
    }

    drawWeatherIcons(...a: BandArgs<typeof drawWeatherIcons>) { return drawWeatherIcons(this, ...a); }

    drawWindBand(...a: BandArgs<typeof drawWindBand>) { return drawWindBand(this, ...a); }

    drawSunStrip(...a: BandArgs<typeof drawSunStrip>) { return drawSunStrip(this, ...a); }

    drawRainBars(...a: BandArgs<typeof drawRainBars>) { return drawRainBars(this, ...a); }

    drawPressureLine(...a: BandArgs<typeof drawPressureLine>) { return drawPressureLine(this, ...a); }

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
            && !this.card._chartResized
            && !this.card._remountDraw;
    }


    drawGridOutline(chart: any) {
        chart.append("line")
            .attr("class", "line")
            .attr("x1", 0).attr("x2", this.card._chartWidth)
            .attr("y1", 0).attr("y2", 0)
            .attr("stroke", "var(--meteogram-grid-color, #e0e0e0)")
            .attr("stroke-width", 3);

        chart.append("line")
            .attr("class", "line")
            .attr("x1", 0).attr("x2", this.card._chartWidth)
            .attr("y1", this.card._chartHeight).attr("y2", this.card._chartHeight)
            .attr("stroke", "var(--meteogram-grid-color, #e0e0e0)");

        chart.append("line")
            .attr("class", "line")
            .attr("x1", this.card._chartWidth).attr("x2", this.card._chartWidth)
            .attr("y1", 0).attr("y2", this.card._chartHeight)
            .attr("stroke", "var(--meteogram-grid-color, #e0e0e0)")
            .attr("stroke-width", 3);

        chart.append("line")
            .attr("class", "line")
            .attr("x1", 0).attr("x2", 0)
            .attr("y1", 0).attr("y2" , this.card._chartHeight)
            .attr("stroke", "var(--meteogram-grid-color, #e0e0e0)")
            .attr("stroke-width", 3);
    }

    drawBottomHourLabels(svg: any, time: Date[], margin: any, x: any, windBandHeight: number, _width: number) {
        const hourLabelY = margin.top + this.card._chartHeight + windBandHeight + 15;
        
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
        
        // Draw labels
        svg.selectAll(".bottom-hour-label")
            .data(labelData)
            .enter()
            .append("text")
            .attr("class", "bottom-hour-label")
            .attr("x", (d: any) => d.xPos)
            .attr("y", hourLabelY)
            .attr("text-anchor", "middle")
            .attr("opacity", (d: any) => labelsToShow.includes(d.index) ? 1 : 0)
            .text((d: any) => d.hourStr);
    }


    drawChartGrid(svg: any, chart: any, d3: any, x: any, yTemp: any, N: number, margin: any, dayStarts: number[], tickOvershoot: number = 12) {
        // Day boundary ticks. They normally poke 12px above the top line to mark
        // midnight; with the sun strip enabled that space belongs to the strip, which
        // marks midnight itself, so the caller passes 0 and the tick stops at the line.
        const tickLength = tickOvershoot;
        svg.selectAll(".day-tic")
            .data(dayStarts)
            .enter()
            .append("line")
            .attr("class", "day-tic")
            .attr("x1", (d: number) => margin.left + x(d))
            .attr("x2", (d: number) => margin.left + x(d))
            .attr("y1", margin.top - tickLength)
            .attr("y2", this.card._chartHeight + margin.top);
        // Stroke, width and opacity come from the stylesheet, which already has a
        // `.day-tic` rule using --meteogram-grid-color. They used to be set inline here
        // as #1a237e, and an inline attribute beats the rule — so the variable existed,
        // was documented, and did nothing.


        // Always add temperature Y axis (left side)
        chart.append("g")
            .attr("class", "temperature-axis")
            .call(d3.axisLeft(yTemp)
                .tickFormat((d: any) => `${d}`));

        // Add temperature Y axis for horizontal grid lines (no numbers)
        chart.append("g")
            .attr("class", "grid")
            .call(d3.axisLeft(yTemp)
                .tickSize(-this.card._chartWidth)
                .tickFormat(() => ""));

        // Add vertical gridlines
        chart.append("g")
            .attr("class", "xgrid")
            .selectAll("line")
            .data(d3.range(N))
            .enter().append("line")
            .attr("x1", (i: number) => x(i))
            .attr("x2", (i: number) => x(i))
            .attr("y1", 0)
            .attr("y2", this.card._chartHeight)
            .attr("stroke", "currentColor")
            .attr("stroke-width", 1);
    }



     /**
     * Draw date labels at the top of the chart
     */
    public drawDateLabels(
        svg: any,
        time: Date[],
        dayStarts: number[],
        margin: { top: number; right: number; bottom: number; left: number },
        x: any,
        chartWidth: number,
        dateLabelY: number
    ) {
    if (!this.card.focussed) {
            svg.selectAll(".top-date-label")
                .data(dayStarts)
                .enter()
                .append("text")
                .attr("class", "top-date-label")
                .attr("x", (d: number, i: number) => {
                    // Ensure last label does not go outside chart area
                    const rawX = margin.left + x(d);
                    if (i === dayStarts.length - 1) {
                        // Cap to chart right edge minus a small margin
                        return Math.min(rawX, margin.left + chartWidth - 80);
                    }
                    return rawX;
                })
                .attr("y", dateLabelY)
                .attr("text-anchor", "start")
                .attr("opacity", (d: number, i: number) => {
                    // Check if there's enough space for this label
                    if (i === dayStarts.length - 1) return 1; // Always show the last day

                    const thisLabelPos = margin.left + x(d);
                    const nextLabelPos = margin.left + x(dayStarts[i + 1]);
                    const minSpaceNeeded = 100; // Minimum pixels needed between labels

                    // If not enough space between this and next label, hide this one
                    return nextLabelPos - thisLabelPos < minSpaceNeeded ? 0 : 1;
                })
                .text((d: number) => {
                    const dt = time[d];
                    // Use HA locale for date formatting
                    const haLocale = this.card.getHaLocale();
                    return dt.toLocaleDateString(haLocale, {weekday: "short", day: "2-digit", month: "short"});
                });
        }
    }



}
