import { describe, it, expect } from "vitest";
import { summariseForecast } from "../src/summary";
import type { MeteogramData } from "../src/types";

const base = Date.UTC(2026, 11, 17, 0, 0);
const time = Array.from({ length: 49 }, (_, i) => new Date(base + i * 3600_000));
const opts = {
  units: { temperature: "°", pressure: "hPa", windSpeed: "m/s", precipitation: "mm" },
  t: (_k: string, e: string) => e,
  clock: (d: Date) => `${String(d.getUTCHours()).padStart(2, "0")}:00`,
  weekday: (d: Date) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()],
};
const mk = (over: Partial<MeteogramData>): MeteogramData =>
  ({ time, temperature: time.map((_, i) => 4 + (i % 9)), rain: time.map(() => 0), windSpeed: time.map(() => 3.2), ...over }) as MeteogramData;

describe("summariseForecast", () => {
  it("names span, high, low, wind and a rain period", () => {
    const rain = time.map((_, i) => (i >= 14 && i <= 16 ? 1.2 : 0));
    const s = summariseForecast(mk({ rain }), opts);
    expect(s).toBe("Forecast for the next 48 h: high 12 °, low 4 °, rain expected Thursday 14:00–17:00, wind up to 3 m/s.");
  });
  it("says no rain when dry", () => {
    expect(summariseForecast(mk({}), opts)).toContain("no rain expected");
  });
  it("limits the periods named", () => {
    const rain = time.map((_, i) => (i % 4 === 0 ? 1 : 0));
    expect(summariseForecast(mk({ rain }), { ...opts, maxRainPeriods: 2 })).toContain("and later");
  });
  it("returns empty for no data and tolerates missing series", () => {
    expect(summariseForecast({ time: [] } as unknown as MeteogramData, opts)).toBe("");
    const s = summariseForecast({ time } as unknown as MeteogramData, opts);
    expect(s).toContain("no rain expected");
    expect(s).not.toContain("high");
  });
});
