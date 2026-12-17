/**
 * Pressure as a trend strip (Phase 5.4), pure part.
 *
 * Rate of change is measured over a centred two-day window in hPa per day and sorted
 * into the roadmap's decided bands (0.8 / 2.5 / 4.0). Runs shorter than four hours are
 * merged into a neighbour, so the strip never shows a sliver. Each run is later drawn as
 * one solid rect; `taper` says how much to lighten its far end ("more slowly").
 */

export type PressureBand = 0 | 1 | 2 | 3; // steady, slowly, normal, quickly
export const BAND_LIMITS = [0.8, 2.5, 4.0];
const WINDOW_H = 48;
const MIN_RUN_H = 4;

export interface PressureRun {
  /** First and last slot index, inclusive. */
  from: number;
  to: number;
  band: PressureBand;
  /** -1 falling, 1 rising, 0 steady. */
  dir: -1 | 0 | 1;
  /** Slot of the peak rate within the run. */
  peak: number;
  /** Rate at the last slot as a share of the peak rate, 0..1 (1 = no fade). */
  taper: number;
}

export function bandOf(ratePerDay: number): PressureBand {
  const a = Math.abs(ratePerDay);
  return a < BAND_LIMITS[0] ? 0 : a < BAND_LIMITS[1] ? 1 : a < BAND_LIMITS[2] ? 2 : 3;
}

/** Linear interpolation of the series at time t (ms); clamps to the ends. */
export function at(t: number[], p: (number | null)[], ms: number): number | null {
  const n = t.length;
  if (!n) return null;
  if (ms <= t[0]) return p[0];
  if (ms >= t[n - 1]) return p[n - 1];
  let k = 0;
  while (k < n - 2 && t[k + 1] < ms) k++;
  const a = p[k];
  const b = p[k + 1];
  if (a === null || b === null) return null;
  return a + ((b - a) * (ms - t[k])) / (t[k + 1] - t[k]);
}

/** Rate of change in hPa per day at every slot (null where unknown). */
export function pressureRates(time: Date[], pressure: (number | null)[]): (number | null)[] {
  const t = time.map((d) => d.getTime());
  const half = (WINDOW_H / 2) * 3600e3;
  const valid = t.filter((_, i) => pressure[i] !== null);
  if (valid.length < 2) return t.map(() => null);
  const lo = valid[0];
  const hi = valid[valid.length - 1];
  return t.map((ms) => {
    // Near the ends the window is clipped to the data, and the rate is taken over what is there.
    const a = Math.max(lo, ms - half);
    const b = Math.min(hi, ms + half);
    if (b - a < 6 * 3600e3) return null;
    const pa = at(t, pressure, a);
    const pb = at(t, pressure, b);
    if (pa === null || pb === null) return null;
    return ((pb - pa) / (b - a)) * 24 * 3600e3;
  });
}

export function pressureRuns(time: Date[], pressure: (number | null)[]): PressureRun[] {
  const rates = pressureRates(time, pressure);
  const t = time.map((d) => d.getTime());
  const n = time.length;
  const cls: (number | null)[] = rates.map((r) =>
    r === null ? null : r === 0 ? 0 : Math.sign(r) * bandOf(r) || 0);
  // Slot i covers from the middle of the gap before it to the middle of the gap after.
  const spanH = (a: number, b: number) =>
    ((b < n - 1 ? (t[b] + t[b + 1]) / 2 : t[b] + (n > 1 ? (t[b] - t[b - 1]) / 2 : 0))
      - (a > 0 ? (t[a - 1] + t[a]) / 2 : t[a] - (n > 1 ? (t[1] - t[0]) / 2 : 0))) / 3600e3;

  type Seg = { from: number; to: number; c: number };
  let segs: Seg[] = [];
  for (let i = 0; i < n; i++) {
    const c = cls[i];
    if (c === null) continue;
    const last = segs[segs.length - 1];
    if (last && last.c === c && last.to === i - 1) last.to = i; else segs.push({ from: i, to: i, c });
  }
  // Merge runs shorter than the minimum into the longer neighbour, until none is left.
  for (;;) {
    const k = segs.findIndex((s, j) => spanH(s.from, s.to) < MIN_RUN_H && segs.length > 1 && j >= 0);
    if (k === -1) break;
    const prev = segs[k - 1];
    const next = segs[k + 1];
    const into = !prev ? next : !next ? prev
      : spanH(prev.from, prev.to) >= spanH(next.from, next.to) ? prev : next;
    into.from = Math.min(into.from, segs[k].from);
    into.to = Math.max(into.to, segs[k].to);
    segs.splice(k, 1);
    // Neighbours that have become equal join up.
    segs = segs.reduce<Seg[]>((acc, s) => {
      const l = acc[acc.length - 1];
      if (l && l.c === s.c) l.to = s.to; else acc.push(s);
      return acc;
    }, []);
  }
  return segs.map((s) => {
    let peak = s.from;
    for (let i = s.from; i <= s.to; i++) {
      if (Math.abs(rates[i] as number) > Math.abs(rates[peak] as number)) peak = i;
    }
    const pk = Math.abs(rates[peak] as number) || 1;
    const end = Math.abs(rates[s.to] as number);
    return {
      from: s.from, to: s.to,
      band: Math.abs(s.c) as PressureBand,
      dir: (Math.sign(s.c) || 0) as -1 | 0 | 1,
      peak,
      taper: s.c === 0 ? 1 : Math.max(0, Math.min(1, end / pk)),
    };
  });
}

/** Window of the compact trend figure, in hours. */
export const TREND_HOURS = 3;
/** Conventional "rising / falling" call: 1.6 hPa in 3 h. Scaled by the unit's size below. */
const TREND_LIMIT_HPA = 1.6;

export interface PressureTrend {
  /** Change over the window, in the series' own unit. */
  delta: number;
  dir: -1 | 0 | 1;
}

/**
 * Change of pressure over the three hours up to slot `i` (the three hours after it for
 * the first slots, which have no past). Values are interpolated in time, so it means
 * the same on 1 h and 6 h slots. `unitPerHpa` is 1 for hPa and 0.02953 for inHg.
 * Null when the series has no value at both ends of the window.
 */
export function pressureTrend(time: Date[], pressure: (number | null)[], i: number, unitPerHpa = 1): PressureTrend | null {
  const t = time.map((d) => d.getTime());
  if (i < 0 || i >= t.length || pressure[i] === null || pressure[i] === undefined) return null;
  const w = TREND_HOURS * 3600e3;
  const past = t[i] - w >= t[0];
  const a = at(t, pressure, past ? t[i] - w : t[i]);
  const b = at(t, pressure, past ? t[i] : t[i] + w);
  if (a === null || b === null || (!past && t[i] + w > t[t.length - 1])) return null;
  const delta = b - a;
  const lim = TREND_LIMIT_HPA * unitPerHpa;
  return { delta, dir: delta <= -lim ? -1 : delta >= lim ? 1 : 0 };
}
