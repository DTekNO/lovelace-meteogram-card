# Theming the Meteogram Card

The card follows Home Assistant's theme on its own. Colours are CSS custom properties with
built-in defaults for a light and a dark theme, so a theme or a card's `styles:` only needs
to set the ones it wants to change.

## Light and dark

- The dark look is chosen from Home Assistant's own signal, `hass.themes.darkMode`. If
  Home Assistant does not provide it, the card uses a `dark-theme` class on `<html>` or
  `<body>`. A card setting `modes: dark` under `styles:` is still honoured on top of that.
- There are no `...-dark` variables: one variable is set once, and a value in `styles:`
  applies to both looks. To differ per mode, put the dark values under `styles.modes.dark`.

```yaml
styles:
  meteogram-rain-bar-color: "#0277bd"
  modes:
    dark:
      meteogram-rain-bar-color: deepskyblue
```

## Home Assistant theme variables used

| Variable | Used for |
|---|---|
| `--card-background-color` | card background |
| `--primary-text-color` | titles, wind speed, dates |
| `--secondary-text-color` | gusts, small notes |
| `--divider-color` | borders of the small controls |
| `--error-color` | error text |

## Card variables

Default light / dark. A variable with one value uses it in both.

| Variable | Used for | Light | Dark |
|---|---|---|---|
| `--meteogram-label-font-size` | the one type scale (small text is 85 % of it) | 0.875rem | same |
| `--meteogram-rain-bar-color` | expected rain bar and marker | #0277bd | deepskyblue |
| `--meteogram-rain-range-color` | lighter min–max rain range (old name `--meteogram-rain-max-bar-color` still works) | #7fdbff | same |
| `--meteogram-rain-bar-radius` | rain bar corner radius, px | 3 | same |
| `--meteogram-rain-label-color` | rain amount text | #0058a3 | #a3d8ff |
| `--meteogram-wind-barb-color` | wind pointers below 8 m/s (gust step 0) | #1976d2 | #64b5f6 |
| `--meteogram-wind-gust-1-color` | pointer when the stronger of speed and gust is 8 m/s or more (fresh breeze) | #a65f00 | #ffb300 |
| `--meteogram-wind-gust-2-color` | 14 m/s or more (near gale) | #c62828 | #ff7043 |
| `--meteogram-wind-gust-3-color` | 20.8 m/s or more (storm) | #6a1b9a | #e040fb |
| `--meteogram-cloud-color` | cloud cover band | #b0bec5 | #eceff1 |
| `--meteogram-pressure-rise-color` / `-fall-color` | pressure trend strip | #1565c0 / #d84315 | #64b5f6 / #ff8a65 |
| `--meteogram-timescale-color` | hour labels | #946200 | #ffd54f |
| `--meteogram-grid-color` | midnight lines | #b8c4d9 | #444 |
| `--meteogram-axis-label-color` | temperature labels on the curve | #222 | #fff |
| `--meteogram-label-halo-color` | outline behind those labels | #fff | #1c1c1c |
| `--meteogram-sun-day-color` / `-night-color` | sun strip | #f6c445 / #4a5b8c | #d8a72c / #2b3557 |
| `--meteogram-sunrise-color` / `-sunset-color` | sunrise and sunset marks | #b36f00 / #4a5b8c | #f6c445 / #93a4d8 |
| `--meteogram-sun-tick-color` | sun strip ticks | rgba(0,0,0,.45) | rgba(255,255,255,.45) |
| `--meteogram-attribution-top` | offset of the met.no credit | 24px | same |

### Temperature curve

By default the curve is a vertical gradient from cold to warm. The stops are tokens
(same in light and dark), so a theme can recolour the whole gradient:

| Variable | Default | Where on the curve |
|---|---|---|
| `--meteogram-temp-hot` | #cc0000 | 20 °C and above |
| `--meteogram-temp-warm` | #ff3300 | warmest point below 20 °C |
| `--meteogram-temp-warm-mid` | #ff6600 | 10 °C |
| `--meteogram-temp-mild` | #ff9933 | just above freezing |
| `--meteogram-temp-cool` | #66b3ff | just below freezing |
| `--meteogram-temp-cold` | #0066cc | cold end, and −5 °C |
| `--meteogram-temp-freezing` | #003d7a | coldest point at or below −5 °C |

Setting `--meteogram-temp-line-color` replaces the gradient with one solid colour.

Not done: a `palette: default | mono | high-contrast` key (plan item 9.3, optional).
