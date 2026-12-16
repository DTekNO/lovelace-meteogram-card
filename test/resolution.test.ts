import { describe, expect, it } from "vitest";
import { aggregate, meanDirection, mostSevere, stepHoursFor, symbolSeverity, timeScale } from "../src/resolution";
import type { ForecastData } from "../src/weather-api";

const T0 = Date.UTC(2026, 0, 1, 0, 0);
const H = 3600_000;
function series(hours: number[], f: (i: number) => Partial<Record<keyof ForecastData, any>> = () => ({})): ForecastData {
  const n = hours.length;
  const col = (k: string, d: any) => hours.map((_, i) => (k in f(i) ? (f(i) as any)[k] : d));
  return {
    time: hours.map((h) => new Date(T0 + h * H)),
    temperature: col("temperature", 10), rain: col("rain", 0), rainMin: col("rainMin", null), rainMax: col("rainMax", null),
    cloudCover: col("cloudCover", 50), windSpeed: col("windSpeed", 5), windGust: col("windGust", 8),
    windDirection: col("windDirection", 90), symbolCode: col("symbolCode", "cloudy"), pressure: col("pressure", 1000),
  } as ForecastData;
}

describe("stepHoursFor", () => {
  it("follows the span", () => {
    expect([24, 72, 73, 168, 169, 240].map((h) => stepHoursFor(h))).toEqual([1, 1, 3, 3, 6, 6]);
  });
  it("honours an explicit setting", () => {
    expect(stepHoursFor(24, "6h")).toBe(6);
    expect(stepHoursFor(240, "hourly")).toBe(1);
  });
});

describe("aggregate", () => {
  const hours = Array.from({ length: 13 }, (_, i) => i); // 00..12
  it("leaves hourly data untouched", () => {
    const d = series(hours);
    expect(aggregate(d, 1)).toBe(d);
  });
  it("sums rain, averages temperature, takes the gust maximum", () => {
    const d = series(hours, (i) => ({ rain: 1, temperature: i, windGust: i }));
    const a = aggregate(d, 6);
    expect(a.time.map((t) => (+t - T0) / H)).toEqual([0, 6, 12]);
    expect(a.rain).toEqual([6, 6, 1]);
    expect(a.temperature[0]).toBeCloseTo(2.5);
    expect(a.windGust).toEqual([5, 11, 12]);
  });
  it("counts a 6 h slot from met.no for six hours of rain", () => {
    const d = series([0, 1, 2, 3, 4, 5, 6, 12, 18], (i) => ({ rain: i >= 7 ? 0.5 : 1 })); // 0.5 = mm per hour
    const a = aggregate(d, 6);
    expect(a.rain[0]).toBe(6);
    expect(a.rain[1]).toBe(6); // the slot at 06 lasts six hours at 1 mm/h
  });
  it("keeps the range only when every part has one", () => {
    const d = series([0, 1, 2], (i) => ({ rain: 1, rainMin: 0.5, rainMax: i === 2 ? null : 2 }));
    const a = aggregate(d, 3);
    expect(a.rainMax).toEqual([null]);
    expect(a.rainMin).toEqual([1.5]);
    const e = series([0, 1, 2], () => ({ rain: 1, rainMin: 0.5, rainMax: 2 }));
    expect(aggregate(e, 3).rainMax).toEqual([6]);
  });
  it("picks the most severe symbol", () => {
    const d = series([0, 1, 2], (i) => ({ symbolCode: ["clearsky_day", "heavyrainandthunder_day", "rain"][i] }));
    expect(aggregate(d, 3).symbolCode).toEqual(["heavyrainandthunder_day"]);
  });
  it("passes slots already as coarse as the step through", () => {
    const d = series([0, 6, 12, 18]);
    expect(aggregate(d, 6).time).toHaveLength(4);
  });
  it("skips missing values instead of treating them as zero", () => {
    const d = series([0, 1, 2], (i) => ({ temperature: i === 1 ? null : 10 + i * 10 }));
    expect(aggregate(d, 3).temperature).toEqual([20]);
  });
});

describe("wind and symbols", () => {
  it("averages directions as vectors across north", () => {
    expect(meanDirection([350, 10], [5, 5])).toBeCloseTo(0, 5);
    expect(meanDirection([90, 270], [5, 5])).not.toBeNull();
  });
  it("ranks thunder and heavy precipitation above plain rain", () => {
    expect(symbolSeverity("heavyrain")).toBeGreaterThan(symbolSeverity("rain"));
    expect(symbolSeverity("lightrainandthunder")).toBeGreaterThan(symbolSeverity("heavysnow"));
    expect(symbolSeverity("rain_day")).toBe(symbolSeverity("rain_night"));
    expect(mostSevere(["", ""])).toBe("");
  });
});

describe("timeScale", () => {
  it("is the plain linear scale for even slots", () => {
    const x = timeScale(series([0, 1, 2, 3, 4]).time, 400);
    expect([0, 1, 4].map(x)).toEqual([0, 100, 400]);
  });
  it("places uneven slots by their time", () => {
    const x = timeScale(series([0, 1, 2, 8, 14]).time, 140);
    expect([0, 1, 2, 3, 4].map(x)).toEqual([0, 10, 20, 80, 140]);
    expect(x(2.5)).toBeCloseTo(50);
  });
  it("copes with fewer than two slots", () => {
    expect(timeScale(series([0]).time, 100)(0)).toBe(0);
  });
});
