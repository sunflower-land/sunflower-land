import { hasFeatureAccess } from "lib/flags";
import type { GameState, TemperateSeasonName } from "./game";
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
  | "fishFrenzy"
  | "doubleDelivery"
  | "fullMoon";

/**
 * "special" is Double Delivery and the Full Moon: events like the others, but
 * on dates of their own (the calendar's) rather than picked by season.
 */
export type WeatherEventKind = "threat" | "positive" | "special";

/**
 * Whether each event is a threat or a positive event, and the seasons it may
 * be scheduled in. Every season has a threat; spring and autumn have two, and a
 * week gets one of them. The server decides what a week holds and sends it as
 * the forecast.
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
  heavyRains: { kind: "threat", seasons: ["spring", "autumn"] },
  sunshower: { kind: "positive", seasons: ["spring", "winter"] },
  bountifulHarvest: {
    kind: "positive",
    seasons: ["summer", "autumn", "winter"],
  },
  fishFrenzy: {
    kind: "positive",
    seasons: ["spring", "summer", "autumn", "winter"],
  },
  doubleDelivery: {
    kind: "special",
    seasons: ["spring", "summer", "autumn", "winter"],
  },
  fullMoon: {
    kind: "special",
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
 * Events starting from here last one day and there are four a week, so the
 * positive ones are stronger. Earlier events run three or four days and keep
 * their own values.
 */
export const ONE_DAY_WEATHER_FROM = Date.UTC(2026, 11, 28);

/** Beta testers get the one-day events, and their values, a week earlier. */
export const BETA_ONE_DAY_WEATHER_FROM = Date.UTC(2026, 11, 21);

/** When `game`'s one-day events start. */
export const getOneDayWeatherFrom = (game: GameState) =>
  hasFeatureAccess(game, "ONE_DAY_WEATHER_EARLY_ACCESS")
    ? BETA_ONE_DAY_WEATHER_FROM
    : ONE_DAY_WEATHER_FROM;

/**
 * Threats whose item only protects. Heavy Rains is a threat too, but its item
 * and the Guardian add to harvests, so screens show it like a boost event.
 */
export const isProtectionThreat = (name: WeatherEventName) =>
  WEATHER_EVENTS[name].kind === "threat" && name !== "heavyRains";

/** Whether `game`'s event starting at `startAt` is a one-day event. */
export const isOneDayWeather = (startAt: number, game: GameState) =>
  startAt >= getOneDayWeatherFrom(game);

/**
 * Double Delivery and the Full Moon before ONE_DAY_WEATHER_FROM, when they run
 * on top of the weather, and of each other. From then on they are events in
 * the forecast. Delete once nothing reads the earlier days.
 */
export type WeatherOverlayName = Extract<
  WeatherEventName,
  "fullMoon" | "doubleDelivery"
>;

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
