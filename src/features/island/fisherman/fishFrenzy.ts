import {
  getWeatherEvents,
  getWindfallBonus,
} from "features/game/lib/weatherItemCover";
import { getActiveCalendarEvent } from "features/game/types/calendar";
import type { GameState } from "features/game/types/game";
import { isOneDayWeather } from "features/game/types/weather";
import { hasTimeBasedFeatureAccess } from "lib/flags";

/**
 * Whether a Fish Frenzy is on at `now`, and what the weather one adds to each
 * catch: whole `fish`, or before the one-day events a `chance` (in %) of one
 * more. Under the Weather flag the weather Fish Frenzy
 * decides; otherwise the calendar does.
 */
export function getFishFrenzy({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): { isActive: boolean; fish?: number; chance?: number } {
  if (!hasTimeBasedFeatureAccess({ featureName: "WEATHER", game, now })) {
    return {
      isActive:
        getActiveCalendarEvent({ calendar: game.calendar }) === "fishFrenzy",
    };
  }

  const { amount } = getWindfallBonus({
    game,
    name: "fishFrenzy",
    events: getWeatherEvents(game),
    now,
  });

  if (amount === 0) return { isActive: false };

  return isOneDayWeather(now, game)
    ? { isActive: true, fish: amount }
    : { isActive: true, chance: Math.round(amount * 100) };
}
