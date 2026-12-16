import { describe, expect, it } from "vitest";
import { precipSlots } from "../src/precip";

const t = (n: number) => Array.from({ length: n }, (_, i) => new Date(2026, 0, 1, i));

describe("precipSlots", () => {
  it("full range", () => {
    const [s] = precipSlots([1], [0.4], [2], t(2), 2);
    expect(s).toMatchObject({ expected: 1, min: 0.4, max: 2, hasRange: true });
  });
  it("no range arrays", () => {
    const [s] = precipSlots([1], undefined, undefined, t(2), 2);
    expect(s).toMatchObject({ expected: 1, min: 1, max: 1, hasRange: false });
  });
  it("hourly then 6-hourly mix is decided per slot", () => {
    const s = precipSlots([1, 0.5], [0, null], [2, null], t(3), 3);
    expect(s.map((x) => x.hasRange)).toEqual([true, false]);
  });
  it("expected outside min..max widens the range", () => {
    const [s] = precipSlots([3], [0.5], [2], t(2), 2);
    expect(s).toMatchObject({ min: 0.5, max: 3, hasRange: true });
  });
  it("min > max is discarded", () => {
    const [s] = precipSlots([1], [2], [1], t(2), 2);
    expect(s.hasRange).toBe(false);
  });
  it("nulls and zero produce no slot; range above zero keeps one", () => {
    expect(precipSlots([null, 0], [null, 0], [null, 0], t(3), 3)).toEqual([]);
    const [s] = precipSlots([0], [0], [0.3], t(2), 2);
    expect(s).toMatchObject({ expected: 0, max: 0.3, hasRange: true });
  });
  it("keys on time and excludes the last position", () => {
    const s = precipSlots([1, 1, 1], [], [], t(3), 3);
    expect(s.map((x) => x.t)).toEqual([+t(3)[0], +t(3)[1]]);
  });
});
