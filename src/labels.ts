/**
 * Value labels on the temperature curve (Phase 5.2/5.3), as pure functions.
 *
 * `pickLabelPoints` decides WHICH points deserve a number: the current value and each
 * day's high and low. `placeLabels` decides WHERE each goes: a label is tried on its
 * preferred side of the curve (below a crest, above a trough), then the other side, and
 * dropped if every position collides with an icon, another label or the plot edge.
 */

export interface Box { x: number; y: number; w: number; h: number }

export type LabelKind = "now" | "high" | "low";

export interface LabelPoint {
  /** Index into the series. */
  i: number;
  kind: LabelKind;
  value: number;
}

/**
 * The points to label: slot 0 (current value) and the highest and lowest slot of every
 * local calendar day. A day's extreme is skipped when it is the current slot or lies
 * within two slots of it, and when high and low would be the same value.
 */
export function pickLabelPoints(time: Date[], temps: (number | null)[]): LabelPoint[] {
  const out: LabelPoint[] = [];
  const first = temps.findIndex((v) => v !== null);
  if (first === -1) return out;
  out.push({ i: first, kind: "now", value: temps[first] as number });

  const days = new Map<string, number[]>();
  time.forEach((t, i) => {
    if (temps[i] === null || temps[i] === undefined) return;
    const key = `${t.getFullYear()}-${t.getMonth()}-${t.getDate()}`;
    const list = days.get(key);
    if (list) list.push(i); else days.set(key, [i]);
  });
  for (const idx of days.values()) {
    if (idx.length < 3) continue; // a sliver of a day says nothing
    let hi = idx[0];
    let lo = idx[0];
    for (const i of idx) {
      if ((temps[i] as number) > (temps[hi] as number)) hi = i;
      if ((temps[i] as number) < (temps[lo] as number)) lo = i;
    }
    if (temps[hi] === temps[lo]) continue;
    if (Math.abs(hi - first) > 2) out.push({ i: hi, kind: "high", value: temps[hi] as number });
    if (Math.abs(lo - first) > 2) out.push({ i: lo, kind: "low", value: temps[lo] as number });
  }
  return out.sort((a, b) => a.i - b.i);
}

export interface PlacedLabel extends LabelPoint {
  box: Box;
  /** Baseline y for the text. */
  textY: number;
}

const overlaps = (a: Box, b: Box, pad = 2) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/**
 * Place labels. `px`/`py` give each point's screen position; `obstacles` are the icon
 * boxes. Labels are placed in order of importance (now, then highs, then lows), so when
 * space runs out the least important are the ones dropped.
 */
export function placeLabels(
  points: LabelPoint[],
  px: (i: number) => number,
  py: (i: number) => number,
  obstacles: Box[],
  bounds: Box,
  textWidth: (text: string) => number,
  height = 13
): PlacedLabel[] {
  const rank = { now: 0, high: 1, low: 2 } as const;
  const ordered = [...points].sort((a, b) => rank[a.kind] - rank[b.kind]);
  const placed: PlacedLabel[] = [];
  for (const p of ordered) {
    const w = textWidth(`${Math.round(p.value)}°`);
    const cx = px(p.i);
    const cy = py(p.i);
    // Below a crest and above a trough, i.e. on the inside of the turn.
    const above = cy - 5 - height;
    const below = cy + 5;
    const near = p.kind === "high" ? [below, above] : [above, below];
    // Then one label-height further out on either side, before giving up.
    const far = p.kind === "high" ? [below + height + 2, above - height - 2] : [above - height - 2, below + height + 2];
    const tries = [...near, ...far];
    for (const y of tries) {
      // Shifted sideways rather than dropped when it would poke out of the plot.
      const bx = Math.min(Math.max(cx - w / 2, bounds.x), bounds.x + bounds.w - w);
      const box: Box = { x: bx, y, w, h: height };
      if (box.y < bounds.y || box.y + box.h > bounds.y + bounds.h) continue;
      if (obstacles.some((o) => overlaps(box, o))) continue;
      if (placed.some((o) => overlaps(box, o.box))) continue;
      placed.push({ ...p, box, textY: y + height - 3 });
      break;
    }
    // The current value is the one number that must not be dropped: as a last resort it
    // goes on the inside of the turn even over an icon (the icon in dense mode gives way).
    if (p.kind === "now" && !placed.some((o) => o.i === p.i)) {
      for (const y of tries) {
        const bx = Math.min(Math.max(cx - w / 2, bounds.x), bounds.x + bounds.w - w);
        const box: Box = { x: bx, y, w, h: height };
        if (box.y < bounds.y || box.y + box.h > bounds.y + bounds.h) continue;
        if (placed.some((o) => overlaps(box, o.box))) continue;
        placed.push({ ...p, box, textY: y + height - 3 });
        break;
      }
    }
  }
  return placed.sort((a, b) => a.i - b.i);
}
