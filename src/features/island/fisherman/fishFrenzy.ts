import {
  getWeatherEvents,
  getWindfallBonus,
} from "features/game/lib/weatherItemCover";
import type { GameState } from "features/game/types/game";
import { isOneDayWeather } from "features/game/types/weather";

/**
 * Whether a Fish Frenzy is on at `now`, and what the weather one adds to each
 * catch: whole `fish`, or before the one-day events a `chance` (in %) of one
 * more.
 */
export function getFishFrenzy({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): { isActive: boolean; fish?: number; chance?: number } {
  const events = getWeatherEvents(game);
  const { amount } = getWindfallBonus({
    game,
    name: "fishFrenzy",
    events,
    now,
  });

  if (amount === 0) return { isActive: false };

  // The event's start decides its kind, as it does its values.
  const event = events.find(
    (event) =>
      event.name === "fishFrenzy" && event.startAt <= now && now < event.endAt,
  );

  return event && isOneDayWeather(event.startAt, game)
    ? { isActive: true, fish: amount }
    : { isActive: true, chance: Math.round(amount * 100) };
}
