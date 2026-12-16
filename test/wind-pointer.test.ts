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
