import { hasTimeBasedFeatureAccess } from "lib/flags";
import type { GameState } from "../types/game";
import { getActiveCalendarEvent } from "../types/calendar";
import type {
  ScheduledWeatherOverlay,
  WeatherOverlayName,
} from "../types/weather";

type WeatherOverlays = readonly Readonly<ScheduledWeatherOverlay>[];

/**
 * The overlays an action is checked against: the ones the server sent. Farms
 * on the tutorial island have none.
 */
export const getWeatherOverlays = (game: GameState): WeatherOverlays =>
  game.island.type === "basic" ? [] : (game.weather?.overlays ?? []);

/**
 * Whether the Full Moon or Double Delivery is on at `now`. Overlays run beside
 * the weather and each other. Without the Weather flag the calendar decides.
 */
export function isWeatherOverlayActive({
  game,
  name,
  overlays,
  now,
}: {
  game: GameState;
  name: WeatherOverlayName;
  overlays: WeatherOverlays;
  now: number;
}): boolean {
  if (!hasTimeBasedFeatureAccess({ featureName: "WEATHER", game, now })) {
    return getActiveCalendarEvent({ calendar: game.calendar }) === name;
  }

  return overlays.some(
    (overlay) =>
      overlay.name === name && overlay.startAt <= now && now < overlay.endAt,
  );
}
