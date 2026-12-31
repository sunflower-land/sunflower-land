import type { GameState } from "../types/game";
import type {
  ScheduledWeatherEvent,
  ScheduledWeatherOverlay,
  WeatherOverlayName,
} from "../types/weather";
import { getWeatherEvents } from "./weatherItemCover";

type WeatherOverlays = readonly Readonly<ScheduledWeatherOverlay>[];

const isOverlay = (
  event: Readonly<ScheduledWeatherEvent>,
): event is Readonly<ScheduledWeatherOverlay> =>
  event.name === "fullMoon" || event.name === "doubleDelivery";

/**
 * The Double Delivery and Full Moon days an action is checked against: the
 * ones the server sent, as overlays before ONE_DAY_WEATHER_FROM and as events
 * of the forecast from then on. Farms on the tutorial island have none.
 */
export const getWeatherOverlays = (game: GameState): WeatherOverlays =>
  game.island.type === "basic"
    ? []
    : [
        ...(game.weather?.overlays ?? []),
        ...getWeatherEvents(game).filter(isOverlay),
      ];

/**
 * Whether the Full Moon or Double Delivery is on at `now`. Overlays run beside
 * the weather and each other.
 */
export function isWeatherOverlayActive({
  name,
  overlays,
  now,
}: {
  name: WeatherOverlayName;
  overlays: WeatherOverlays;
  now: number;
}): boolean {
  return overlays.some(
    (overlay) =>
      overlay.name === name && overlay.startAt <= now && now < overlay.endAt,
  );
}
