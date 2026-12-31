import Decimal from "decimal.js-light";
import { produce } from "immer";
import type { GameState } from "features/game/types/game";
import { getWeatherEvents } from "features/game/lib/weatherItemCover";
import { getStarterWeatherItem } from "features/game/lib/weatherStarterItem";

export type ClaimWeatherItemAction = {
  type: "weatherItem.claimed";
  /** The start of the threat the item is for. */
  startAt: number;
};

type Options = {
  state: Readonly<GameState>;
  action: ClaimWeatherItemAction;
  createdAt?: number;
};

/**
 * Gives the farm its one free weather item: the one that covers the threat
 * the action names, while that threat is running (getStarterWeatherItem).
 */
export function claimWeatherItem({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    const starter = getStarterWeatherItem({
      game,
      events: getWeatherEvents(game),
      now: createdAt,
    });

    if (!starter || starter.event.startAt !== action.startAt) {
      throw new Error("No free weather item to claim");
    }

    game.inventory[starter.item] = new Decimal(1);
    game.weather = {
      forecast: [],
      overlays: [],
      ...game.weather,
      starterItem: {
        item: starter.item,
        startAt: starter.event.startAt,
        claimedAt: createdAt,
      },
    };
  });
}
