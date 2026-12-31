import type { GameState } from "../types/game";
import type { WeatherEventName } from "../types/weather";
import { getWeatherEvents } from "./weatherItemCover";

/**
 * Whether the Full Moon or Double Delivery is on at `now`. Farms on the
 * tutorial island have none.
 */
export const isSpecialWeatherActive = ({
  game,
  name,
  now,
}: {
  game: GameState;
  name: Extract<WeatherEventName, "fullMoon" | "doubleDelivery">;
  now: number;
}): boolean =>
  getWeatherEvents(game).some(
    (event) => event.name === name && event.startAt <= now && now < event.endAt,
  );
