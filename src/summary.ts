/**
 * Plain-language summary of the whole forecast, for screen readers (Phase 7.1).
 * Pure: no DOM, no D3. Values are expected in the card's display units already.
 *
 * "Forecast for the next 48 h: high 12 °, low 4 °, rain expected Thursday 14:00–17:00."
 */
import type { MeteogramData } from "./types";
import type { ReadoutOptions } from "./readout";

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Slots counted as wet: at least this much precipitation in the slot (display units are mm-like). */
export const WET_THRESHOLD = 0.1;

export interface SummaryOptions extends Pick<ReadoutOptions, "units" | "t" | "clock"> {
  /** Weekday name for a date, e.g. "Thursday". */
  weekday: (d: Date) => string;
  /** Maximum number of separate rain periods to name. */
  maxRainPeriods?: number;
}

export function summariseForecast(data: MeteogramData, o: SummaryOptions): string {
  const times = data.time ?? [];
  if (times.length === 0) return "";
  const t = o.t;
  const hours = Math.max(1, Math.round((times[times.length - 1].getTime() - times[0].getTime()) / 3600_000));
  const parts: string[] = [];

  const temps = (data.temperature ?? []).filter(isNum);
  if (temps.length) {
    const u = o.units.temperature;
    parts.push(`${t("summary.high", "high")} ${Math.round(Math.max(...temps))} ${u}`);
    parts.push(`${t("summary.low", "low")} ${Math.round(Math.min(...temps))} ${u}`);
  }

  // Runs of consecutive wet slots, each named by the weekday and clock range it covers.
  const rain = data.rain ?? [];
  const runs: Array<[number, number]> = [];
  for (let i = 0; i < Math.min(rain.length, times.length); i++) {
    if (isNum(rain[i]) && (rain[i] as number) >= WET_THRESHOLD) {
      const last = runs[runs.length - 1];
      if (last && last[1] === i - 1) last[1] = i; else runs.push([i, i]);
    }
  }
  if (runs.length === 0) {
    parts.push(t("summary.no_rain", "no rain expected"));
  } else {
    const max = o.maxRainPeriods ?? 3;
    const named = runs.slice(0, max).map(([a, b]) => {
      const from = o.clock(times[a]);
      const to = o.clock(times[Math.min(b + 1, times.length - 1)]);
      return `${o.weekday(times[a])} ${from}–${to}`;
    });
    const more = runs.length > max ? ` ${t("summary.and_more", "and later")}` : "";
    parts.push(`${t("summary.rain", "rain expected")} ${named.join(", ")}${more}`);
  }

  const winds = (data.windSpeed ?? []).filter(isNum);
  if (winds.length) parts.push(`${t("summary.wind", "wind up to")} ${Math.round(Math.max(...winds))} ${o.units.windSpeed}`);

  return `${t("summary.forecast", "Forecast for the next")} ${hours} h: ${parts.join(", ")}.`;
}
