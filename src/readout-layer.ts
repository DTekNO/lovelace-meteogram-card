/**
 * The interactive layer of the point readout: a transparent hit area over the plot, a
 * thin guide line, markers on the curves and the shared panel (tooltip.ts).
 *
 * What is said about a slot lives in readout.ts; this file is only the wiring from
 * pointer and keyboard to that text. Everything it adds sits inside one svg layer that
 * the caller clears on each redraw, so no listener outlives the chart: they are all on
 * elements of that layer, except one namespaced click on the root svg (replaced, never
 * stacked, by the next draw).
 */
import * as d3 from "./d3-lite";
import { createTooltip } from "./tooltip";
import { indexOfTime, slotAtX, stepIndex, type SlotRef } from "./readout";

/** Survives redraws; owned by the card. Time, not index: the window moves under it. */
export interface ReadoutState {
  pinnedMs: number | null;
  /** The hit area has keyboard focus; kept here because a redraw may remove the element
   *  (and with it the focus) before the next layer gets to look. */
  focused: boolean;
}

export interface ReadoutLayerArgs {
  /** Empty svg-level layer, drawn last so it is on top. */
  layer: d3.Selection<any, any, any, any>;
  state: ReadoutState;
  times: Date[];
  /** Pixel x of each slot, in svg coordinates. */
  xs: number[];
  plot: { left: number; right: number; top: number; bottom: number };
  /** One array per curve: pixel y of each slot, null where the curve has no value. */
  curves: (number | null)[][];
  describe: (slot: SlotRef) => string[];
  /** Mirrors the panel text for screen readers. */
  announce: (text: string) => void;
  label: string;
}

const HOVER_POINTERS = new Set(["mouse", "pen"]);

export function drawReadoutLayer(a: ReadoutLayerArgs): void {
  const { layer, state, times, xs, plot } = a;
  if (xs.length === 0) return;

  const guide = layer.append("line").attr("class", "readout-guide")
    .attr("y1", plot.top).attr("y2", plot.bottom).style("display", "none");
  const dots = a.curves.map(() =>
    layer.append("circle").attr("class", "readout-dot").attr("r", 3.5).style("display", "none"));
  const hit = layer.append("rect").attr("class", "readout-hit")
    .attr("x", plot.left).attr("y", plot.top)
    .attr("width", plot.right - plot.left).attr("height", plot.bottom - plot.top)
    // The panel is the dismissal target of a tap elsewhere; the area keeps vertical
    // scrolling, so a swipe over the chart still scrolls the dashboard.
    .style("touch-action", "pan-y")
    .attr("tabindex", 0)
    .attr("role", "application")
    .attr("aria-label", a.label);
  const hitNode = hit.node() as SVGRectElement;
  const tip = createTooltip(layer, { cls: "readout-tip", left: plot.left, right: plot.right });

  let current = 0;      // slot last shown; where the keyboard starts from
  let open = false;

  const hide = () => {
    tip.hide();
    guide.style("display", "none");
    dots.forEach((d) => d.style("display", "none"));
    open = false;
  };

  const showSlot = (slot: SlotRef, announce: boolean) => {
    const cx = xs[slot.index];
    current = slot.index;
    open = true;
    guide.attr("x1", cx).attr("x2", cx).style("display", null);
    a.curves.forEach((ys, k) => {
      const y = ys[slot.index];
      if (typeof y === "number" && Number.isFinite(y)) {
        dots[k].attr("cx", cx).attr("cy", y).style("display", null);
      } else dots[k].style("display", "none");
    });
    const lines = a.describe(slot);
    tip.show(null, lines, cx, plot.top + 4);
    tip.raise();
    if (announce) a.announce(lines.join(". "));
  };

  const slotAt = (clientX: number): SlotRef | null => {
    const ctm = hitNode.getScreenCTM();
    if (!ctm) return null;
    const svgEl = hitNode.ownerSVGElement!;
    const pt = svgEl.createSVGPoint();
    pt.x = clientX;
    pt.y = 0;
    return slotAtX(pt.matrixTransform(ctm.inverse()).x, xs, times);
  };

  const pin = (slot: SlotRef, announce = true) => {
    state.pinnedMs = +slot.t;
    showSlot(slot, announce);
  };
  const unpin = () => {
    state.pinnedMs = null;
    hide();
  };

  hit.on("pointermove", (e: PointerEvent) => {
    if (!HOVER_POINTERS.has(e.pointerType) || state.pinnedMs !== null) return;
    const slot = slotAt(e.clientX);
    if (slot) showSlot(slot, false);
  });
  hit.on("pointerleave", (e: PointerEvent) => {
    if (HOVER_POINTERS.has(e.pointerType) && state.pinnedMs === null) hide();
  });
  hit.on("click", (e: MouseEvent) => {
    const slot = slotAt(e.clientX);
    if (!slot) return;
    // Tapping the pinned hour again lets go of it.
    if (state.pinnedMs === +slot.t) unpin();
    else pin(slot);
  });
  hit.on("focus", () => { state.focused = true; });
  // A redraw removes the focused element, and that blurs it too, so a blur alone is not
  // the user leaving. They have left when focus has gone to some other element; focus
  // that has gone nowhere (the element was removed) is kept to be restored.
  hit.on("blur", () => setTimeout(() => {
    const ae = document.activeElement;
    const host = (hitNode.getRootNode() as ShadowRoot).host;
    if (ae && ae !== document.body && ae !== host) state.focused = false;
  }, 0));
  hit.on("keydown", (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (open || state.pinnedMs !== null) {
        e.preventDefault();
        unpin();
      }
      return;
    }
    // The first key press only opens the panel (at the start, or the end for End);
    // after that the keys move it.
    const next = stepIndex(e.key, current, times.length);
    if (next === null) return;
    e.preventDefault();
    const target = open ? next : e.key === "End" ? times.length - 1 : 0;
    const span = slotAtX(xs[target], xs, times);
    if (span) pin(span);
  });

  // A tap anywhere else on the chart lets go too. Namespaced: replaces last draw's.
  const root = hitNode.ownerSVGElement;
  if (root) {
    d3.select(root).on("click.readout", (e: MouseEvent) => {
      if (e.target !== hitNode && state.pinnedMs !== null) unpin();
    });
  }

  // The pinned hour follows the window; when it has left it, the panel closes rather
  // than silently pointing at another hour.
  if (state.pinnedMs !== null) {
    const i = indexOfTime(state.pinnedMs, times);
    const slot = i >= 0 ? slotAtX(xs[i], xs, times) : null;
    if (slot) showSlot(slot, false);
    else state.pinnedMs = null;
  }
  if (state.focused) {
    // A chart drawn beside the old one is still hidden when this runs, and a hidden
    // element cannot take focus: try again each frame for a short while.
    const regain = (left: number) => {
      if (!hitNode.isConnected) return;
      hitNode.focus({ preventScroll: true });
      const owner = hitNode.getRootNode() as Document | ShadowRoot;
      if (owner.activeElement !== hitNode && left > 0) requestAnimationFrame(() => regain(left - 1));
    };
    regain(40);
  }
}
