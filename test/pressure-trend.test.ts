import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { WeatherAPI } from "../src/weather-api";
import { pressureRuns, bandOf } from "../src/pressure-trend";

const body = JSON.parse(readFileSync(new URL("./fixtures/metno-forecast.json", import.meta.url), "utf8")).body;
const api = new WeatherAPI(58.43, 8.82);
api.assignMeteogramDataFromRaw(body);
const d = (api as any)._forecastData;
const time: Date[] = d.time.map((t: any) => new Date(t));
// Hours covered: from this slot to the start of the one after the run (the fixture mixes hourly and 6-hourly slots).
const span = (r: { from: number; to: number }) =>
  ((r.to + 1 < time.length ? +time[r.to + 1] : 2 * +time[r.to] - +time[r.to - 1]) - +time[r.from]) / 3600e3;
const hours = (runs: ReturnType<typeof pressureRuns>) => {
  const h = [0, 0, 0, 0];
  for (const r of runs) h[r.band] += span(r);
  return h;
};

describe("pressureRuns", () => {
  it("sorts a rate into the decided bands", () => {
    expect([0.5, 0.8, 2.4, 2.5, 3.9, 4.0, -5].map(bandOf)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });

  it("covers the fixture without gaps and without slivers", () => {
    const runs = pressureRuns(time, d.pressure);
    expect(runs.length).toBeGreaterThan(1);
    for (let k = 1; k < runs.length; k++) expect(runs[k].from).toBe(runs[k - 1].to + 1);
    for (const r of runs) expect(span(r)).toBeGreaterThanOrEqual(4);
  });

  it("populates all four bands on the recorded forecast", () => {
    const h = hours(pressureRuns(time, d.pressure));
    console.log("band hours", h);
    for (const v of h) expect(v).toBeGreaterThan(0);
  });

  it("keeps a flat series steady and a short blip out", () => {
    const t = Array.from({ length: 72 }, (_, i) => new Date(Date.UTC(2026, 0, 1, i)));
    const flat = t.map(() => 1013);
    expect(pressureRuns(t, flat)).toEqual([expect.objectContaining({ band: 0, dir: 0, from: 0, to: 71 })]);
    const falling = t.map((_, i) => 1013 - i * 0.2);
    const r = pressureRuns(t, falling);
    expect(r.every((x) => x.dir === -1)).toBe(true);
  });
});
