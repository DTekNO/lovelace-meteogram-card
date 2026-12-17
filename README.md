# Meteogram Card for Home Assistant

[![hacs][hacs-badge]][hacs-url]
![Maintenance][maintenance-badge]
[![release][release-badge]][release-url]
![downloads][downloads-badge]

A custom card showing a meteogram with wind barbs, powered by Met.no API or Home Assistant weather entity.

---

![Meteogram Card](https://raw.githubusercontent.com/DTekNO/lovelace-meteogram-card/main/images/meteogram-card.png)

## Features

- Full weather forecast visualization
- Temperature curve with weather icons
- Precipitation display with uncertainty indicators
- Cloud coverage visualization
- Professional-style wind barbs showing wind speed, direction, and gusts
- Barometric pressure trend
- Automatically uses Home Assistant's configured location or weather entity

## Installation (HACS)

1. Open Home Assistant and go to **HACS** > **Frontend**.
2. Click the "+" button to add a new integration.
3. Search for **Meteogram Card**.
4. Click **Install**.
5. Restart Home Assistant if prompted.

Add the card to your dashboard:

```yaml
type: custom:meteogram-card
entity_id: weather.home
```

Optional: modify styles for the card.
```
type: custom:meteogram-card
styles:
  meteogram-rain-bar-color: "#2196f3"
  meteogram-rain-range-color: "#90caf9"
  meteogram-temp-line-color: "#ff9800"
  meteogram-pressure-line-color: "#1976d2"
  meteogram-wind-barb-color: "#388e3c"
  meteogram-rain-label-color: "#d32f2f"
  meteogram-rain-max-label-color: "#1976d2"
  meteogram-cloud-color: red
```

**Important Note:**  
Most Home Assistant weather integrations do **not** provide the full set of attributes that meteogram-card can display.  
For example, some integrations may lack cloud cover, `precipitation_max`, or even wind speed and direction.  
- All values must be strings.
- You can override any CSS variable used by the card.
- For dark mode, use the `modes: dark:` section in your theme YAML (see below).
- For the list of variables and their defaults, see [doc/THEMING.md](doc/THEMING.md) (older notes: [doc/STYLES.md](doc/STYLES.md)).
**Caching:**  
Forecasts are cached in localStorage under `meteogram-card-entity-weather-cache`, keyed by entity ID.  
Multiple entities can be cached and retrieved independently.

### Met.no API Mode
- `meteogram-label-font-size`
- `meteogram-cloud-color`
- `meteogram-grid-color`
- `meteogram-pressure-line-color`
- `meteogram-timescale-color`
- `meteogram-rain-bar-color`
- `meteogram-rain-range-color` (the min–max range behind each rain bar; the older `meteogram-rain-max-bar-color` still works)
- `meteogram-rain-bar-radius` (corner radius of the rain bars, default `3px`; `0` for square bars)
- `meteogram-temp-line-color`
- `meteogram-wind-barb-color`
- `meteogram-rain-label-color`
- `meteogram-rain-max-label-color`
- ...and more (see [doc/STYLES.md](doc/STYLES.md) for the full list)
  A triangular pointer per slot, its tip towards where the wind blows to, in three sizes by speed (a ring when calm), with the speed in bold underneath and the gust as a lighter second number. The **pointer is coloured by the forecast gust**: the stronger of speed and gust decides the step — below 8 m/s the base colour (blue), from 8 m/s amber (fresh breeze), from 14 m/s red (near gale), from 20.8 m/s purple (storm). All steps keep at least 4.5:1 contrast in the light and 3.7:1 in the dark default theme, and the number always carries the value, so colour is never the only signal. Change the colours with `--meteogram-wind-gust-1-color` … `-3-color` (see [doc/THEMING.md](doc/THEMING.md)).
- **Barometric Pressure**  
  A thin strip under the plot shows where pressure is falling (warm) or rising (cool) and how fast; a stronger colour means a faster change, a lightening toward the end means it is slowing. Hover, tap or use the arrow keys on an hour and the readout adds the pressure and its change over 3 hours, for example "1003 hPa, ↓ −2 hPa/3 h (falling)" (falling or rising from 1.6 hPa in 3 h, the conventional call). There is no pressure curve: the old `show_pressure` option was removed and a configuration that still has it is accepted and ignored.

### Customizable Options
  Configure various display options like cloud cover, pressure, weather icons, wind, and rain.
- **Meteogram Length**  
  Configurable length of the meteogram (8, 12, 24, 48 hours, or "max" for full available data).
- **Weather Icons Density**  
  Choose between dense (every hour) or sparse (every 2 hours) weather icons.
- **Title**  
  Optional title for the card, displayed at the top.


### Functionality
- **Dynamic Location**  
  Automatically uses Home Assistant's configured location, specified coordinates, or weather entity.
- **Responsive Design**  
  Automatically resizes to fit the card/container, ensuring a good layout on both wide and narrow screens.
- **Error Handling**  
  User-friendly error messages for network issues, API errors, and CORS problems.
- **Dark Mode Support**  
  Fully supports Home Assistant's dark mode using the `modes:` setting in your theme YAML. All colors and styles adapt automatically. You can override any CSS variable for both light and dark mode using Home Assistant's theme system.
- **Visual Editor Support**  
  Fully compatible with Home Assistant's visual editor for easy configuration.
- **Caching**  
  Caches weather data per location or per entity to reduce API calls and improve performance.



## Options

Below are the main configuration options for the Meteogram Card:

| Name                | Type     | Default         | Description                                                                                       |
|---------------------|----------|-----------------|---------------------------------------------------------------------------------------------------|
| title               | string   | "Weather Forecast" | Optional title for the card                                                                       |
| latitude            | number   | HA's default    | Latitude for weather data                                                                         |
| longitude           | number   | HA's default    | Longitude for weather data                                                                        |
| altitude            | number   | HA's default    | Altitude in metres. **Recommended** — met.no uses it to place the forecast vertically.             |
| entity_id           | string   | none            | Weather entity to use as data source                                                              |
| show_cloud_cover    | boolean  | true            | Show/hide cloud cover visualization                                                               |
| show_precipitation  | boolean  | true            | Show/hide precipitation visualization                                             |
| show_weather_icons  | boolean  | true            | Show/hide weather icons                                                                           |
| show_wind           | boolean  | true            | Show/hide wind barbs section                                                                      |
| show_sun            | boolean  | true            | Show/hide the sunrise/sunset strip above the chart                                                 |
| tooltip             | boolean  | true            | Details for one hour on hover, tap or keyboard (see *Point readout*). `false` turns it off          |
| dense_weather_icons | boolean  | true            | Show weather icons every hour (true) or every 2 hours (false)                                     |
| animate             | boolean  | true            | Move the chart to its new shape when the forecast updates, instead of redrawing it (not on resize) |
| meteogram_hours     | string or number | "48h"   | Hours to display: preset strings (`"8h"`, `"12h"`, `"24h"`, `"48h"`, `"max"`), or any number (e.g., `120` for 120 hours) |
| resolution          | string           | `auto`  | Time resolution of the plotted slots: `auto` (hourly up to 72 h of span, every 3 hours up to 168 h, every 6 hours beyond), `hourly` or `6h`. Folded slots show mean temperature, cloud cover, pressure and wind speed, the highest gust, the speed-weighted mean direction, the mean rain **rate (mm/h)** over the slot (so 1 h, 3 h and 6 h bars share one scale and compare directly; the readout also gives the slot's total) and the most severe weather symbol. Slots are placed by time, so a 6-hour slot is six times as wide as an hourly one. Reads the series the card already has; no extra request. |
| aspect_ratio        | string   | "16:9"          | Aspect ratio for the chart (e.g., "16:9", "4:3"). Only applies in panel/grid layout modes.      |
| layout_mode         | string   | "sections"      | Layout mode for the card: "sections", "panel", or "grid"                                        |
| diagnostics         | boolean  | false           | Show diagnostics/status panel (for troubleshooting)                                               |
| display_mode        | string   | "full"          | Display mode: "full", "core", or "focussed" (use display_mode instead of deprecated focussed)   |
| focussed            | boolean  | false           | (Deprecated) Use display_mode: "focussed" instead.                                               |
| styles              | object   | {{}}             | Custom CSS variables for card styling (see below)                                                 |

### Option Notes

- `meteogram-legend-font-size` and `meteogram-tick-font-size` no longer do anything: the legend
  row and the value axes are gone (the point readout names each series). They are accepted
  and ignored. `meteogram-label-font-size` is now the one base size; the smaller labels
  (temperature values, wind gusts) are 85 % of it.
- `display_mode: "full"` adds a one-line legend row under the hour labels (series names, the
  units the chart does not print — rain in mm/h, wind in your unit — and the wind pointer's gust colour key).
  `"core"` is the lean chart without it; `"focussed"` is the chart alone.

- `show_precipitation` replaces the older `show_rain`. `show_rain` is no longer read: a
  configuration still carrying it is accepted without complaint and simply has no effect,
  so change it to `show_precipitation`.
- `meteogram_hours` replaces the older `meteogram_length`, on the same terms —
  `meteogram_length` is no longer read, and a card carrying it falls back to the 48h default.
- `layout_mode` controls the card's layout. Possible values:
  - `sections` (default): Standard Home Assistant card layout.
  - `panel`: Wide, single-panel layout (good for dashboards).
  - `grid`: Grid layout for advanced dashboarding.
- `aspect_ratio` only applies in `panel` or `grid` layout modes.
- `diagnostics` enables a status panel for troubleshooting API/data issues.
- `display_mode` is the preferred way to set the card's display style. Use `"focussed"` for a minimal chart-only view.
- `altitude` is **recommended**, not merely optional. met.no's own guidance is that supplying it materially improves the forecast: without one they resolve the point against a coarse global elevation model, and in anything but flat country that is enough to shift the whole temperature curve. By default the card takes the altitude from your Home Assistant location, along with the coordinates, so there is nothing to do. Set `altitude` yourself whenever you configure a custom `latitude`/`longitude`.

### Point readout (`tooltip`)

Move the mouse over the chart, or tap it, to see everything the card knows about that
hour: time, conditions, temperature, precipitation (expected, with the min–max range
where met.no gives one), wind, cloud cover, pressure and whether the sun is up. Fields
the forecast does not have are left out. Where the forecast is six-hourly the time shows
the whole interval, for example `14:00–20:00`.

- **Mouse or pen:** hover shows the panel with a guide line and markers on the curves.
  Click to pin it; click the same hour again, press Esc, or click elsewhere on the chart to close it.
- **Touch:** tap an hour to pin it. Vertical swipes still scroll the dashboard.
- **Keyboard and screen reader:** Tab to the chart, then ←/→ move one hour, Home/End jump to
  the first/last hour, Esc closes. Every hour you move to is read out through a polite live region.
- A pinned hour stays on its hour when the forecast refreshes; if that hour has left the window the panel closes.
- **Wind direction in the readout is where the wind comes *from*** (the meteorological
  convention), for example `from NNE (29°)`.

It is on by default. Set `tooltip: false`, or switch it off in the visual editor, to remove it.

### Layout Mode (`layout_mode`)

> **Experimental Option for Advanced/Legacy Views**

The `layout_mode` option controls the overall layout of the meteogram card. The default and recommended value is `sections`, which is designed to integrate seamlessly with Home Assistant's modern dashboard experience.

- **sections** (default, recommended):
  - The primary and best-supported view for meteogram-card.
  - Uses Home Assistant's standard card layout, ensuring maximum compatibility and visual consistency.
  - All features and options are tested and optimized for this mode.
- **panel** (experimental):
  - Renders the chart in a wide, single-panel layout.
  - Useful for legacy dashboards or custom kiosk views.
  - Some features or styling may not be as robust as in `sections` mode.
- **grid** (experimental):
  - Places the chart in a grid layout for advanced dashboarding.
  - Intended for power users and special use cases.
  - May not be fully supported in all Home Assistant themes or dashboard types.

> **Note:** The `panel` and `grid` modes are provided for advanced users and legacy compatibility. Most users should use the default `sections` mode for the best experience.

> **Note:** The `layout_mode` option is **not available in the visual (interactive) editor**. To use `layout_mode`, you must open the YAML editor (click "Show code editor" in the card configuration dialog) and add the option manually. This is because `layout_mode` is an advanced/experimental feature and not exposed in the standard UI.

### Aspect Ratio (`aspect_ratio`)

> **Only applies in `panel` or `grid` layout modes**

The `aspect_ratio` option allows you to control the width-to-height ratio of the chart area. This is only relevant if you are using `layout_mode: panel` or `layout_mode: grid`.

- Examples: `16:9` (default), `4:3`, `1:1`, `21:9`, `3:2`, or a custom value like `1.6` or `5:3`.
- Has no effect in the default `sections` layout mode.

**Recommended:**
- Use the default `sections` layout for most dashboards. Only use `panel` or `grid` (and thus `aspect_ratio`) if you have a specific advanced use case or are maintaining a legacy dashboard.


### Example Configuration

```yaml
type: custom:meteogram-card
title: Weather Forecast
latitude: 51.5074
longitude: -0.1278
entity_id: weather.home
show_cloud_cover: true
show_precipitation: true
show_weather_icons: true
show_wind: true
dense_weather_icons: true
meteogram_hours: 48h
aspect_ratio: "16:9"
layout_mode: sections
diagnostics: false
display_mode: full
styles:
  meteogram-label-font-size: "16px"
  meteogram-grid-color: "#1976d2"
```

#### Example: Focussed Mode (Minimal Chart)
```yaml
type: custom:meteogram-card
display_mode: focussed
```

#### Example: Custom Hours Display
```yaml
type: custom:meteogram-card
meteogram_hours: 120  # Show 120 hours (5 days)
# Or use preset string format:
# meteogram_hours: "48h"
# meteogram_hours: "max"
```

#### Example: Panel Layout with Custom Aspect Ratio
```yaml
type: custom:meteogram-card
layout_mode: panel
aspect_ratio: "21:9"
```

#### Example: Diagnostics Panel Enabled
 
For more details and examples, see [doc/STYLES.md](doc/STYLES.md).
```yaml
type: custom:meteogram-card
diagnostics: true
The card provides built-in defaults for all CSS variables for both light and dark mode. You can override these in your Home Assistant theme or via the `styles` property. For dark mode, use the `modes: dark:` section in your theme YAML.
```

## Note on Color Codes in Documentation

> **Why are some colors named instead of hex codes?**
> To avoid HACS/GitHub auto-linking hex codes like `#333` and `#444` as issue references, these have been replaced with named CSS colors (e.g., `darkgray`, `dimgray`, `gray`, `black`) in documentation examples. You can safely copy-paste these values—they will work in Home Assistant and CSS. Other hex codes remain unchanged.

**Example: Customize chart colors**
```yaml
type: custom:meteogram-card
styles:
  meteogram-cloud-color: "#ffb300"
  meteogram-grid-color: "#1976d2"
```

**Example: Change the font size**
```yaml
type: custom:meteogram-card
styles:
  meteogram-label-font-size: "18px"      # The base size; every label in the chart follows it
```

**Example: Customize rain bar, temperature line, pressure line, wind barb colors, and rain label text**
```yaml
type: custom:meteogram-card
styles:
  meteogram-rain-bar-color: "#2196f3"
  meteogram-rain-range-color: "#90caf9"
  meteogram-temp-line-color: "#ff9800"
  meteogram-pressure-line-color: "#1976d2"
  meteogram-wind-barb-color: "#388e3c"
  meteogram-rain-label-color: "#d32f2f"
  meteogram-rain-max-label-color: "#1976d2"
  meteogram-cloud-color: red
```


**Usage notes:**
- All values must be strings.
- You can override any CSS variable used by the card.
- For dark mode, you can customize variables directly in your card config using a `modes: dark:` section inside `styles:`. This works just like in Home Assistant themes.
- For a full list of variables, see [doc/STYLES.md](doc/STYLES.md).

**Example: Customizing dark mode in your card config**
```yaml
type: custom:meteogram-card
styles:
  meteogram-grid-color: "#1976d2"
  meteogram-cloud-color: "#ffb300"
  modes:
    dark:
      meteogram-grid-color: "#444444"
      meteogram-cloud-color: "darkgray"
```
This will apply the dark mode colors only when Home Assistant is in dark mode, for this card instance.


#### List of Customizable CSS Variables

You can override the following CSS variables via the `styles` option or your theme YAML (without the `--` prefix):

- `meteogram-label-font-size`
- `meteogram-cloud-color`
- `meteogram-grid-color`
- `meteogram-pressure-line-color`
- `meteogram-timescale-color`
- `meteogram-rain-bar-color`
- `meteogram-rain-range-color` (the min–max range behind each rain bar; the older `meteogram-rain-max-bar-color` still works)
- `meteogram-rain-bar-radius` (corner radius of the rain bars, default `3px`; `0` for square bars)
- `meteogram-temp-line-color`
- `meteogram-wind-barb-color`
- `meteogram-rain-label-color`
- `meteogram-rain-max-label-color`
- ...and more (see [doc/STYLES.md](doc/STYLES.md) for the full list)

For more details and examples, see [doc/STYLES.md][styledoc-url].

## Weather Data

This card fetches weather data from the Met.no API or from a Home Assistant weather entity.  
If no coordinates or entity are specified, it will use your Home Assistant's configured location.

The card uses the "complete" API endpoint to retrieve the minimum and maximum precipitation amounts where met.no provides them (for the first hours of the forecast). Where it does, each rain bar is a rounded light bar spanning min to max, with a darker marker at the expected amount; where it does not, you get a plain rounded bar at the expected amount. The card does not show a probability of precipitation.

### Forecast fields the card uses

Which of these you get depends on your source, and no source provides all of them
everywhere. A Home Assistant weather entity provides whatever its integration chooses to,
which varies a great deal. Met.no provides most of them worldwide, but the precipitation
range (`rainMin`/`rainMax`) only inside the Nordic area its high-resolution model covers —
tested against the live API, those fields are present for Norway and absent for London
and Sydney.

The card does not fail when a field is missing: it leaves that feature out and lists what
was absent in the information panel (the ℹ️ in the corner), using the names in the first
column.

| Field | Draws | From a weather entity's forecast | If it is missing |
|-------|-------|----------------------------------|------------------|
| `time` | the time axis | `datetime` | the card cannot render |
| `temperature` | the temperature curve | `temperature` | the card cannot render |
| `rain` | precipitation bars | `precipitation` | no bars, and no precipitation labels |
| `rainMin` | lower edge of the precipitation range | `precipitation_min` | bars are drawn without an uncertainty range |
| `rainMax` | upper edge of the precipitation range | `precipitation_max` | as above |
| `cloudCover` | the cloud band across the top | `cloud_coverage` | no cloud band |
| `pressure` | the pressure trend strip and the readout's pressure row | `pressure` | no trend strip, no pressure row |
| `windSpeed` | wind barbs | `wind_speed` | no wind band |
| `windDirection` | which way each barb points | `wind_bearing` | no wind band — direction is required as well as speed |
| `windGust` | the gust number and the pointer's gust colour | `wind_gust` or `wind_gust_speed` | pointers are coloured by the sustained speed only |
| `symbolCode` | the weather icons | `condition` | no icons |

Two things worth knowing:

- **Turning a feature on cannot conjure data.** `show_wind: true` with an entity that
  publishes no wind leaves the wind band out; the option controls whether the card *may*
  draw it, not whether it can.
- **`rainMin` and `rainMax` are absent for most people.** Most weather integrations
  publish a single precipitation figure, and met.no only supplies the range inside the
  Nordic area. Seeing them listed as missing is normal and costs you only the range
  shading — the bars themselves still draw from `rain`.

If a feature you expect is not appearing, open the information panel first: it names
exactly which fields your source did not supply.

## Development

For developers, the Meteogram Card is built with TypeScript and uses modern web technologies. 

[Developer Documentation][devdoc-url]

## Credits

- Weather data provided by [MET Norway Weather API](https://api.met.no/)
- Weather icons from [Met.no Weather Icons](https://github.com/metno/weathericons)

<!-- Badges and links -->
[hacs-badge]: https://img.shields.io/badge/HACS-Default-blue.svg?style=flat-square
[release-badge]: https://img.shields.io/github/v/release/DTekNO/lovelace-meteogram-card?style=flat-square
[downloads-badge]: https://img.shields.io/github/downloads/DTekNO/lovelace-meteogram-card/total?style=flat-square
[hacs-url]: https://github.com/hacs/integration

[maintenance-badge]: https://img.shields.io/maintenance/yes/2026.svg?style=flat-square
[release-url]: https://github.com/DTekNO/lovelace-meteogram-card/releases
[devdoc-url]: https://github.com/DTekNO/lovelace-meteogram-card/blob/main/doc/DEV.md
[styledoc-url]: https://github.com/DTekNO/lovelace-meteogram-card/blob/main/doc/STYLES.md

## Default Configuration Properties

The following are the default configuration properties for the Meteogram Card (as of the latest version):

| Property             | Default Value |
|----------------------|--------------|
| title                | ""           |
| latitude             | undefined    |
| longitude            | undefined    |
| showCloudCover       | true         |
| showRain             | true         |
| showWeatherIcons     | true         |
| showWind             | true         |
| denseWeatherIcons    | true         |
| meteogramHours       | "48h"        |
| styles               | {{}}         |
| diagnostics          | DIAGNOSTICS_DEFAULT |
| entityId             | undefined    |
| focussed             | false        |

*Note: `DIAGNOSTICS_DEFAULT` is defined in the code and typically defaults to `false` for production builds.*


## CSS Variable Defaults

The following are the default CSS variables for the card. You can override these in your Home Assistant theme or via the `styles` property:

```css
:host {
  --meteogram-grid-color: #b8c4d9;
  --meteogram-temp-line-color: orange;
  --meteogram-pressure-line-color: #90caf9;
  --meteogram-rain-bar-color: deepskyblue;
  --meteogram-rain-range-color: #7fdbff;
  --meteogram-rain-bar-radius: 3px;
  --meteogram-rain-label-color: #0058a3;
  --meteogram-rain-max-label-color: #2693e6;
  --meteogram-cloud-color: #b0bec5;
  --meteogram-wind-barb-color: #1976d2;
  --meteogram-label-font-size: 13px;
  --meteogram-axis-label-color: #000;
  --meteogram-timescale-color: #ffb300;
}
```

*Note: The card no longer uses `-dark` variable names. Instead, all variables are automatically applied for the correct mode using Home Assistant's theme system and the `:host([dark])` selector.*

### Wind Barbs

The meteogram displays wind speed, direction, and gusts using professional-style wind barbs, a standard meteorological symbol. Each wind barb is plotted at the corresponding forecast hour and visually encodes the wind speed, direction, and gust information:

- **Direction:**
  - The shaft of the wind barb points in the direction **from which** the wind is blowing.
  - **North is up** on the chart, so a barb pointing straight up means wind is coming from the north (blowing south).
  - For example, a barb pointing to the right (east) means wind is coming from the east (blowing west).
- **Sustained Wind Speed (Right Side):**
  - Wind speed is indicated by the number and type of barbs (feathers) and pennants on the **right side** of the shaft:
    - **Short feather:** 5 knots
    - **Long feather:** 10 knots
    - **Pennant (triangle):** 50 knots
  - The total wind speed is the sum of the values of all feathers and pennants on the barb.
  - For example, a barb with one pennant, one long feather, and one short feather represents 65 knots (50 + 10 + 5).
  - If the wind is very light (less than 2 knots), a small circle is drawn instead of a barb ("calm").
- **Wind Gusts (Left Side):**
  - **Wind gusts are displayed on the left side** of the wind barb shaft in **orange color**.
  - Gust feathers and pennants follow the same convention as sustained wind (5kt, 10kt, 50kt).
  - Gust visualization shows the **absolute gust speed**, not the difference from sustained wind.
  - Only displayed when gust data is available from the weather source.
- **Placement:**
  - Wind barbs are shown in a dedicated band below the main chart area, aligned with the forecast hour.
  - The length of the shaft and the size of the feathers are scaled for readability.

**Reading the wind barbs:**
- The orientation of the shaft shows the wind's origin direction (where it's coming from).
- **Right side feathers/pennants** show sustained wind speed in knots (blue/black color).
- **Left side feathers/pennants** show wind gust speed in knots (orange color).
- Calm winds (less than 2 knots) are shown as a small circle.

**Examples:**
- A wind barb pointing up with one long and one short feather on the right: wind from the north at 15 knots sustained.
- A wind barb pointing left with two long feathers on the right and one pennant on the left: wind from the west at 20 knots sustained, 50 knots gusts.
- A wind barb with one pennant and one long feather on the right, plus one pennant and one short feather on the left (orange): 60 knots sustained, 55 knots gusts.

This visualization allows you to quickly assess both the strength and direction of the wind at each forecast hour, just as in professional meteorological charts.
