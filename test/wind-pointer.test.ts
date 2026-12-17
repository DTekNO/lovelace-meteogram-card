import { describe, it, expect } from "vitest";
import { pickWindSlots, pointerSize } from "../src/bands/wind";

describe("wind pointers", () => {
  it("size steps by m/s", () => {
    expect([0.2, 3, 7, 15].map(pointerSize)).toEqual([0, 1, 2, 3]);
  });
  it("picks every k-th slot by absolute time, stable when the window slides", () => {
    const H = 3600e3;
    const mk = (start: number) => Array.from({ length: 10 }, (_, i) => (start + i) * H);
    const xs = Array.from({ length: 10 }, (_, i) => i * 10);
    const ok = xs.map(() => true);
    const a = pickWindSlots(xs, mk(100), ok, 30).map((i) => mk(100)[i]);
    const b = pickWindSlots(xs, mk(101), ok, 30).map((i) => mk(101)[i]);
    expect(a.every((t) => (t / H) % 3 === 0)).toBe(true);
    expect(b.every((t) => (t / H) % 3 === 0)).toBe(true);
  });
  it("skips slots without data", () => {
    const H = 3600e3;
    const ts = [0, 1, 2, 3].map((i) => i * H);
    expect(pickWindSlots([0, 40, 80, 120], ts, [true, false, true, true], 30)).toEqual([0, 2, 3]);
  });
});

import { gustLevel } from "../src/bands/wind";
import { pressureTrend } from "../src/pressure-trend";

describe("gust colour steps", () => {
  it("steps at 8, 14 and 20.8 m/s of the stronger of speed and gust", () => {
    expect([0, 7.9, 8, 13.9, 14, 20.7, 20.8, 40].map((v) => gustLevel(v, null))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(gustLevel(3, 15)).toBe(2);
    expect(gustLevel(12, 5)).toBe(1);
  });
});

describe("pressure trend over 3 h", () => {
  const H = 3600e3;
  const time = Array.from({ length: 12 }, (_, i) => new Date(i * H));
  it("reads the change over the last 3 h and calls falling / rising at 1.6 hPa", () => {
    const p = time.map((_, i) => 1010 - i);
    expect(pressureTrend(time, p, 6)).toEqual({ delta: -3, dir: -1 });
    expect(pressureTrend(time, time.map((_, i) => 1000 + i), 6)!.dir).toBe(1);
    expect(pressureTrend(time, time.map((_, i) => 1000 + i * 0.3), 6)!.dir).toBe(0);
  });
  it("looks ahead at the start of the series and gives up without data", () => {
    const p = time.map((_, i) => 1010 - i);
    expect(pressureTrend(time, p, 0)!.delta).toBe(-3);
    expect(pressureTrend(time, p, 11)!.delta).toBe(-3);
    expect(pressureTrend(time, time.map(() => null), 4)).toBeNull();
  });
  it("scales the limit for inHg", () => {
    const p = time.map((_, i) => 29.8 - i * 0.03); // -0.09 inHg in 3 h = 3 hPa
    expect(pressureTrend(time, p, 6, 0.02953)!.dir).toBe(-1);
  });
});
