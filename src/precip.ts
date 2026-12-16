/**
 * Pure precipitation model: turns the parallel rain arrays into one record per slot.
 *
 * met.no gives a min/max range only for the hourly part of a forecast (not the
 * 6-hourly tail), so whether a slot has a range is decided per slot.
 */
export interface PrecipSlot {
  /** Position in the data arrays. */
  index: number;
  /** Forecast time as a number, used as the join key (falls back to index). */
  t: number;
  expected: number;
  min: number;
  max: number;
  /** True when a usable min/max range exists for this slot. */
  hasRange: boolean;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Build slots for the first `N - 1` entries (the last x position is the right edge).
 * Slots without any rain (null, 0, and no range above zero) are left out.
 * The range is clamped so that min <= expected <= max; a range that has to be
 * clamped from a nonsensical value (min > max) is dropped.
 */
export function precipSlots(
  rain: (number | null)[],
  rainMin: (number | null)[] | undefined,
  rainMax: (number | null)[] | undefined,
  time: Date[],
  N: number
): PrecipSlot[] {
  const out: PrecipSlot[] = [];
  const count = Math.min(Math.max(N - 1, 0), rain.length);
  for (let i = 0; i < count; i++) {
    const r = rain[i];
    const lo = rainMin?.[i];
    const hi = rainMax?.[i];
    const expected = isNum(r) && r > 0 ? r : 0;
    let min = expected;
    let max = expected;
    let hasRange = false;
    if (isNum(lo) && isNum(hi) && lo >= 0 && lo <= hi) {
      min = Math.min(lo, expected);
      max = Math.max(hi, expected);
      hasRange = max > min;
    }
    if (expected <= 0 && max <= 0) continue;
    out.push({ index: i, t: time[i] ? +time[i] : i, expected, min, max, hasRange });
  }
  return out;
}

/** Corner radius in px from a raw CSS custom-property value; falls back for empty, negative or non-numeric input. */
export function parseRadius(raw: string | null | undefined, fallback = 3): number {
  const v = parseFloat((raw ?? "").trim());
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}
