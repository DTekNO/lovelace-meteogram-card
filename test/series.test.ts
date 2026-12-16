import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { WeatherAPI, pruneOptionalSeries } from "../src/weather-api";

const body = JSON.parse(readFileSync(new URL("./fixtures/metno-forecast.json", import.meta.url), "utf8")).body;

function parsed() {
  const api = new WeatherAPI(58.43, 8.82);
  api.assignMeteogramDataFromRaw(body);
  return (api as any)._forecastData;
}

describe("longer-interval series (parser only)", () => {
  it("are parallel to time and carry the 6 h / 12 h values from the same response", () => {
    const d = parsed();
    const n = d.time.length;
    for (const k of ["rain6h", "tempMax6h", "tempMin6h", "symbolCode6h", "symbolCode12h"]) {
      expect(d[k]).toHaveLength(n);
    }
    expect(d.symbolCode6h.some((s: string) => s !== "")).toBe(true);
    expect(d.symbolCode12h.some((s: string) => s !== "")).toBe(true);
    expect(d.rain6h.some((v: number | null) => typeof v === "number")).toBe(true);
    expect(d.tempMax6h.some((v: number | null) => typeof v === "number")).toBe(true);
  });

  it("leave the hourly series exactly as before", () => {
    const d = parsed();
    expect(d.rain).toHaveLength(d.time.length);
    expect(d.symbolCode).toHaveLength(d.time.length);
  });

  it("are dropped, not fatal, when a cache entry carries them damaged", () => {
    const d = parsed();
    d.rain6h = d.rain6h.slice(1);
    d.symbolCode12h = "x";
    pruneOptionalSeries(d);
    expect(d.rain6h).toBeUndefined();
    expect(d.symbolCode12h).toBeUndefined();
    expect(d.tempMax6h).toHaveLength(d.time.length);
  });

  it("are simply absent in an entry written by an older build", () => {
    const d = parsed();
    for (const k of ["rain6h", "tempMax6h", "tempMin6h", "symbolCode6h", "symbolCode12h"]) delete d[k];
    expect(() => pruneOptionalSeries(d)).not.toThrow();
  });
});
