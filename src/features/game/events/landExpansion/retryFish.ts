import { produce } from "immer";
import type { GameState } from "../../types/game";
import { trackFarmActivity } from "features/game/types/farmActivity";
import { isArchiveLocation } from "./archiveFishing";

export type RetryFishAction = {
  type: "fish.retried";
  location?: string;
};

type Options = {
  state: Readonly<GameState>;
  action: RetryFishAction;
  createdAt?: number;
};

export const FISH_RETRY_COST = 1000;

export function retryFish({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    const wharf = isArchiveLocation(action)
      ? game.archive?.fishing.wharf
      : game.fishing.wharf;

    if (!wharf?.castedAt) {
      throw new Error("Nothing has been casted");
    }

    if (game.coins < FISH_RETRY_COST) {
      throw new Error("Insufficient coins");
    }
    game.coins = game.coins - FISH_RETRY_COST;

    game.farmActivity = trackFarmActivity("Fish Retried", game.farmActivity);
  });
}
