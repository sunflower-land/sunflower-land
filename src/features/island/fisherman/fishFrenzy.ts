import {
  getWeatherEvents,
  getWindfallBonus,
} from "features/game/lib/weatherItemCover";
import type { GameState } from "features/game/types/game";

/** Whether a Fish Frenzy is on at `now`, and the `fish` it adds to each catch. */
export function getFishFrenzy({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): { isActive: boolean; fish?: number } {
  const { amount } = getWindfallBonus({
    game,
    name: "fishFrenzy",
    events: getWeatherEvents(game),
    now,
  });

  return amount === 0 ? { isActive: false } : { isActive: true, fish: amount };
}
