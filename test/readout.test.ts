import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { compassPoint, conditionText, describeSlot, indexOfTime, readoutLines, slotAtX, slotTimeText, stepIndex } from "../src/readout";
import type { MeteogramData } from "../src/types";

const t = (_k: string, en: string) => en;
const clock = (d: Date) => d.toISOString().slice(11, 16);
const units = { temperature: "°C", pressure: "hPa", windSpeed: "m/s", precipitation: "mm" };
const opts = { units, t, clock };

/** Real fixture: hourly first, six-hourly later. */
const series = JSON.parse(readFileSync(new URL("./fixtures/metno-forecast.json", import.meta.url), "utf8"))
  .body.properties.timeseries as any[];
const times = series.map((s) => new Date(s.time));

function dataFromFixture(): MeteogramData {
  const g = (s: any) => s.data.instant.details;
  return {
    time: times,
    temperature: series.map((s) => g(s).air_temperature ?? null),
    rain: series.map((s) => s.data.next_1_hours?.details?.precipitation_amount ?? s.data.next_6_hours?.details?.precipitation_amount ?? null),
    rainMin: series.map((s) => s.data.next_1_hours?.details?.precipitation_amount_min ?? null),
    rainMax: series.map((s) => s.data.next_1_hours?.details?.precipitation_amount_max ?? null),
    cloudCover: series.map((s) => g(s).cloud_area_fraction ?? null),
    windSpeed: series.map((s) => g(s).wind_speed ?? null),
    windDirection: series.map((s) => g(s).wind_from_direction ?? null),
    windGust: series.map((s) => g(s).wind_speed_of_gust ?? null),
    symbolCode: series.map((s) => s.data.next_1_hours?.summary?.symbol_code ?? s.data.next_6_hours?.summary?.symbol_code ?? ""),
    pressure: series.map((s) => g(s).air_pressure_at_sea_level ?? null),
  };
}

describe("slotAtX", () => {
  const xs = times.map((_, i) => i * 10);
  it("picks the nearest slot and reports a one-hour span for hourly data", () => {
    const s = slotAtX(24, xs, times)!;
    expect(s.index).toBe(2);
    expect(s.spanHours).toBe(1);
  });
  it("clamps outside the plot", () => {
    expect(slotAtX(-50, xs, times)!.index).toBe(0);
    expect(slotAtX(1e9, xs, times)!.index).toBe(xs.length - 1);
  });
  it("reports six hours for a six-hourly slot", () => {
    const i = times.findIndex((_, k) => k > 0 && +times[k] - +times[k - 1] === 6 * 3600_000);
    expect(i).toBeGreaterThan(0);
    const s = slotAtX(xs[i], xs, times)!;
    expect(s.spanHours).toBe(6);
    expect(slotTimeText(s, { clock })).toMatch(/^\d\d:\d\d–\d\d:\d\d$/);
  });
  it("returns null for empty input or NaN", () => {
    expect(slotAtX(1, [], [])).toBeNull();
    expect(slotAtX(NaN, xs, times)).toBeNull();
  });
});

describe("compassPoint", () => {
  it("maps bearings", () => {
    expect(compassPoint(0)).toBe("N");
    expect(compassPoint(359)).toBe("N");
    expect(compassPoint(90)).toBe("E");
    expect(compassPoint(225)).toBe("SW");
    expect(compassPoint(-90)).toBe("W");
  });
});

describe("conditionText", () => {
  it("reads met.no symbol codes", () => {
    expect(conditionText("partlycloudy_day", t)).toBe("Partly cloudy");
    expect(conditionText("lightrainshowersandthunder_night", t)).toBe("Light rain showers and thunder");
    expect(conditionText("", t)).toBe("");
  });
  it("falls back to a readable form for unknown conditions", () => {
    expect(conditionText("foo-bar", t)).toBe("Foo bar");
  });
});

describe("describeSlot", () => {
  const data = dataFromFixture();
  const keys = (i: number, d = data) => describeSlot(d, { index: i, t: d.time[i], spanHours: 1 }, opts).map((r) => r.key);

  it("describes a full hourly slot in order", () => {
    const rows = describeSlot(data, slotAtX(0, [0, 10], times)!, opts);
    expect(rows[0].key).toBe("time");
    expect(rows.map((r) => r.key)).toEqual(
      expect.arrayContaining(["temperature", "wind", "cloud", "pressure"]));
    const wind = rows.find((r) => r.key === "wind")!.value;
    expect(wind).toMatch(/m\/s.*from [NSEW]+ \(\d+°\)/);
  });
  it("shows the rain range only when there is one", () => {
    const d: MeteogramData = { ...data, rain: [1, 0, 0], rainMin: [0.5, null, null], rainMax: [2, null, null],
      time: times.slice(0, 3), temperature: [1, 1, 1], cloudCover: [], windSpeed: [], windDirection: [], windGust: [], symbolCode: [], pressure: [] };
    expect(describeSlot(d, { index: 0, t: d.time[0], spanHours: 1 }, opts).find((r) => r.key === "precipitation")!.value)
      .toBe("1 mm/h (0.5–2 mm/h)");
    d.rainMin = [null, null, null];
    expect(describeSlot(d, { index: 0, t: d.time[0], spanHours: 1 }, opts).find((r) => r.key === "precipitation")!.value)
      .toBe("1 mm/h");
    // A folded slot says what it adds up to.
    expect(describeSlot(d, { index: 0, t: d.time[0], spanHours: 6 }, opts).find((r) => r.key === "precipitation")!.value)
      .toBe("1 mm/h, 6 mm in 6 h");
  });
  it("omits each field when it is missing", () => {
    const base = { ...data, time: times.slice(0, 3) } as MeteogramData;
    const blank = (k: keyof MeteogramData) => ({ ...base, [k]: [null, null, null] } as MeteogramData);
    expect(keys(0, blank("temperature"))).not.toContain("temperature");
    expect(keys(0, blank("windSpeed"))).not.toContain("wind");
    expect(keys(0, blank("cloudCover"))).not.toContain("cloud");
    expect(keys(0, blank("pressure"))).not.toContain("pressure");
    expect(keys(0, { ...base, symbolCode: ["", "", ""] })).not.toContain("condition");
    expect(keys(0, blank("rain"))).not.toContain("precipitation");
  });
  it("adds gusts only above the sustained speed and the sun state when known", () => {
    const d: MeteogramData = { ...data, time: times.slice(0, 2), windSpeed: [5, 5], windGust: [9, 5], windDirection: [null, null] };
    const r = (i: number, daylight?: boolean) =>
      describeSlot(d, { index: i, t: d.time[i], spanHours: 1 }, { ...opts, daylight });
    expect(r(0).find((x) => x.key === "wind")!.value).toBe("5 m/s, gusts 9 m/s");
    expect(r(1).find((x) => x.key === "wind")!.value).toBe("5 m/s");
    expect(r(0, true).find((x) => x.key === "sun")!.value).toBe("Daylight");
    expect(r(0).some((x) => x.key === "sun")).toBe(false);
  });
  it("has no rain total for the last position", () => {
    const last = data.time.length - 1;
    expect(keys(last)).not.toContain("precipitation");
  });
  it("lines put the time first", () => {
    const lines = readoutLines(describeSlot(data, { index: 0, t: data.time[0], spanHours: 1 }, opts));
    expect(lines[0]).toMatch(/^\d\d:\d\d$/);
    expect(lines[1]).toContain(": ");
  });
});

describe("pinned slot and keyboard steps", () => {
  it("finds a pinned hour by timestamp and drops it when it left the window", () => {
    expect(indexOfTime(+times[5], times)).toBe(5);
    expect(indexOfTime(+times[5], times.slice(6))).toBe(-1);
    expect(indexOfTime(null, times)).toBe(-1);
  });
  it("moves by one, clamps at the ends, and ignores other keys", () => {
    expect(stepIndex("ArrowRight", 3, 10)).toBe(4);
    expect(stepIndex("ArrowLeft", 0, 10)).toBe(0);
    expect(stepIndex("ArrowRight", 9, 10)).toBe(9);
    expect(stepIndex("Home", 5, 10)).toBe(0);
    expect(stepIndex("End", 5, 10)).toBe(9);
    expect(stepIndex("a", 5, 10)).toBeNull();
    expect(stepIndex("End", 0, 0)).toBeNull();
  });
});
