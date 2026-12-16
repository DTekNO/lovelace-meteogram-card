# Agent instructions — Meteogram Card

The single instruction file for any coding agent working in this repo, tool-neutral by
name because it is not written for one of them. `CLAUDE.md` at the root points here;
`.github/copilot-instructions.md` was a second, overlapping copy of much of this and has
been folded in and removed.

**Read *Rules for talking to met.no* before changing anything in the fetch path.** Those
rules are not style preferences and the cost of breaking one is paid by every user of the
card at once.

This document provides technical context about the Meteogram Card codebase for AI-assisted development. It captures key architectural decisions, implementation patterns, and debugging insights.

## Project Overview

**Meteogram Card** is a custom Home Assistant Lovelace card that displays weather forecasts as an interactive meteogram chart. It supports both Home Assistant weather entities and the Met.no API as data sources.

**Tech Stack:**
- TypeScript + Lit Element (Web Components)
- D3.js for SVG chart rendering
- Home Assistant Custom Card API
- localStorage for caching

## Architecture Patterns

### Data Sources

The card supports two data sources with different retrieval patterns:

#### 1. Weather Entity API (Modern HA 2023.9+)
**Subscription-Based Architecture:**
```typescript
// Primary: Real-time subscription updates
hass.connection.subscribeMessage(
  (msg) => this._handleForecastUpdate(msg),
  { type: 'weather/subscribe_forecast', entity_id, forecast_type: 'hourly' }
);

// Fallback: localStorage cache for offline/stale scenarios
// NO entity.attributes.forecast - this was removed in modern HA!
```

**Key Implementation Details:**
- **Subscription lifecycle**: Automatic pause when hidden, resume with freshness check
- **Data freshness**: Compares `entity.last_updated` vs cached timestamp on resume
- **Service calls**: Uses `weather.get_forecasts` for manual refresh when entity state is newer
- **Cache format**: `meteogram-card-entity-weather-cache` with per-entity timestamps

#### 2. Met.no API
**HTTP-Based with Caching:**
```typescript
// Direct API calls with extensive caching
const response = await fetch(apiUrl, {
  headers: { 'User-Agent': 'HomeAssistant/lovelace-meteogram-card github.com/...' }
});

// Cache format: metno-weather-cache with expiresAt timestamps
```

### Subscription Management

**Intelligent Pause/Resume System:**
```typescript
// Tab visibility changes
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    this._pauseWeatherSubscription('tab hidden');
  } else {
    this._resumeWeatherSubscription('tab visible');
  }
});

// Element visibility (IntersectionObserver)
// Pauses when scrolled out of view, resumes with freshness check
```

**Benefits:**
- Reduces CPU/battery usage for hidden tabs
- Ensures data is current when tab becomes visible
- Handles multiple cards efficiently

### Cache Management

**Two-Tier Cache System:**

#### Entity Cache
```typescript
// Storage key: 'meteogram-card-entity-weather-cache'
{
  [entityId: string]: {
    timestamp: number,      // Unix timestamp
    data: ForecastData      // Processed forecast arrays
  }
}
```

#### Met.no Cache
```typescript
// Storage key: 'metno-weather-cache'
{
  "forecast-data": {
    [locationKey: string]: {
      expiresAt: number,     // Unix timestamp
      lastModified?: string, // echoed back as If-Modified-Since; absent on pre-2026.11 entries
      data: ForecastData
    }
  }
}
```

**Cache Cleanup Strategy:**
- **Age-based**: Removes entries older than 24h
- **Validation**: Checks for required arrays on load/save
- **Corruption recovery**: Clears entire cache on JSON parse errors
- **Format migration**: Automatically converts old format entries
- **Startup cleanup**: Once-per-session comprehensive cleanup

**Required ForecastData Arrays:**
```typescript
['time', 'temperature', 'rain', 'rainMin', 'rainMax', 'snow', 
 'cloudCover', 'windSpeed', 'windGust', 'windDirection', 'symbolCode', 'pressure']
```

## Rules for talking to met.no

**These are not style preferences.** met.no's terms cap *the whole card* — every
installation together, not each user — at 20 requests per second. At roughly 59k
downloads the healthy steady state already sits within a factor of two of that ceiling,
so a regression here does not inconvenience one user: it gets the card banned for all of
them at once. Several of the rules below exist because the opposite was shipped at some
point and had to be found in production.

Where they live: `src/weather-api.ts` (fetching and cache), `src/api-status.ts` (timing),
`src/meteogram-card-class.ts` (the two timers). `test/fetch-guards.mjs` exists to protect
them and is the first thing to run after touching any of it.

1. **Never request before `Expires`.** The cache gate at the top of `getForecastData` is
   the primary control, and every fallback in `_expiryFrom` must err *long*. Fetching
   less often is always the safe direction.
2. **Truncate coordinates to 4 decimals** — in the `WeatherAPI` constructor, and nowhere
   else. Five or more is a 403 on newer met.no products, and full precision also defeats
   their edge cache by giving every installation a unique URL. It was written out at five
   call sites once, which is how it came to be missing from the one that built the URL.
3. **Send `If-Modified-Since`** from the stored `Last-Modified` whenever a forecast is
   held, and treat `304` as success: re-arm the expiry, keep the data. It is never an
   error, and must never throw when a forecast is in hand.
4. **Jitter every timer.** Refresh is expiry + 60–300 s, one-sided and never earlier.
   Retry is the backoff ±40%. A fixed offset synchronises every client in a coordinate
   cell, because met.no's edge hands them all one response carrying one absolute
   `Expires` — measured, two requests 195 s apart came back with an identical expiry.
5. **Failures escalate** — 5, 10, 20, 40, 60 minutes, reset on success. No fixed short
   retry anywhere in the fetch path.
6. **A failure path must never clear a rate limit.** This is the recurring bug in this
   file's history, in three separate forms: a 429 handler that cleared the throttle, a
   storage error treated as a fetch error, and a stale `apiExpiresAt` flooring the
   refresh delay at 60 s for the length of an outage.
7. **Honour a 429 for as long as it asks**, bounded. `_throttledUntil` is checked in both
   `getForecastData` and `_fetchWeatherDataFromAPI`, because a back-off one caller
   honours and another does not is no back-off at all.
8. **Always arm the next attempt.** A failure that still has cached data to draw
   *resolves* rather than throwing, so it never reaches a `catch`. If nothing schedules a
   retry the card freezes silently until the page is reloaded — which is exactly what
   happened, for as long as it took a user to report it.
9. **Serve stale rather than fetch harder.** During an outage draw the cached chart and
   say so on the attribution icon. Never shorten the cadence to recover sooner.
10. **Add no second path to met.no.** Everything goes through `getForecastData`; that is
    where the gates are, and a new `fetch` elsewhere bypasses all ten of these.
11. **Send no request header beyond the CORS safelist.** This one has now been discovered
    the hard way twice — once in 2025, and again in 2026.11.1, which had to be withdrawn.
    See *The CORS wall* below before touching `headers` in `_fetchWeatherDataFromAPI`.

### The CORS wall

The card fetches met.no **cross-origin from the browser**, and that constrains the
request far more tightly than the terms alone suggest. Three separate mechanisms, and
confusing them is what wasted the time:

- **Forbidden header names.** `User-Agent` and `Origin` cannot be set by script at all —
  `fetch` ignores them and the browser supplies its own. The `'Origin': …` line that was
  in `headers` for years did nothing. So the card cannot identify itself to met.no the
  way their terms ask, and no amount of effort will change that.
- **The CORS safelist.** Only `Accept`, `Accept-Language`, `Content-Language`,
  `Content-Type` and `Range` may be sent without turning the request into a *preflighted*
  one. Anything else — `If-Modified-Since`, `If-None-Match`, an API key, a custom
  diagnostic header — triggers an `OPTIONS` first.
- **met.no does not answer preflight.** Their terms say so, and measuring confirms it:
  `OPTIONS` on the forecast endpoint returns `204` with **no `Access-Control-Allow-*`
  headers at all**. With no `Access-Control-Allow-Headers` the browser refuses to send
  the real request, so the card never reaches met.no and sees a bare `TypeError: Failed
  to fetch` **with no HTTP status** — which reads like a network fault and sends you
  looking in the wrong place.

2026.11.1 added `If-Modified-Since` because the terms ask for conditional requests. It
broke every client that had a cached forecast, and only those: the header was attached
only once a forecast was held, so the first fetch after installing succeeded and every
one afterwards failed. `nonSafelistedHeaders()` now strips anything that would preflight,
and `test/error-report.test.ts` asserts the safelist by name.

**Blast radius, which is worth knowing before panicking.** Only the direct met.no path is
exposed to any of this. A card pointed at a Home Assistant `weather` entity fetches
through HA's own server, where none of these rules apply — so an outage or a CORS
mistake hits only users on the direct API, who are mostly those without the met
integration set up. It is one more reason to recommend entity mode.

**Verifying anything in this area.** A stubbed `fetch` and a `curl` both pass while being
completely blind to CORS, and in 2026.11.1 both did. The unit tests stub `fetch`, which
can prove what the card does *with* a response and never that the request was allowed to
leave the browser; `curl` is not a browser and is not subject to CORS at all. **Only a
real browser making a real cross-origin request proves the transport.** Short of that,
assert the header set directly — which is what the safelist test does, and it is cheap.

**Before changing the cadence**, work the fleet arithmetic rather than reasoning about
one card: requests/hour per open view × concurrently open views. One view is ~1.82 req/h
(a ~32 min window plus the spread), and the 20 req/s ceiling is crossed at roughly 39,500
open views.

**Not fixable in this codebase**, so do not try: the header limits above, and
`ha-form`'s 24px row margin, which lives in its own shadow root with no custom property
behind it — editor row spacing cannot be changed from a card at all.

**Gotcha when testing:** the Playwright tests in `test/*.mjs` load `dist/`, not `src/`.
Run `npm run build` before them or you will be testing the previous build — the symptom
is assertions failing against error text or a card version you have already changed.

## Chart Rendering

### Temperature Gradient Feature

**Dynamic Color Gradient:**
```typescript
// Creates SVG linear gradient from blue (cold) to red (warm)
const gradient = defs.append("linearGradient")
  .attr("id", gradientId)
  .attr("y1", "100%")  // Bottom = cold
  .attr("y2", "0%");   // Top = warm

// Calculate freezing point position
const freezingPercent = ((0 - tempMin) / (tempMax - tempMin)) * 100;

// Gradient stops: blue → light blue → neutral → orange → red
```

**Backwards Compatibility:**
```typescript
// Check if user has custom color set
const customColor = getComputedStyle(card).getPropertyValue('--meteogram-temp-line-color');
if (customColor?.trim()) {
  tempPath.style("stroke", customColor);  // Use custom color
} else {
  tempPath.attr("stroke", `url(#${gradientId})`);  // Use gradient
}
```

### CSS Variable System

**New Format (v3.2.0+):**
```yaml
styles:
  meteogram-grid-color: "#1976d2"
  modes:
    dark:
      meteogram-grid-color: "#444"
```

**Old Format (deprecated):**
```yaml
styles:
  --meteogram-grid-color: "#1976d2"
  --meteogram-grid-color-dark: "#444"
```

**Implementation Note:** CSS only sets `stroke-width` and `fill` for `.temp-line`. The stroke color is applied conditionally in JavaScript to allow gradient to work.

### Wind Barb Rendering

**Mixed-Resolution Data Handling:**

Met.no forecasts transition from hourly data (0-48h) to 6-hourly data (48h+), requiring adaptive rendering:

```typescript
// Detect transition by checking time intervals
const intervals: number[] = [];
for (let i = 1; i < N; i++) {
  const intervalHours = (time[i].getTime() - time[i-1].getTime()) / (1000 * 60 * 60);
  intervals.push(intervalHours);
}

// Find where interval jumps from ~1h to 6h
let transitionIdx = N;
for (let i = 1; i < intervals.length; i++) {
  if (intervals[i-1] < 3 && intervals[i] >= 4) {
    transitionIdx = i;
    break;
  }
}
```

**Rendering Strategy:**

1. **High-resolution section (hourly data):**
   - Find even-hour indices: `time[i].getHours() % 2 === 0`
   - Place wind barbs between consecutive even hours
   - Results in barbs every 2 hours

2. **Low-resolution section (6-hourly data):**
   - Use every other data point: `i % 2 === 0`
   - Place wind barbs directly at data points
   - Results in barbs every 12 hours
   - **Timezone-agnostic**: Index-based, not time-based

**Data Availability Check:**
```typescript
// CRITICAL: Check BOTH speed AND direction
this._dataAvailability.wind =
  Array.isArray(data.windSpeed) &&
  data.windSpeed.some((val) => val !== null && typeof val === "number") &&
  Array.isArray(data.windDirection) &&
  data.windDirection.some((val) => val !== null && typeof val === "number");
```

**Why This Matters:**
- Wind barbs require both speed and direction to render
- Previously only checked `windSpeed`, causing barbs to disappear when `windDirection` was present but `windGust` was null
- The rendering code in `src/bands/wind.ts` skips if either is missing:
  ```typescript
  if (typeof speed !== 'number' || typeof dir !== 'number' || isNaN(speed) || isNaN(dir)) continue;
  ```

**Responsive Behavior:**
- Normal screens: Show all calculated positions
- Narrow screens (`width < 400`):
  - Hourly section: Skip odd indices (every 4 hours)
  - 6-hourly section: Show every 4th point (every 24 hours)

**Wind Speed Conversions:**
- All speeds converted to knots for barb calculation (meteorological standard)
- Barb length scales with speed using `d3.scaleLinear()`
- Domain: `[0, max(15, maxWindSpeed)]`
- Range: `[18-23, 30-38]` pixels based on screen width

**Gust Handling:**
- Gusts drawn as orange feathers on left side of barb
- Only shown when `gust > sustainedSpeed`
- Gracefully handles null gusts (common after 48h):
  ```typescript
  const gustInKnots = typeof gust === 'number' && !isNaN(gust) 
    ? convertWindSpeed(gust, windSpeedUnit, "kt") 
    : null;
  ```

## Debug Logging System

**Three-Tier Approach:**

### 1. Instance Methods
```typescript
class MeteogramCard {
  debug: boolean;  // From config
  
  private _debugLog(...args: any[]): void {
    if (this.debug) {
      console.debug(...args);
    }
  }
}
```

### 2. Static Methods
```typescript
static cleanup(): void {
  if (localStorage.getItem('meteogram-debug') === 'true') {
    console.debug('Cleanup triggered');
  }
}
```

### 3. Startup Functions
```typescript
function initialize() {
  if (localStorage.getItem('meteogram-debug') === 'true') {
    console.debug('Initializing card');
  }
}
```

**Activation:**
- Config option: `debug: true` (instance methods)
- localStorage: Set `meteogram-debug` = `'true'` (static/startup)
- Beta versions: Diagnostics panel visible when version contains "beta"

## Common Pitfalls

### 1. Modern HA Entity Attributes
❌ **Never do this:**
```typescript
const forecast = entity.attributes.forecast;  // Doesn't exist in HA 2023.9+
```

✅ **Do this instead:**
```typescript
// Use subscription for real-time data
connection.subscribeMessage(handler, { type: 'weather/subscribe_forecast' });

// Or service call for one-time fetch
hass.callService('weather', 'get_forecasts', { entity_id, type: 'hourly' });
```

### 2. CSS Variable Overrides
❌ **This breaks gradients:**
```css
.temp-line {
  stroke: var(--meteogram-temp-line-color, orange);  /* Fallback always applies! */
}
```

✅ **Do this instead:**
```css
.temp-line {
  stroke-width: 3;
  fill: none;
  /* No stroke - applied in JavaScript conditionally */
}
```

### 3. Cache Corruption
❌ **Don't assume cache is valid:**
```typescript
const cache = JSON.parse(localStorage.getItem('key'));
return cache.data;  // Might be corrupted/incomplete
```

✅ **Always validate:**
```typescript
try {
  const cache = JSON.parse(localStorage.getItem('key'));
  if (!cache?.data?.time?.length) {
    throw new Error('Invalid cache structure');
  }
  return cache.data;
} catch (e) {
  localStorage.removeItem('key');
  return null;
}
```

### 4. Gradient coordinate space
❌ `gradientUnits="objectBoundingBox"` centres the gradient on the bounding box, not on
the temperature scale, so 0 °C lands in the wrong place.

✅ Use `gradientUnits="userSpaceOnUse"` with Y coordinates taken from `yTemp`.

### 5. Subscriptions left running
❌ Leaving a forecast subscription active while the card is hidden burns CPU and battery
for a chart nobody is looking at.

✅ Pause on `document.visibilitychange`, resume with a freshness check.

### 6. Curve type
❌ `d3.curveLinear` gives a visibly kinked temperature line.

✅ `d3.curveMonotoneX` — smooth, and monotone so it cannot overshoot between points.

## Code Style

**Strict null handling.** Temperature arrays carry real `null`s for missing hours, and
`|| 0` turns a gap into a reading of zero degrees:

```typescript
const temp = temperature[i];
return temp !== null ? yTemp(temp) : 0;   // not: yTemp(temperature[i] || 0)
```

**Validate before reaching in.** Anything out of `localStorage` is untrusted:

```typescript
if (!cache?.data?.time?.length || !cache.data.temperature?.length) {
  throw new Error('Invalid cache structure');
}
```

**Naming.** Private members are prefixed with `_`; public ones are not.

**D3.** Bundled, and only the parts in use: `src/d3-lite.ts` re-exports them from the single `d3-*` packages and every file does `import * as d3 from "./d3-lite"` (add a function there before using it), not a global; there is no loader. Remember SVG's Y axis runs downward, so
a higher temperature is a *lower* Y: `yTemp.range()` is `[chartHeight, 0]`.

**Log prefixes**, so a filtered console still reads: 🎨 rendering, ✅ success,
⚠️ warning, ❌ error, 🔄 cache, 📡 API or subscription.

## When writing new code

1. Validate data structures before reaching into them.
2. Handle `null` explicitly in weather data — a missing hour is not zero.
3. Use the types in `types.ts`; avoid `any`.
4. Include debug logging with the prefixes above.
5. Test gradients across all three cases: wholly above 0 °C, wholly below, and spanning it.
6. Check custom CSS variables before applying defaults.
7. Clean up in `disconnectedCallback` — timers especially, or a replaced card keeps fetching.
8. Obey *Rules for talking to met.no* for anything touching the fetch path.

## Development Workflow

### Build Commands
```bash
npm run build:dev   # Development build with watch mode
npm run build       # Production build (minified)
```

### Testing Checklist
- [ ] Test with weather entity (modern HA 2023.9+)
- [ ] Test with Met.no API (no entity)
- [ ] Test tab visibility pause/resume
- [ ] Test cache cleanup after 24h
- [ ] Test with `debug: true` config
- [ ] Test gradient with/without custom color
- [ ] Test dark mode theme switching
- [ ] Verify localStorage cache format

### Debug Logging Patterns

**Temperature Gradient:**
```
🎨 Creating temperature gradient with ID: temp-gradient-abc123
🎨 Temperature domain: [-5°, 15°]
🎨 Freezing point position (before clamp): 25.0%
🎨 Freezing point position (after clamp): 25.0%
🎨 Gradient stops created: [{offset: "0%", color: "#0066cc"}, ...]
✅ No custom --meteogram-temp-line-color set, using gradient
✅ Gradient element #temp-gradient-abc123 successfully added to DOM
✅ Gradient has 5 stops
```

**Cache Operations:**
```
[WeatherEntityAPI] Cleaned up 2 old and 1 invalid entity cache entries
[WeatherAPI] Cleaned up 3 old and 0 invalid cache entries
[WeatherEntityAPI] Cached data missing required arrays: windGust, symbolCode
[WeatherAPI] Corrupted cache JSON, clearing metno-weather-cache
```

**Subscription Events:**
```
Pausing weather subscription from: tab hidden
Resuming weather subscription from: tab visible
Entity state is newer, requesting fresh forecast
Fresh forecast data retrieved from service
```

## Key Files

- `src/meteogram-card-class.ts` - Main card component, lifecycle management
- `src/weather-entity.ts` - Weather entity subscription & data processing
- `src/weather-api.ts` - Met.no API client with caching
- `src/meteogram-chart.ts` - thin orchestrator; the D3.js drawing lives one module per band in `src/bands/` (gradient in `bands/temperature.ts`)
- `src/meteogram-card-styles.ts` - CSS variables and styling
- `src/types.ts` - TypeScript interfaces
- `src/meteogram-card-editor.ts` - Visual editor with beta-only diagnostics
- `src/config-form.ts` - Editor schema, field labels and helper text
- `src/api-status.ts` - Retry backoff, refresh spread and the attribution icon's state
- `src/conversions.ts` - Unit conversions (temperature, wind, pressure)
- `src/translations.ts` - Localisation lookup and fallback

## Browser Compatibility

**Required APIs:**
- `localStorage` - Cache storage
- `IntersectionObserver` - Element visibility detection
- `document.visibilitychange` - Tab visibility detection
- `CSS Custom Properties` - Theme variables
- `SVG` + `linearGradient` - Chart rendering
- `WebSocket` (HA connection) - Weather subscriptions

**Supported Browsers:**
- Chrome/Edge 111+
- Firefox 121+
- Safari 16.4+ (raised from 14 in 2026.12; allows `:has()`, container queries, `color-mix()`, ES2022)
- Home Assistant iOS/Android apps

## Performance Considerations

**Chart Rendering:**
- Only redraws when data changes or visibility changes
- Uses D3's efficient SVG manipulation
- Gradient IDs are unique to prevent conflicts

**Subscription Management:**
- Pauses when hidden (saves CPU/battery)
- Resumes with freshness check (ensures current data)
- Single subscription per entity (shared if multiple cards)

**Cache Strategy:**
- 24h retention for both cache types
- Proactive cleanup on startup and access
- Graceful degradation on corruption

## Future Development Notes

**Potential Enhancements:**
1. Configurable gradient colors/stops
2. Multiple gradient zones (e.g., frost warning)
3. Gradient for other metrics (pressure, precipitation)
4. Cache compression for large datasets
5. Offline mode improvements
6. Multi-entity forecast comparison

**Known Limitations:**
- Weather entities must support hourly forecasts
- Met.no API limited to Norway and limited international locations
- Cache cleanup requires browser session (not cross-tab)
- Gradient requires SVG support (no IE11)

---

*Update this as the architecture changes. Last updated: November 2026, during 2026.11.1.*
