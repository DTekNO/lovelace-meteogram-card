/**
 * The only D3 parts the card uses, re-exported from the individual modules so the bundle
 * does not carry the rest of D3. Import this as `import * as d3 from "./d3-lite"`.
 * `d3-transition` is imported for its side effect: it adds `selection.transition()`.
 */
import "d3-transition";

export { select } from "d3-selection";
export type { Selection } from "d3-selection";
export { scaleLinear } from "d3-scale";
export { line, curveLinearClosed, curveMonotoneX } from "d3-shape";
export { axisLeft, axisRight } from "d3-axis";
export { extent, max, min, range } from "d3-array";
export { format } from "d3-format";
export { easeCubicOut } from "d3-ease";
