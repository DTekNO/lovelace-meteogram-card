/**
 * Config normalisation: one pure place that turns whatever the YAML held into the
 * values the card runs on.
 *
 * It reads legacy keys (`focussed`, the old `--meteogram-*-dark` style keys), fills the
 * defaults the card and the editor share (CARD_DEFAULTS), and collects friendly warnings
 * for values it had to replace. It never throws: Home Assistant treats a throw from
 * setConfig as a broken card, and the editor must keep working while a value is half
 * typed. Coordinates are left alone: truncation to 4 decimals belongs to WeatherAPI.
 */
import { parseResolution } from "./resolution";
import type { MeteogramCardConfig, MeteogramStyleConfig } from "./types";

/** What the card does when a key is absent. The editor merges these into the form data. */
export const CARD_DEFAULTS: MeteogramCardConfig = {
    show_cloud_cover: true,
    show_pressure: false,
    show_precipitation: true,
    show_weather_icons: true,
    dense_weather_icons: true,
    show_wind: true,
    show_sun: true,
    tooltip: true,
    display_mode: "full",
    meteogram_hours: "48h",
    resolution: "auto",
    aspect_ratio: "16:9",
    layout_mode: "sections",
    animate: true,
};

export type DisplayMode = "full" | "core" | "focussed";
export type LayoutMode = "sections" | "panel" | "grid";

export interface NormalisedConfig {
    show_cloud_cover: boolean;
    show_pressure: boolean;
    show_precipitation: boolean;
    show_weather_icons: boolean;
    dense_weather_icons: boolean;
    show_wind: boolean;
    show_sun: boolean;
    tooltip: boolean;
    animate: boolean;
    display_mode: DisplayMode;
    meteogram_hours: string | number;
    resolution: "auto" | "hourly" | "6h";
    aspect_ratio: string;
    layout_mode: LayoutMode;
    styles: MeteogramStyleConfig;
    /** Plain-language notes about values that were replaced or ignored. */
    warnings: string[];
}

const DISPLAY_MODES = ["full", "core", "focussed"];
const LAYOUT_MODES = ["sections", "panel", "grid"];
const REMOVED_KEYS: Record<string, string> = {
    show_rain: "show_precipitation",
    meteogram_length: "meteogram_hours",
};

/** `--meteogram-x-dark` style keys become `modes.dark.meteogram-x`. */
export function normaliseStyles(styles: unknown): MeteogramStyleConfig {
    if (!styles || typeof styles !== "object" || Array.isArray(styles)) return {} as MeteogramStyleConfig;
    const out: Record<string, any> = {};
    const dark: Record<string, string> = {};
    for (const [k, v] of Object.entries(styles as Record<string, unknown>)) {
        if (k === "modes") continue;
        if (typeof v !== "string" && typeof v !== "number") continue;
        if (/-dark$/.test(k)) dark[k.replace(/-dark$/, "")] = String(v);
        else out[k] = v;
    }
    const modes = (styles as any).modes;
    if (modes && typeof modes === "object") {
        out.modes = { ...modes, dark: { ...dark, ...(modes.dark ?? {}) } };
    } else if (Object.keys(dark).length) {
        out.modes = { dark };
    }
    return out as MeteogramStyleConfig;
}

const bool = (v: unknown, d: boolean): boolean => (typeof v === "boolean" ? v : d);

export function normaliseConfig(raw: MeteogramCardConfig | null | undefined): NormalisedConfig {
    const c = (raw && typeof raw === "object" ? raw : {}) as MeteogramCardConfig & Record<string, unknown>;
    const warnings: string[] = [];

    for (const [old, now] of Object.entries(REMOVED_KEYS)) {
        if (c[old] !== undefined) warnings.push(`"${old}" is no longer read; use "${now}".`);
    }

    let display_mode: DisplayMode = CARD_DEFAULTS.display_mode as DisplayMode;
    if (typeof c.display_mode === "string") {
        if (DISPLAY_MODES.includes(c.display_mode)) display_mode = c.display_mode as DisplayMode;
        else warnings.push(`display_mode "${c.display_mode}" is not one of full, core, focussed; using full.`);
    } else if (typeof c.focussed === "boolean") {
        display_mode = c.focussed ? "focussed" : "full";
        warnings.push(`"focussed" is deprecated; use display_mode: ${display_mode}.`);
    }

    let layout_mode: LayoutMode = "sections";
    if (c.layout_mode !== undefined) {
        if (LAYOUT_MODES.includes(c.layout_mode as string)) layout_mode = c.layout_mode as LayoutMode;
        else warnings.push(`layout_mode "${String(c.layout_mode)}" is not one of sections, panel, grid; using sections.`);
    }

    if (c.resolution !== undefined && parseResolution(c.resolution) !== c.resolution) {
        warnings.push(`resolution "${String(c.resolution)}" is not one of auto, hourly, 6h; using auto.`);
    }

    return {
        show_cloud_cover: bool(c.show_cloud_cover, true),
        show_pressure: bool(c.show_pressure, false),
        show_precipitation: bool(c.show_precipitation, true),
        show_weather_icons: bool(c.show_weather_icons, true),
        dense_weather_icons: bool(c.dense_weather_icons, true),
        show_wind: bool(c.show_wind, true),
        show_sun: bool(c.show_sun, true),
        // Only an explicit false switches it off, as before.
        tooltip: c.tooltip !== false,
        animate: bool(c.animate, true),
        display_mode,
        meteogram_hours: c.meteogram_hours || (CARD_DEFAULTS.meteogram_hours as string),
        resolution: parseResolution(c.resolution),
        aspect_ratio: typeof c.aspect_ratio === "string" && c.aspect_ratio ? c.aspect_ratio : "16:9",
        layout_mode,
        styles: normaliseStyles(c.styles),
        warnings,
    };
}

/** The add-card dialog's starting config: the first weather entity, or nothing (met.no at the HA location). */
export function stubConfig(entities?: unknown): MeteogramCardConfig {
    const weather = Array.isArray(entities)
        ? entities.find((e) => typeof e === "string" && e.startsWith("weather."))
        : undefined;
    return weather ? { entity_id: weather } : {};
}

/** Sizing in the sections view. */
export const GRID_OPTIONS = { rows: 8, columns: "full", min_columns: 6, min_rows: 4, max_rows: 12 } as const;
