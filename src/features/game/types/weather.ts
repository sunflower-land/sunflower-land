import type { TemperateSeasonName } from "./game";
import type { BuildingName } from "./buildings";
import type { FlowerName } from "./flowers";
import type { WeatherItemName } from "./weatherItems";

export type WeatherEventName =
  | "flood"
  | "tornado"
  | "insectPlague"
  | "greatFreeze"
  | "beeMigration"
  | "sunshower"
  | "heavyRains"
  | "bountifulHarvest"
  | "fishFrenzy";

export type WeatherEventKind = "threat" | "positive";

/**
 * Whether each event is a threat or a positive event, and the seasons it may
 * be scheduled in. Every season has exactly one threat; a season-week holds
 * that threat plus one positive event.
 */
export const WEATHER_EVENTS: Record<
  WeatherEventName,
  { kind: WeatherEventKind; seasons: TemperateSeasonName[] }
> = {
  flood: { kind: "threat", seasons: ["spring"] },
  insectPlague: { kind: "threat", seasons: ["summer"] },
  tornado: { kind: "threat", seasons: ["autumn"] },
  greatFreeze: { kind: "threat", seasons: ["winter"] },
  beeMigration: { kind: "positive", seasons: ["spring", "summer", "autumn"] },
  heavyRains: { kind: "positive", seasons: ["spring", "autumn"] },
  sunshower: { kind: "positive", seasons: ["spring", "winter"] },
  bountifulHarvest: {
    kind: "positive",
    seasons: ["summer", "autumn", "winter"],
  },
  fishFrenzy: {
    kind: "positive",
    seasons: ["spring", "summer", "autumn", "winter"],
  },
};

/** `startAt` is inclusive, `endAt` exclusive. Events never overlap. */
export type ScheduledWeatherEvent = {
  name: WeatherEventName;
  startAt: number;
  endAt: number;
};

/**
 * One-day events that run on top of the weather, and of each other: an
 * overlay can fall on any weather day.
 */
export type WeatherOverlayName = "fullMoon" | "doubleDelivery";

/** `startAt` is inclusive, `endAt` exclusive. */
export type ScheduledWeatherOverlay = {
  name: WeatherOverlayName;
  startAt: number;
  endAt: number;
};

/**
 * The buildings a Tornado disables. Set by the server; the client only reads
 * them.
 */
export type WeatherTornado = {
  /** The start of the Tornado this pick belongs to. */
  startAt: number;
  /** By name and id: ids are only unique within one building name. */
  buildings: { name: BuildingName; id: string }[];
};

export type Weather = {
  /**
   * Last season-week's events, this week's and the next three weeks'. Built
   * by the server on every load.
   */
  forecast: ScheduledWeatherEvent[];
  /** The overlays over the same weeks. Also built by the server on load. */
  overlays: ScheduledWeatherOverlay[];
  /**
   * The crop plots the Great Freeze starting at `startAt` locks. Set by the
   * server; the client only reads them.
   */
  greatFreeze?: GreatFreezePick;
  /** Stored, unlike the forecast and overlays. */
  tornado?: WeatherTornado;
  /**
   * The start of the last event whose start popup the player closed, so it
   * shows once per event. Stored.
   */
  acknowledged?: number;
  /**
   * The flower the Wildflower Lure was last crafted or renewed with, which
   * sets its honey bonus (see `getLureTier`). Stored.
   */
  lureFlower?: FlowerName;
  /**
   * The one free weather item the farm claimed, for the threat starting at
   * `startAt`. Stored.
   */
  starterItem?: WeatherStarterItem;
};

export type WeatherStarterItem = {
  item: WeatherItemName;
  startAt: number;
  claimedAt: number;
};

export type GreatFreezePick = { startAt: number; plotIds: string[] };

/**
 * The event running at `now`. Reducers pass their `createdAt`, so the client
 * and the server agree without a save in between.
 */
export function getActiveWeather({
  weather,
  now,
}: {
  // Read-only so both a plain and a frozen game state can be passed.
  weather:
    | { readonly forecast: readonly Readonly<ScheduledWeatherEvent>[] }
    | undefined;
  now: number;
}): Readonly<ScheduledWeatherEvent> | undefined {
  return weather?.forecast.find(
    (event) => event.startAt <= now && now < event.endAt,
  );
}
