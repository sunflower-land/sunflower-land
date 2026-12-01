import Decimal from "decimal.js-light";
import { produce } from "immer";
import { hasFeatureAccess } from "lib/flags";
import { getObjectEntries } from "lib/object";
import {
  COMMUNITY_HARVEST_TIERS,
  type CommunityHarvestTier,
  getCompost,
  getCreditedBuddies,
  isCommunityGardenPlaced,
} from "features/game/types/communityGarden";
import { trackFarmActivity } from "features/game/types/farmActivity";
import type { GameState } from "features/game/types/game";

export type ClaimCommunityHarvestAction = {
  type: "garden.harvestClaimed";
  tier: CommunityHarvestTier;
};

type Options = {
  state: Readonly<GameState>;
  action: ClaimCommunityHarvestAction;
  createdAt?: number;
};

export function claimCommunityHarvest({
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

    const tier = COMMUNITY_HARVEST_TIERS[action.tier];

    if (!tier) throw new Error("Tier does not exist");

    const compost = getCompost({ game, now: createdAt });

    if (compost.claimedTiers.includes(action.tier)) {
      throw new Error("Tier already claimed");
    }

    if (!game.communityGarden || compost.harvested < tier.harvests) {
      throw new Error("Not enough harvests");
    }

    if (getCreditedBuddies(compost).length < tier.buddies) {
      throw new Error("Not enough buddies");
    }

    getObjectEntries(tier.items).forEach(([name, amount]) => {
      game.inventory[name] = (game.inventory[name] ?? new Decimal(0)).add(
        amount ?? 0,
      );
    });

    game.communityGarden.compost = {
      ...compost,
      claimedTiers: [...compost.claimedTiers, action.tier],
    };

    game.farmActivity = trackFarmActivity(
      "Community Harvest Claimed",
      game.farmActivity,
    );
  });
}
