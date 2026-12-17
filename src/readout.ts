/**
 * Pure logic for the point readout (tooltip): which forecast slot is under a pointer,
 * and what to say about it. No DOM, no D3 — the panel itself lives in tooltip.ts.
 *
 * Values are expected in the card's display units already (the chart plots them that
 * way); `units` only supplies the labels. Fields that are missing are omitted, never
 * shown as blanks or zeros.
 */
import type { MeteogramData } from "./types";
import { pressureTrend } from "./pressure-trend";

export interface SlotRef {
  index: number;
  t: Date;
  /** Length of the forecast interval this slot stands for, in hours. */
  spanHours: number;
}

export interface ReadoutUnits {
  temperature: string;
  pressure: string;
  windSpeed: string;
  precipitation: string;
}

export interface ReadoutRow {
  key: "time" | "condition" | "temperature" | "precipitation" | "wind" | "cloud" | "pressure" | "sun";
  label: string;
  value: string;
}

export interface ReadoutOptions {
  units: ReadoutUnits;
  /** Translation lookup: key and English fallback. */
  t: (key: string, english: string) => string;
  clock: (d: Date) => string;
  /** Formats a date for a slot that is not today, e.g. "Tue". Optional. */
  day?: (d: Date) => string;
  /** Whether the sun is up at the slot time; omitted when unknown. */
  daylight?: boolean;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Nearest slot to pixel `x`. `xs` holds each slot's x position (ascending); the last
 * entry is the right edge of the plot, not a forecast interval, but met.no does report
 * a point there, so it is selectable and reuses the previous slot's span.
 */
export function slotAtX(x: number, xs: number[], times: Date[]): SlotRef | null {
  const n = Math.min(xs.length, times.length);
  if (n === 0 || !Number.isFinite(x)) return null;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  const index = Math.abs(xs[lo] - x) <= Math.abs(xs[hi] - x) ? lo : hi;
  const next = index + 1 < n ? times[index + 1] : undefined;
  const prev = index > 0 ? times[index - 1] : undefined;
  let spanMs = next ? +next - +times[index] : prev ? +times[index] - +prev : 3600_000;
  if (!(spanMs > 0)) spanMs = 3600_000;
  return { index, t: times[index], spanHours: Math.round((spanMs / 3600_000) * 100) / 100 };
}

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

/** Compass point the wind blows *from* (met.no's convention) for a bearing in degrees. */
export function compassPoint(deg: number): string {
  return COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

const CONDITIONS: Record<string, string> = {
  clearsky: "Clear sky", fair: "Fair", partlycloudy: "Partly cloudy", cloudy: "Cloudy", fog: "Fog",
  rain: "Rain", lightrain: "Light rain", heavyrain: "Heavy rain",
  rainshowers: "Rain showers", lightrainshowers: "Light rain showers", heavyrainshowers: "Heavy rain showers",
  sleet: "Sleet", lightsleet: "Light sleet", heavysleet: "Heavy sleet",
  sleetshowers: "Sleet showers", lightsleetshowers: "Light sleet showers", heavysleetshowers: "Heavy sleet showers",
  snow: "Snow", lightsnow: "Light snow", heavysnow: "Heavy snow",
  snowshowers: "Snow showers", lightsnowshowers: "Light snow showers", heavysnowshowers: "Heavy snow showers",
  // Home Assistant entity conditions
  "clear-night": "Clear night", sunny: "Sunny", rainy: "Rainy", pouring: "Pouring", snowy: "Snowy",
  "snowy-rainy": "Snow and rain", lightning: "Lightning", "lightning-rainy": "Thunderstorm",
  hail: "Hail", windy: "Windy", "windy-variant": "Windy", exceptional: "Exceptional",
};

/** "lightrainshowersandthunder_day" -> { base: "lightrainshowers", thunder: true }. */
function parseSymbol(code: string): { base: string; thunder: boolean } {
  const bare = code.replace(/_(day|night|polartwilight)$/, "");
  const thunder = bare.endsWith("andthunder");
  return { base: thunder ? bare.slice(0, -"andthunder".length) : bare, thunder };
}

/** Condition text for a met.no symbol code or HA condition; "" when there is none. */
export function conditionText(code: string | undefined, t: ReadoutOptions["t"]): string {
  if (!code) return "";
  const { base, thunder } = parseSymbol(code);
  let text: string;
  if (base === "") text = "";
  else {
    const english = CONDITIONS[base] ?? (base.charAt(0).toUpperCase() + base.slice(1).replace(/[-_]/g, " "));
    text = t(`ui.card.meteogram.condition.${base}`, english);
  }
  if (thunder) {
    const th = t("ui.card.meteogram.condition.thunder", "thunder");
    text = text ? `${text} ${t("ui.card.meteogram.condition.and", "and")} ${th}` : th;
  }
  return text;
}

const fmt = (v: number, digits: number) => (Math.round(v * 10 ** digits) / 10 ** digits).toString();

/** Time label: "14:00" for hourly slots, "14:00–20:00" for a longer interval. */
export function slotTimeText(slot: SlotRef, o: Pick<ReadoutOptions, "clock" | "day">): string {
  const start = o.day ? `${o.day(slot.t)} ${o.clock(slot.t)}` : o.clock(slot.t);
  if (slot.spanHours <= 1) return start;
  return `${start}–${o.clock(new Date(+slot.t + slot.spanHours * 3600_000))}`;
}

/** Ordered rows describing slot `slot.index`. Fields without data are left out. */
export function describeSlot(data: MeteogramData, slot: SlotRef, o: ReadoutOptions): ReadoutRow[] {
  const i = slot.index;
  const L = (key: string, english: string) => o.t(`ui.card.meteogram.readout.${key}`, english);
  const rows: ReadoutRow[] = [{ key: "time", label: L("time", "Time"), value: slotTimeText(slot, o) }];

  const cond = conditionText(data.symbolCode?.[i], o.t);
  if (cond) rows.push({ key: "condition", label: L("condition", "Conditions"), value: cond });

  const temp = data.temperature?.[i];
  if (isNum(temp)) rows.push({ key: "temperature", label: L("temperature", "Temperature"),
    value: `${fmt(temp, 1)} ${o.units.temperature}` });

  // The last position is the plot's right edge: it has no interval, so no rain total.
  const rain = data.rain?.[i];
  if (isNum(rain) && i < data.time.length - 1) {
    const lo = data.rainMin?.[i];
    const hi = data.rainMax?.[i];
    const u = o.units.precipitation;
    const d = u === "in" ? 2 : 1;
    // Always a rate, so a 1 h, 3 h or 6 h slot reads on the same scale; a folded slot
    // also says what it adds up to.
    let value = `${fmt(rain, d)} ${u}/h`;
    if (isNum(lo) && isNum(hi) && lo >= 0 && lo <= hi && hi > lo) {
      value += ` (${fmt(lo, d)}–${fmt(hi, d)} ${u}/h)`;
    }
    if (slot.spanHours >= 1.5) {
      value += `, ${fmt(rain * slot.spanHours, d)} ${u} ${L("in", "in")} ${fmt(slot.spanHours, 0)} h`;
    }
    rows.push({ key: "precipitation", label: L("precipitation", "Precipitation"), value });
  }

  const ws = data.windSpeed?.[i];
  if (isNum(ws)) {
    const u = o.units.windSpeed;
    let value = `${fmt(ws, 1)} ${u}`;
    const gust = data.windGust?.[i];
    if (isNum(gust) && gust > ws) value += `, ${L("gusts", "gusts")} ${fmt(gust, 1)} ${u}`;
    const dir = data.windDirection?.[i];
    // Direction is where the wind comes FROM, the meteorological convention.
    if (isNum(dir)) value += `, ${L("from", "from")} ${compassPoint(dir)} (${Math.round(((dir % 360) + 360) % 360)}°)`;
    rows.push({ key: "wind", label: L("wind", "Wind"), value });
  }

  const cc = data.cloudCover?.[i];
  if (isNum(cc)) rows.push({ key: "cloud", label: L("cloud", "Cloud cover"), value: `${Math.round(cc)} %` });

  const p = data.pressure?.[i];
  if (isNum(p)) {
    const inHg = o.units.pressure === "inHg";
    let value = `${fmt(p, inHg ? 2 : 0)} ${o.units.pressure}`;
    // Compact trend: arrow and change over 3 h, with the word for the conventional calls.
    const tr = pressureTrend(data.time, data.pressure, i, inHg ? 0.02953 : 1);
    if (tr) {
      const arrow = tr.dir < 0 ? "↓" : tr.dir > 0 ? "↑" : "→";
      const word = tr.dir < 0 ? L("falling", "falling") : tr.dir > 0 ? L("rising", "rising") : L("steady", "steady");
      const d = fmt(Math.abs(tr.delta), inHg ? 2 : 1);
      value += `, ${arrow} ${tr.dir === 0 ? "" : (tr.delta < 0 ? "−" : "+")}${d} ${o.units.pressure}/3 h (${word})`;
    }
    rows.push({ key: "pressure", label: L("pressure", "Pressure"), value });
  }

  if (typeof o.daylight === "boolean") {
    rows.push({ key: "sun", label: L("sun", "Sun"),
      value: o.daylight ? L("daylight", "Daylight") : L("night", "Night") });
  }
  return rows;
}

/** Rows as display lines: the time first as a heading line, the rest "Label: value". */
export function readoutLines(rows: ReadoutRow[]): string[] {
  return rows.map((r) => (r.key === "time" ? r.value : `${r.label}: ${r.value}`));
}

/** Index of the slot at exactly `ms` (epoch ms), or -1 when that hour is not in the window. */
export function indexOfTime(ms: number | null, times: Date[]): number {
  if (ms === null) return -1;
  return times.findIndex((d) => +d === ms);
}

/** Keyboard step: ←/→ by one slot, Home/End to the ends; null for any other key. */
export function stepIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  const last = count - 1;
  switch (key) {
    case "ArrowLeft": return Math.max(0, current - 1);
    case "ArrowRight": return Math.min(last, current + 1);
    case "Home": return 0;
    case "End": return last;
    default: return null;
  }
}
