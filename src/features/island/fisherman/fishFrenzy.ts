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
