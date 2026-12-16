// Define the configuration interface for the card
export interface MeteogramCardConfig {
    title?: string;
    latitude?: number;
    longitude?: number;
    altitude?: number;
    show_cloud_cover?: boolean;
    show_pressure?: boolean;
    show_precipitation?: boolean;
    show_weather_icons?: boolean;
    show_wind?: boolean;
    tooltip?: boolean; // Point readout on hover, tap and keyboard (default on)
    show_sun?: boolean; // Day/night strip with sunrise and sunset, computed from lat/lon
    dense_weather_icons?: boolean;
    meteogram_hours?: string | number; // "8h", "12h", "24h", "48h", "54h", "max" | numeric (e.g., 120)
    /** Time resolution of the slots: "auto" (by span), "hourly" or "6h". */
    resolution?: "auto" | "hourly" | "6h";
    styles?: MeteogramStyleConfig;
    diagnostics?: boolean;
    debug?: boolean;
    entity_id?: string;
    focussed?: boolean;
    display_mode?: "full" | "core" | "focussed" | "minimal";
    aspect_ratio?: string;
    layout_mode?: "sections" | "panel" | "grid";
    /** Animate changes between redraws instead of snapping. Default true. */
    animate?: boolean;
}

export interface MeteogramData {
  time: Date[];
  temperature: (number | null)[];
  rain: (number | null)[];
  rainMin: (number | null)[]; // Add min precipitation array
  rainMax: (number | null)[]; // Add max precipitation array
  cloudCover: (number | null)[];
  windSpeed: (number | null)[];
  windDirection: (number | null)[];
  windGust: (number | null)[];
  symbolCode: string[];
  pressure: (number | null)[];
  fetchTimestamp?: string; // Add this property
}

export interface WeatherDataPoint {
  time: string;
  data: {
    instant: {
      details: {
        air_temperature?: number;
        cloud_area_fraction?: number;
        wind_speed?: number;
        wind_from_direction?: number;
        air_pressure_at_sea_level?: number;
      }
    };
    next_1_hours?: {
      details?: {
        precipitation_amount?: number;
        precipitation_amount_min?: number; // Add min precipitation
        precipitation_amount_max?: number; // Add max precipitation
      };
      summary?: {
        symbol_code?: string;
      };
    };
    next_6_hours?: {
      details?: {
        precipitation_amount?: number;
        air_temperature_max?: number;
        air_temperature_min?: number;
      };
      summary?: {
        symbol_code?: string;
      };
    };
    next_12_hours?: {
      summary?: {
        symbol_code?: string;
      };
    };
  };
}

// Define a custom type for inputs that need configValue property
export interface ConfigurableHTMLElement extends HTMLElement {
  configValue?: string;
  value?: string | number;
  checked?: boolean; // Add the checked property for switches
  disabled?: boolean; // Add the disabled property for textfields/selects
}

// // Define editor interface with required methods

// Extend styles to support modes (e.g., dark)
export type MeteogramStyleModes = {
  dark?: Record<string, string>;
  [mode: string]: Record<string, string> | undefined;
};

export type MeteogramStyleConfig = Record<string, string> & {
  modes?: MeteogramStyleModes;
};

// Extend the Window interface to include mapHaConditionToMetnoSymbol
declare global {
  interface Window {
    mapHaConditionToMetnoSymbol?: (symbol: string, forecastTime: Date, isDay: boolean) => string;
  }
}
