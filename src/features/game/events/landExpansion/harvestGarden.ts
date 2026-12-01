import { produce } from "immer";
import { hasFeatureAccess } from "lib/flags";
import {
  getCompost,
  isCommunityGardenPlaced,
  isGardenPlotReady,
} from "features/game/types/communityGarden";
import { trackFarmActivity } from "features/game/types/farmActivity";
import type { GameState } from "features/game/types/game";

export type HarvestGardenAction = {
  type: "garden.harvested";
  plotIndex: number;
};

type Options = {
  state: Readonly<GameState>;
  action: HarvestGardenAction;
  createdAt?: number;
};

export function harvestGarden({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    if (!hasFeatureAccess(game, "BUDDIES")) {
      throw new Error("Community Garden is not available");
    }

    if (!isCommunityGardenPlaced(game)) {
      throw new Error("Community Garden is not placed");
    }

    const plot = game.communityGarden?.plots[action.plotIndex];

    // A buddy can leave, which clears their plants on the server, while the
    // owner's client still shows them. Throwing would reject the whole save.
    if (!game.communityGarden || !plot) return;

    if (!isGardenPlotReady(plot, createdAt)) {
      throw new Error("Plant is not ready");
    }

    const compost = getCompost({ game, now: createdAt });

    game.communityGarden.compost = {
      ...compost,
      harvested: compost.harvested + 1,
      byBuddy: {
        ...compost.byBuddy,
        [plot.farmId]: (compost.byBuddy[plot.farmId] ?? 0) + 1,
      },
    };

    delete game.communityGarden.plots[action.plotIndex];

    game.farmActivity = trackFarmActivity(
      "Community Garden Harvested",
      game.farmActivity,
    );
  });
}
