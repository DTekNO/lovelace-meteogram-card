/**
 * The reduced legend row of `display_mode: full` (pure part).
 *
 * One line under the chart that names what is drawn and, more usefully, gives the
 * units the chart itself does not print: rain is a rate (mm/h) on every time scale, wind
 * is in the user's unit, and the wind pointer's colour steps are explained here. Core
 * and focussed have no row. Entries drop out when their series is not drawn, and the
 * row is cut at the first entry that no longer fits, so it never overflows.
 */
import { GUST_LIMITS_MS } from "./bands/wind";

export type LegendKey = "temperature" | "rain" | "wind" | "cloud" | "pressure";

export interface LegendEntry {
  key: LegendKey;
  text: string;
}

export interface LegendInput {
  temperature: boolean;
  rain: boolean;
  wind: boolean;
  cloud: boolean;
  pressure: boolean;
  units: { temperature: string; precipitation: string; windSpeed: string };
  t: (key: string, english: string) => string;
  /** Wind speed in m/s expressed in the display unit, for the gust steps. */
  fromMs: (ms: number) => number;
}

export function legendEntries(i: LegendInput): LegendEntry[] {
  const L = (k: string, en: string) => i.t(`ui.card.meteogram.legend.${k}`, en);
  const out: LegendEntry[] = [];
  if (i.temperature) out.push({ key: "temperature", text: `${L("temperature", "Temperature")} (${i.units.temperature})` });
  if (i.rain) out.push({ key: "rain", text: `${L("rain", "Rain")} (${i.units.precipitation}/h)` });
  if (i.wind) {
    const steps = GUST_LIMITS_MS.map((ms) => Math.round(i.fromMs(ms))).join(" · ");
    out.push({ key: "wind", text: `${L("wind", "Wind")} (${i.units.windSpeed}), ${L("gust", "colour by gust from")} ${steps}` });
  }
  if (i.cloud) out.push({ key: "cloud", text: L("cloud", "Cloud cover") });
  if (i.pressure) out.push({ key: "pressure", text: L("pressure", "Pressure trend") });
  return out;
}

/** Rough width of a text in px, for deciding what fits; no DOM needed. */
export const estimateWidth = (text: string, fontPx: number) => Math.ceil(text.length * fontPx * 0.56);

/**
 * Entries that fit in `width` px, in priority order, each as its x offset. `swatch` is the
 * room a symbol takes before the text, `gap` the space between entries.
 */
export function fitLegend(entries: LegendEntry[], width: number, fontPx: number, swatch = 18, gap = 14):
  Array<LegendEntry & { x: number }> {
  const out: Array<LegendEntry & { x: number }> = [];
  let x = 0;
  for (const e of entries) {
    const w = swatch + 4 + estimateWidth(e.text, fontPx) + (e.key === "wind" ? 40 : 0);
    if (x + w > width) break;
    out.push({ ...e, x });
    x += w + gap;
  }
  return out;
}
