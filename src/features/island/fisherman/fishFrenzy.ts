import {
  getWeatherEvents,
  getWindfallBonus,
} from "features/game/lib/weatherItemCover";
import { getActiveCalendarEvent } from "features/game/types/calendar";
import type { GameState } from "features/game/types/game";
import { hasTimeBasedFeatureAccess } from "lib/flags";

/**
 * Whether a Fish Frenzy is on at `now`, and the weather one's chance (in %)
 * of one more fish per catch. Under the Weather flag the weather Fish Frenzy
 * decides; otherwise the calendar does.
 */
export function getFishFrenzy({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): { isActive: boolean; chance?: number } {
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

  return { isActive: amount > 0, chance: Math.round(amount * 100) };
}
