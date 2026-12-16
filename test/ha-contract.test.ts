import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WeatherEntityAPI } from "../src/weather-entity";
import recorded from "./fixtures/ha-subscribe-forecast.json";

/**
 * Contract test (Phase 10.5): what the card sends to Home Assistant and how it reads the
 * answer, using a recorded `weather/subscribe_forecast` exchange. If HA changes the message
 * or the field names, this is where it shows. No network: the connection is a stub.
 */
describe("HA weather/subscribe_forecast contract", () => {
  const store: Record<string, string> = {};
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v; },
      removeItem: (k: string) => { delete store[k]; },
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); for (const k of Object.keys(store)) delete store[k]; });

  function setup() {
    let push: (e: unknown) => void = () => {};
    const sent: unknown[] = [];
    const unsub = vi.fn();
    const hass = {
      states: { "weather.home": { attributes: recorded.state.attributes } },
      connection: {
        subscribeMessage: (cb: (e: unknown) => void, msg: unknown) => { push = cb; sent.push(msg); return Promise.resolve(unsub); },
      },
    };
    const redraw = vi.fn();
    const api = new WeatherEntityAPI(hass, "weather.home", { hass, _scheduleDrawMeteogram: redraw }, "test");
    return { api, sent, push: (e: unknown) => push(e), redraw, unsub };
  }

  it("asks for the hourly forecast of the entity, with exactly the recorded message", () => {
    expect(setup().sent).toEqual([recorded.request]);
  });

  it("turns the recorded event into forecast arrays and asks for a redraw", () => {
    const { api, push, redraw } = setup();
    push(recorded.event);
    const d = api.getForecastData()!;
    expect(d.time.map((t) => t.toISOString())).toEqual(
      ["2026-12-16T12:00:00.000Z", "2026-12-16T13:00:00.000Z", "2026-12-16T14:00:00.000Z"]);
    expect(d.temperature).toEqual([3.4, 3.1, 2.9]);
    expect(d.rain).toEqual([0, 0.6, null]);
    expect(d.rainMin).toEqual([null, 0.2, null]);
    expect(d.rainMax).toEqual([null, 1.1, null]);
    expect(d.windSpeed).toEqual([14.4, 18, null]);
    expect(d.windDirection).toEqual([250, 260, null]);
    expect(d.windGust).toEqual([28.8, null, null]);
    expect(d.cloudCover).toEqual([88, 100, null]);
    expect(d.pressure).toEqual([1011.2, 1010.8, null]);
    expect(d.symbolCode).toEqual(["cloudy", "rainy", "partlycloudy"]);
    expect(d.units).toMatchObject({ temperature: "°C", pressure: "hPa", windSpeed: "km/h", precipitation: "mm" });
    expect(redraw).toHaveBeenCalled();
  });

  it("every series has one entry per hour (the renderer indexes them together)", () => {
    const { api, push } = setup();
    push(recorded.event);
    const d = api.getForecastData()!;
    for (const k of ["temperature", "rain", "rainMin", "rainMax", "cloudCover", "windSpeed",
      "windDirection", "windGust", "symbolCode", "pressure"] as const) {
      expect(d[k], k).toHaveLength(d.time.length);
    }
  });

  it("ignores an event without a forecast array (no throw, no data)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { api, push } = setup();
    push({ type: "hourly" });
    expect(api.getForecastData()).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
