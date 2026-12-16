import { describe, expect, it } from "vitest";
import { chartLayout } from "../src/layout";

/**
 * Characterisation tests: every expected number here was *measured* from a real render
 * (test/geometry.mjs against a headless snapshot), not read out of the source. That is
 * the point — the refactor has to reproduce what the card actually does, not what the
 * code appears to say.
 *
 *   mode       marginTop  legend(abs)  dateLabel  hourLabel  svgHeight
 *   full          70          25          40         302        307
 *   core          50         none         20         302 (was 282)  307
 *   focussed      10         -35 (bug)   none        479 (was 469)  484
 */
const WIND = 45;

describe("reproduces the rendering as measured", () => {
  it("full: legends and date labels above the plot", () => {
    const l = chartLayout({
      height: 307, hasLegends: true, hasDateLabels: true,
      windBand: WIND,
    });
    expect(l.marginTop).toBe(70);
    expect(l.legendY).toBe(25);
    expect(l.dateLabelY).toBe(40);
    expect(l.hourLabelY).toBe(302);
    expect(l.plotHeight).toBe(172);
  });

  it("core: date labels but no legends", () => {
    const l = chartLayout({
      height: 307, hasLegends: false, hasDateLabels: true,
      windBand: WIND,
    });
    expect(l.marginTop).toBe(50);
    expect(l.legendY).toBeNull();
    expect(l.dateLabelY).toBe(20);
    expect(l.hourLabelY).toBe(302);
  });

  it("focussed: nothing above the plot", () => {
    const l = chartLayout({
      height: 484, hasLegends: false, hasDateLabels: false,
      windBand: WIND,
    });
    expect(l.marginTop).toBe(10);
    expect(l.dateLabelY).toBeNull();
    expect(l.hourLabelY).toBe(479);
  });
});

describe("everything is absolute", () => {
  it("legend and date-label positions do not move when the plot does", () => {
    // The old bug in one assertion: legends were relative to the plot group and date
    // labels were not, so moving the plot slid them relative to each other.
    const withoutSun = chartLayout({
      height: 307, hasLegends: true, hasDateLabels: true,
      windBand: WIND,
    });
    const withSun = chartLayout({
      height: 307, hasLegends: true, hasDateLabels: true,
      windBand: WIND, sunBand: 17,
    });
    expect(withSun.marginTop).toBe(withoutSun.marginTop + 17);
    expect(withSun.legendY).toBe(withoutSun.legendY);
    expect(withSun.dateLabelY).toBe(withoutSun.dateLabelY);
  });

  it("puts the sun strip between the date labels and the plot border", () => {
    const l = chartLayout({
      height: 307, hasLegends: true, hasDateLabels: true,
      windBand: WIND, sunBand: 17,
    });
    expect(l.sunStripY).toBeGreaterThan(l.dateLabelY!);
    expect(l.sunStripY).toBeLessThan(l.marginTop);
  });

  it("gives the plot back exactly what the strip took", () => {
    const a = chartLayout({
      height: 307, hasLegends: true, hasDateLabels: true,
      windBand: WIND,
    });
    const b = chartLayout({
      height: 307, hasLegends: true, hasDateLabels: true,
      windBand: WIND, sunBand: 17,
    });
    expect(b.plotHeight).toBe(a.plotHeight - 17);
    // and the card as a whole is unchanged
    expect(b.hourLabelY).toBe(a.hourLabelY);
  });

  it("adding a band needs no compensation anywhere else", () => {
    // The property that makes this refactor worth doing: every consumer reads absolute
    // numbers, so a new band changes one input and nothing else.
    for (const sunBand of [0, 7, 17, 40]) {
      const l = chartLayout({
        height: 307, hasLegends: true, hasDateLabels: true,
        windBand: WIND, sunBand,
      });
      expect(l.legendY).toBe(25);
      expect(l.dateLabelY).toBe(40);
      expect(l.windTop).toBe(l.marginTop + l.plotHeight);
      expect(l.hourLabelY).toBe(l.windTop + WIND + 15);
    }
  });
});

describe("wind band", () => {
  it("collapses cleanly when there is no wind data", () => {
    const l = chartLayout({
      height: 307, hasLegends: true, hasDateLabels: true,
      windBand: 0 });
    expect(l.windTop).toBe(l.marginTop + l.plotHeight);
    expect(l.hourLabelY).toBe(l.windTop + 15);
  });
});

describe("slack — no dead space at the bottom, in any mode", () => {
  // The old code subtracted a fixed 60 above the plot whatever margin.top actually
  // consumed, which left 20px (core) and 10px (focussed) unused under the hour labels.
  // The plot now takes everything between marginTop and the labels, so it is zero.
  const at = (o: Partial<Parameters<typeof chartLayout>[0]>) =>
    chartLayout({
      height: 307, hasLegends: true, hasDateLabels: true,
      windBand: WIND, ...o,
    });

  it("full fits exactly", () => {
    expect(at({}).slack).toBe(0);
  });

  it("core fits exactly, its plot 20px taller than before", () => {
    const l = at({ hasLegends: false });
    expect(l.slack).toBe(0);
    expect(l.plotHeight).toBe(at({}).plotHeight + 20);
  });

  it("focussed fits exactly", () => {
    const l = chartLayout({
      height: 484, hasLegends: false, hasDateLabels: false, windBand: WIND,
    });
    expect(l.slack).toBe(0);
    expect(l.hourLabelY).toBe(479);
  });

  it("stays at zero with a sun strip, its marks and no wind band", () => {
    for (const o of [{ sunBand: 17 }, { hasDateLabels: false, sunBand: 17 }, { windBand: 0 }]) {
      expect(at(o).slack).toBe(0);
    }
  });
});

describe("sunrise/sunset marks have room above the strip", () => {
  // The marks are drawn above the strip, not inside it: a 16px icon two pixels clear.
  // With date labels they have always sat in the gap between those and the plot. In the
  // focussed layout there is no gap, nothing reserved the space, and the marks landed at
  // y = -3 — off the top of the card, which is what an iPad photo showed.
  const MARK_HEIGHT = 18;

  it("keeps the marks on the card in the focussed layout", () => {
    const l = chartLayout({
      height: 300, hasLegends: false, hasDateLabels: false,
      windBand: 45, hourLabelBand: 24, sunBand: 15,
    });
    expect(l.sunStripY).not.toBeNull();
    expect(l.sunStripY! - MARK_HEIGHT).toBeGreaterThanOrEqual(0);
  });

  it("still keeps them clear of the date labels in the full layout", () => {
    const l = chartLayout({
      height: 300, hasLegends: true, hasDateLabels: true,
      windBand: 45, hourLabelBand: 24, sunBand: 15,
    });
    expect(l.sunStripY! - MARK_HEIGHT).toBeGreaterThan(l.dateLabelY!);
  });

  it("takes the headroom out of the plot, not off the bottom of the card", () => {
    const args = {
      height: 300, hasLegends: false, hasDateLabels: false,
      windBand: 45, hourLabelBand: 24,
    };
    const withSun = chartLayout({ ...args, sunBand: 15 });
    const without = chartLayout({ ...args, sunBand: 0 });
    // Whatever the strip and its marks consume, the bottom of the chart must not move.
    expect(withSun.hourLabelY).toBe(without.hourLabelY);
  });
});

describe("a short card does not produce a negative plot", () => {
  // Issue #24 asked for shorter cards. Every band above and below the plot is subtracted
  // from it, so past some height the remainder goes negative — and a negative plot height
  // reaches the renderer as negative bar heights and rect widths, which the browser
  // rejects outright. It is the same failure the zero-width container produced.
  it.each([400, 200, 140, 110, 90, 60])("stays positive at %ipx", (height) => {
    const l = chartLayout({
      height, hasLegends: false, hasDateLabels: false,
      windBand: 45, hourLabelBand: 24, sunBand: 15,
    });
    expect(l.plotHeight).toBeGreaterThan(0);
  });
});
