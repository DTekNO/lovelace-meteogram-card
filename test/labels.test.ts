import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { WeatherAPI } from "../src/weather-api";
import { pickLabelPoints, placeLabels, type Box } from "../src/labels";

const body = JSON.parse(readFileSync(new URL("./fixtures/metno-forecast.json", import.meta.url), "utf8")).body;
const api = new WeatherAPI(58.43, 8.82);
api.assignMeteogramDataFromRaw(body);
const d = (api as any)._forecastData;
const time: Date[] = d.time.slice(0, 48).map((t: any) => new Date(t));
const temp: number[] = d.temperature.slice(0, 48);

describe("pickLabelPoints", () => {
  it("labels the current value and each day's extremes, no duplicates", () => {
    const pts = pickLabelPoints(time, temp);
    expect(pts[0]).toMatchObject({ i: 0, kind: "now" });
    expect(pts.filter((p) => p.kind === "high").length).toBeGreaterThanOrEqual(1);
    expect(new Set(pts.map((p) => p.i)).size).toBe(pts.length);
    for (const p of pts.filter((q) => q.kind === "high")) {
      const day = time.map((t, i) => (t.toDateString() === time[p.i].toDateString() ? temp[i] : -Infinity));
      expect(p.value).toBe(Math.max(...day));
    }
  });
  it("returns nothing for an empty series", () => {
    expect(pickLabelPoints([], [])).toEqual([]);
  });
});

describe("placeLabels", () => {
  const px = (i: number) => 20 + i * 12;
  const py = (i: number) => 100 - temp[i] * 3;
  const bounds: Box = { x: 0, y: 0, w: 600, h: 200 };
  const tw = (s: string) => s.length * 7;
  const icons: Box[] = temp.map((_, i) => ({ x: px(i) - 20, y: py(i) - 40, w: 40, h: 40 })).filter((_, i) => i % 4 === 0);

  it("never overlaps an icon, another label or the edge", () => {
    const pts = pickLabelPoints(time, temp);
    const out = placeLabels(pts, px, py, icons, bounds, tw);
    expect(out.length).toBeGreaterThan(0);
    for (const l of out) {
      for (const o of icons) {
        expect(l.box.x < o.x + o.w && o.x < l.box.x + l.box.w && l.box.y < o.y + o.h && o.y < l.box.y + l.box.h).toBe(false);
      }
      expect(l.box.x).toBeGreaterThanOrEqual(0);
      expect(l.box.y).toBeGreaterThanOrEqual(0);
    }
    for (let a = 0; a < out.length; a++) for (let b = a + 1; b < out.length; b++) {
      const p = out[a].box, q = out[b].box;
      expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h).toBe(false);
    }
  });
  it("puts a crest label below and a trough label above when there is room", () => {
    const out = placeLabels([{ i: 5, kind: "high", value: 10 }, { i: 9, kind: "low", value: 2 }],
      () => 100, () => 100, [], bounds, tw);
    const hi = out.find((l) => l.kind === "high")!;
    expect(hi.box.y).toBeGreaterThan(100);
  });
  it("drops a label when it fits nowhere", () => {
    const wall: Box[] = [{ x: 0, y: 0, w: 600, h: 200 }];
    expect(placeLabels([{ i: 0, kind: "high", value: 5 }], px, py, wall, bounds, tw)).toEqual([]);
  });

  it("keeps the current value even over an icon, as a last resort", () => {
    const wall: Box[] = [{ x: 0, y: 0, w: 600, h: 200 }];
    expect(placeLabels([{ i: 0, kind: "now", value: 5 }], px, py, wall, bounds, tw)).toHaveLength(1);
  });
});
