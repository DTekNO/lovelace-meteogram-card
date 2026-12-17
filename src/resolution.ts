/**
 * Time resolution of the plotted series (Phase 4.2) and the time-based x scale (4.3).
 *
 * Pure functions, no DOM: the card chooses a step from the span it shows, folds the
 * series it already holds into slots of that step, and places every slot by its time,
 * not its position in the array. Nothing here fetches anything.
 */
import type { ForecastData } from "./weather-api";

export type ResolutionSetting = "auto" | "hourly" | "6h";

/** Hours of one plotted slot for a span, or for the explicit setting. */
export function stepHoursFor(spanHours: number, setting: ResolutionSetting = "auto"): 1 | 3 | 6 {
  if (setting === "hourly") return 1;
  if (setting === "6h") return 6;
  if (spanHours <= 72) return 1;
  if (spanHours <= 168) return 3;
  return 6;
}

export function parseResolution(v: unknown): ResolutionSetting {
  return v === "hourly" || v === "6h" ? v : "auto";
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Severity of a met.no symbol code; the day/night/polartwilight suffix does not count. */
export function symbolSeverity(code: string): number {
  if (!code) return -1;
  const base = code.replace(/_(day|night|polartwilight)$/, "");
  const simple: Record<string, number> = { clearsky: 0, fair: 1, partlycloudy: 2, cloudy: 3, fog: 4 };
  if (base in simple) return simple[base];
  let score = 10;
  if (base.startsWith("light")) score += 0;
  else if (base.startsWith("heavy")) score += 20;
  else score += 10;
  if (/snow/.test(base)) score += 5;
  else if (/sleet/.test(base)) score += 3;
  if (/showers/.test(base)) score -= 1;
  if (/thunder/.test(base)) score += 100;
  return score;
}

/** The most severe symbol of a group; the first one wins a tie, empty codes are ignored. */
export function mostSevere(codes: string[]): string {
  let best = "";
  let bestScore = -1;
  for (const c of codes) {
    const s = symbolSeverity(c);
    if (s > bestScore) { best = c; bestScore = s; }
  }
  return best;
}

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Speed-weighted vector mean of wind-from directions, in degrees [0, 360). */
export function meanDirection(dirs: number[], speeds: number[]): number | null {
  let u = 0, v = 0, w = 0;
  dirs.forEach((d, i) => {
    const s = isNum(speeds[i]) ? Math.max(speeds[i], 0.001) : 1;
    const r = (d * Math.PI) / 180;
    u += s * Math.sin(r);
    v += s * Math.cos(r);
    w += s;
  });
  if (!w || (Math.abs(u) < 1e-9 && Math.abs(v) < 1e-9)) return dirs.length ? dirs[0] : null;
  return ((Math.atan2(u, v) * 180) / Math.PI + 360) % 360;
}

/**
 * Fold the series into slots of `stepHours`. A slot starts at an epoch-aligned multiple
 * of the step (UTC) and holds every input slot that starts inside it; the output slot
 * carries the time of its first input slot, so "now" stays the left edge. Input slots
 * that are already as coarse as the step pass through alone.
 *
 *  - temperature, cloud cover, pressure, wind speed: mean
 *  - gust: maximum; wind direction: speed-weighted vector mean
 *  - rain: mean rate in mm/h over the slot (each input slot's rate weighted by its own
 *    length), so 1 h, 3 h and 6 h bars share one scale and one unit and can be compared
 *    directly; the slot's total is rate times its length. min/max only when every part has one
 *  - symbol: the most severe one
 *
 * With a step of 1 the data is returned untouched.
 */
export function aggregate(data: ForecastData, stepHours: number): ForecastData {
  const n = data.time.length;
  if (stepHours <= 1 || n < 2) return data;
  const stepMs = stepHours * 3600_000;
  const groups: number[][] = [];
  let lastKey = NaN;
  for (let i = 0; i < n; i++) {
    const key = Math.floor(+data.time[i] / stepMs);
    if (key !== lastKey) { groups.push([]); lastKey = key; }
    groups[groups.length - 1].push(i);
  }
  // Length of each input slot in hours, from the gap to the next one (the last repeats).
  const hours = data.time.map((t, i) =>
    i + 1 < n ? (+data.time[i + 1] - +t) / 3600_000 : i > 0 ? (+t - +data.time[i - 1]) / 3600_000 : 1);
  const at = <T>(arr: T[] | undefined, g: number[]): T[] => (arr ? g.map((i) => arr[i]) : []);
  const nums = (arr: (number | null)[] | undefined, g: number[]) => at(arr, g).filter(isNum);

  const out: ForecastData = {
    ...data,
    time: [], temperature: [], rain: [], rainMin: [], rainMax: [], cloudCover: [], windSpeed: [],
    windGust: [], windDirection: [], symbolCode: [], pressure: [],
  };
  // The optional longer-window series describe the original slots; they are not carried over.
  for (const k of ["rain6h", "tempMax6h", "tempMin6h", "symbolCode6h", "symbolCode12h"] as const) delete out[k];

  for (const g of groups) {
    out.time.push(data.time[g[0]]);
    out.temperature.push(mean(nums(data.temperature, g)));
    out.cloudCover.push(mean(nums(data.cloudCover, g)));
    out.pressure.push(mean(nums(data.pressure, g)));
    out.windSpeed.push(mean(nums(data.windSpeed, g)));
    const gusts = nums(data.windGust, g);
    out.windGust.push(gusts.length ? Math.max(...gusts) : null);
    const dirIdx = g.filter((i) => isNum(data.windDirection?.[i]));
    out.windDirection.push(meanDirection(dirIdx.map((i) => data.windDirection[i] as number),
      dirIdx.map((i) => data.windSpeed?.[i] as number)));
    const rainIdx = g.filter((i) => isNum(data.rain?.[i]));
    const rate = (arr: (number | null)[] | undefined, idx: number[]) => {
      const h = idx.reduce((s, i) => s + hours[i], 0);
      return arr && idx.length && h > 0 ? idx.reduce((s, i) => s + (arr[i] as number) * hours[i], 0) / h : null;
    };
    out.rain.push(rate(data.rain, rainIdx));
    const range = (arr: (number | null)[] | undefined) =>
      arr && g.every((i) => isNum(arr[i])) ? rate(arr, g) : null;
    out.rainMin.push(range(data.rainMin));
    out.rainMax.push(range(data.rainMax));
    out.symbolCode.push(mostSevere(at(data.symbolCode, g)));
  }
  return out;
}

/**
 * Pixel position of a (possibly fractional) slot index, from the slots' times.
 *
 * When the slots are evenly spaced this is the plain linear scale, so the common
 * hourly chart is placed exactly as before. When they are not (met.no's hourly series
 * turns 6-hourly after about two and a half days) it interpolates between the times, so
 * a 6 h slot is six times as wide as a 1 h slot. Beyond the last slot it extrapolates
 * with the last slot's width.
 */
export function timeScale(times: Date[], width: number): (i: number) => number {
  const n = times.length;
  if (n < 2) return () => 0;
  const ms = times.map((t) => +t);
  const gap0 = ms[1] - ms[0];
  const even = ms.every((m, i) => i === 0 || Math.abs(m - ms[i - 1] - gap0) < 1000);
  if (even) return (i) => (i / (n - 1)) * width;
  const total = ms[n - 1] - ms[0];
  return (i) => {
    const k = Math.min(Math.max(Math.floor(i), 0), n - 2);
    const f = i - k;
    return ((ms[k] - ms[0] + f * (ms[k + 1] - ms[k])) / total) * width;
  };
}
