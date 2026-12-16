/**
 * Probability band: where the data source gives no precipitation range (met.no only
 * supplies one for the hourly part inside the Nordic area), derive one from the
 * chance of precipitation so the rain bar still shows uncertainty.
 *
 * It is a visual estimate, not a forecast value: the lower edge is the expected
 * amount scaled by the probability, the upper edge the expected amount divided by
 * it (probability floored at 0.4, so the band is at most 2.5x the expected amount).
 * A certain rain (100 %) gets no band.
 */
export const MIN_BAND_PROBABILITY = 0.4;

export function probabilityBand(
  expected: number | null,
  probabilityPercent: number | null | undefined
): { min: number; max: number } | null {
  if (typeof expected !== "number" || !isFinite(expected) || expected <= 0) return null;
  if (typeof probabilityPercent !== "number" || !isFinite(probabilityPercent)) return null;
  const p = Math.min(1, Math.max(0, probabilityPercent / 100));
  if (p >= 1) return null;
  const q = Math.max(p, MIN_BAND_PROBABILITY);
  return { min: expected * p, max: expected / q };
}
