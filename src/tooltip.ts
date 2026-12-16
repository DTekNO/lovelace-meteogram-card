/**
 * Shared tap/hover panel, drawn inside the chart svg.
 *
 * Kept in the svg rather than floated over it as HTML: it then shares the chart's
 * viewBox scaling and is cleared with the chart on every redraw, instead of needing its
 * own positioning maths and teardown. Used by the sun strip and the point readout.
 */
import * as d3 from "./d3-lite";

export interface TooltipOptions {
  /** CSS class of the group; the box and text get `<cls>-box` and `<cls>-text`. */
  cls: string;
  /** Horizontal limits the panel is kept inside (px, chart coordinates). */
  left: number;
  right: number;
  /** Corner radius, px. */
  radius?: number;
  padX?: number;
  lineHeight?: number;
}

export interface Tooltip {
  /**
   * Show `lines` centred on `cx` with its top edge at `top`. With a `key`, showing the
   * key that is already open closes the panel instead (tap again to dismiss).
   * Returns false when it closed.
   */
  show(key: string | null, lines: string | string[], cx: number, top: number): boolean;
  hide(): void;
  readonly openKey: string | null;
  readonly visible: boolean;
  /** Bring the panel above anything drawn after it. */
  raise(): void;
}

export function createTooltip(layer: d3.Selection<any, any, any, any>, o: TooltipOptions): Tooltip {
  const padX = o.padX ?? 6;
  const lineH = o.lineHeight ?? 18;
  const group = layer.append("g").attr("class", o.cls).style("display", "none");
  const box = group.append("rect").attr("class", `${o.cls}-box`).attr("rx", o.radius ?? 4);
  const text = group.append("text").attr("class", `${o.cls}-text`);
  let openKey: string | null = null;
  let visible = false;

  const hide = () => {
    group.style("display", "none");
    openKey = null;
    visible = false;
  };

  const show = (key: string | null, lines: string | string[], cx: number, top: number): boolean => {
    if (key !== null && visible && openKey === key) {
      hide();
      return false;
    }
    const list = Array.isArray(lines) ? lines : [lines];
    openKey = key;
    visible = true;
    // One tspan per line, each re-anchored at x below; textContent stays the plain
    // concatenation, which for a single line is exactly the label.
    text.selectAll("tspan").remove();
    group.style("display", null);
    list.forEach((line) => text.append("tspan").text(line));
    // Measured only once visible: getComputedTextLength reports 0 while display:none.
    let widest = 0;
    text.selectAll<SVGTSpanElement, unknown>("tspan").each(function () {
      widest = Math.max(widest, this.getComputedTextLength());
    });
    const w = widest + padX * 2;
    const h = list.length === 1 ? lineH : list.length * lineH + 4;
    // Clamped to the allowed span, so a panel at either end stays readable instead of
    // hanging off the card.
    const left = Math.max(o.left, Math.min(cx - w / 2, o.right - w));
    box.attr("x", left).attr("y", top).attr("width", w).attr("height", h);
    const baseline = list.length === 1 ? top + h - 5 : top + lineH - 3;
    text.attr("x", left + padX).attr("y", baseline);
    text.selectAll<SVGTSpanElement, unknown>("tspan")
      .attr("x", left + padX)
      .attr("y", (_d, i) => baseline + i * lineH);
    return true;
  };

  return {
    show,
    hide,
    get openKey() { return openKey; },
    get visible() { return visible; },
    raise() { group.raise(); },
  };
}
