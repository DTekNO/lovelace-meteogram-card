import { describe, expect, it } from "vitest";
import { fitLegend, legendEntries, type LegendInput } from "../src/legend";

const base: LegendInput = {
  temperature: true, rain: true, wind: true, cloud: true, pressure: true,
  units: { temperature: "°C", precipitation: "mm", windSpeed: "m/s" },
  t: (_k, en) => en,
  fromMs: (ms) => ms,
};

describe("legend row (display_mode full)", () => {
  it("names what is drawn and gives the units the chart does not print", () => {
    const e = legendEntries(base);
    expect(e.map((x) => x.key)).toEqual(["temperature", "rain", "wind", "cloud", "pressure"]);
    expect(e.find((x) => x.key === "rain")!.text).toBe("Rain (mm/h)");
    expect(e.find((x) => x.key === "wind")!.text).toContain("8 · 14 · 21");
  });
  it("leaves out series that are not drawn", () => {
    const e = legendEntries({ ...base, rain: false, wind: false, pressure: false });
    expect(e.map((x) => x.key)).toEqual(["temperature", "cloud"]);
  });
  it("gust steps follow the display unit", () => {
    const e = legendEntries({ ...base, units: { ...base.units, windSpeed: "km/h" }, fromMs: (ms) => ms * 3.6 });
    expect(e.find((x) => x.key === "wind")!.text).toContain("29 · 50 · 75");
  });
  it("cuts the row at the first entry that does not fit, never overflows", () => {
    const all = legendEntries(base);
    const wide = fitLegend(all, 2000, 12);
    const narrow = fitLegend(all, 220, 12);
    expect(wide.length).toBe(5);
    expect(narrow.length).toBeGreaterThan(0);
    expect(narrow.length).toBeLessThan(5);
    expect(narrow.map((x) => x.key)).toEqual(all.slice(0, narrow.length).map((x) => x.key));
  });
});
