import { describe, expect, it } from "vitest";
import { CARD_DEFAULTS, GRID_OPTIONS, normaliseConfig, normaliseStyles, stubConfig } from "../src/config";
import { meteogramConfigForm } from "../src/config-form";

describe("normaliseConfig", () => {
  it("gives the shared defaults for an empty or missing config", () => {
    for (const c of [{}, undefined, null]) {
      const n = normaliseConfig(c as any);
      expect(n.show_cloud_cover).toBe(true);
      expect((n as any).show_pressure).toBeUndefined();
      expect(n.display_mode).toBe(CARD_DEFAULTS.display_mode);
      expect(n.meteogram_hours).toBe(CARD_DEFAULTS.meteogram_hours);
      expect(n.resolution).toBe("auto");
      expect(n.layout_mode).toBe("sections");
      expect(n.aspect_ratio).toBe("16:9");
      expect(n.warnings).toEqual([]);
    }
  });
  it("maps legacy focussed to display_mode, unless display_mode is set", () => {
    expect(normaliseConfig({ focussed: true }).display_mode).toBe("focussed");
    expect(normaliseConfig({ focussed: false }).display_mode).toBe("full");
    expect(normaliseConfig({ focussed: true }).warnings.join()).toMatch(/deprecated/);
    expect(normaliseConfig({ focussed: true, display_mode: "core" }).display_mode).toBe("core");
  });
  it("warns about removed keys and invalid values, and replaces them", () => {
    const n = normaliseConfig({ show_rain: false, meteogram_length: 24, display_mode: "x", layout_mode: "y", resolution: "z" } as any);
    expect(n.display_mode).toBe("full");
    expect(n.layout_mode).toBe("sections");
    expect(n.resolution).toBe("auto");
    expect(n.show_precipitation).toBe(true);
    expect(n.warnings).toHaveLength(5);
  });
  it("keeps explicit values, including false and tooltip semantics", () => {
    const n = normaliseConfig({ show_wind: false, tooltip: false, animate: false, meteogram_hours: 120, resolution: "6h" });
    expect([n.show_wind, n.tooltip, n.animate, n.meteogram_hours, n.resolution]).toEqual([false, false, false, 120, "6h"]);
    expect(normaliseConfig({ tooltip: "no" as any }).tooltip).toBe(true);
  });
});

describe("normaliseStyles", () => {
  it("passes the new format through", () => {
    const s = { "meteogram-grid-color": "#111", modes: { dark: { "meteogram-grid-color": "#444" } } };
    expect(normaliseStyles(s)).toEqual(s);
  });
  it("turns old -dark keys into modes.dark", () => {
    const s: any = normaliseStyles({ "--meteogram-grid-color": "#111", "--meteogram-grid-color-dark": "#444" });
    expect(s["--meteogram-grid-color"]).toBe("#111");
    expect(s.modes.dark).toEqual({ "--meteogram-grid-color": "#444" });
  });
  it("lets an explicit modes.dark win and ignores junk", () => {
    const s: any = normaliseStyles({ a: "1", "a-dark": "2", b: { x: 1 }, modes: { dark: { a: "3" } } });
    expect(s.modes.dark.a).toBe("3");
    expect(s.b).toBeUndefined();
    expect(normaliseStyles("x")).toEqual({});
  });
});

describe("config form", () => {
  const names = (schema: any[]): string[] => schema.flatMap((f) => (f.schema ? names(f.schema) : [f.name]));
  it("covers every default key, in the expected sections", () => {
    const form = meteogramConfigForm();
    const all = names(form.schema);
    for (const k of Object.keys(CARD_DEFAULTS)) expect(all).toContain(k);
    expect(form.schema.filter((f: any) => f.type === "expandable").map((f: any) => f.name)).toEqual(["layers", "advanced"]);
    expect(form.schema.filter((f: any) => f.type === "expandable").every((f: any) => f.flatten)).toBe(true);
  });
  it("offers no look or wind_style key", () => {
    const all = names(meteogramConfigForm().schema);
    expect(all).not.toContain("look");
    expect(all).not.toContain("wind_style");
  });
  it("labels every named field", () => {
    const form = meteogramConfigForm();
    for (const n of names(form.schema)) expect(form.computeLabel({ name: n })).toBeTruthy();
  });
});

describe("card integration", () => {
  it("pre-fills the first weather entity in the stub config", () => {
    expect(stubConfig(["sensor.a", "weather.home", "weather.b"])).toEqual({ entity_id: "weather.home" });
    expect(stubConfig()).toEqual({});
  });
  it("sizes in the sections grid", () => {
    expect(GRID_OPTIONS.min_columns).toBeGreaterThan(0);
    expect(GRID_OPTIONS.max_rows).toBeGreaterThanOrEqual(GRID_OPTIONS.rows);
  });
});

describe("legacy show_pressure", () => {
  it("is ignored without a warning or an error", () => {
    for (const v of [true, false, "yes"]) {
      const n = normaliseConfig({ show_pressure: v } as any);
      expect((n as any).show_pressure).toBeUndefined();
      expect(n.warnings).toEqual([]);
    }
  });
});
