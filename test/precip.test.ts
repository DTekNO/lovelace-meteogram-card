import { describe, it, expect } from "vitest";
import { probabilityBand } from "../src/precip";

describe("probabilityBand", () => {
  it("scales the band by probability", () => {
    const b = probabilityBand(1, 50)!;
    expect(b.min).toBeCloseTo(0.5);
    expect(b.max).toBeCloseTo(2);
  });
  it("floors the probability at 40 %", () => {
    expect(probabilityBand(1, 10)!.max).toBeCloseTo(2.5);
  });
  it("gives no band for certain rain, dry, or missing data", () => {
    expect(probabilityBand(1, 100)).toBeNull();
    expect(probabilityBand(0, 50)).toBeNull();
    expect(probabilityBand(null, 50)).toBeNull();
    expect(probabilityBand(1, null)).toBeNull();
    expect(probabilityBand(1, undefined)).toBeNull();
  });
  it("keeps min <= expected <= max", () => {
    for (const p of [0, 20, 40, 70, 99]) {
      const b = probabilityBand(2, p)!;
      expect(b.min).toBeLessThanOrEqual(2);
      expect(b.max).toBeGreaterThanOrEqual(2);
    }
  });
});
