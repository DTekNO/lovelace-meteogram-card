import * as d3 from "../d3-lite";

/**
 * How long an animated change takes, in milliseconds.
 *
 * Exported because the card has to know it. Bars enter at height 0 and only reach their
 * real height when this transition ends, so a snapshot of the chart taken any earlier
 * serialises them flat — see the deferred capture in meteogram-card-class.
 */
export const ANIMATION_MS = 450;

/**
 * What a band drawer needs from the chart that owns it: the card (for layout state and
 * helpers) and whether this draw should animate. The chart implements it; the bands take
 * it as their first argument so each lives in its own module without a class.
 */
export interface ChartCtx {
    readonly card: any;
    readonly animating: boolean;
}

/**
 * A path that survives redraws and interpolates to its new shape.
 *
 * The third copy of this was one too many. Each of the temperature line, the
 * temperature line and the cloud band is a single element whose shape is the whole
 * content, so all three want exactly this: keep the element, and either move it or
 * set it outright.
 *
 * Interpolation only when the point count matches. d3 interpolates the `d` string,
 * which is smooth between two paths of the same shape and produces nonsense between
 * paths of different lengths, so a change of span sets the new shape directly.
 *
 * `init` runs only on the first draw, for attributes that never change afterwards.
 * It runs after `d` is set so the serialised attribute order matches what the
 * append-only code produced — the snapshot comparison is byte-level.
 */
export function persistentPath(ctx: ChartCtx, parent: any, cls: string, d: string, init?: (sel: any) => void): any {
    let sel = parent.select(`path.${cls}`);
    if (sel.empty()) {
        sel = parent.append("path").attr("class", cls).attr("d", d);
        init?.(sel);
        return sel;
    }
    const previous = sel.attr("d") ?? "";
    const sameShape =
        previous.split("L").length === d.split("L").length && previous !== d;
    if (ctx.animating && sameShape) {
        sel.transition().duration(ANIMATION_MS)
            .ease(d3.easeCubicOut).attr("d", d);
    } else {
        sel.attr("d", d);
    }
    return sel;
}

/** The arguments of a band drawer after its leading context. */
export type BandArgs<F> = F extends (ctx: ChartCtx, ...args: infer A) => any ? A : never;
