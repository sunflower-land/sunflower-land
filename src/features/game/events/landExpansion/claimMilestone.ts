import Decimal from "decimal.js-light";
import { getKeys } from "lib/object";
import type { GameState } from "features/game/types/game";
import {
  type MilestoneName,
  MILESTONES,
  isInventoryItemReward,
  isMilestoneAvailable,
} from "features/game/types/milestones";
import { produce } from "immer";

export type ClaimMilestoneAction = {
  type: "milestone.claimed";
  milestone: MilestoneName;
};

type Options = {
  state: Readonly<GameState>;
  action: ClaimMilestoneAction;
  createdAt?: number;
};

export function claimMilestone({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (copy) => {
    const milestone = MILESTONES[action.milestone];

    if (!isMilestoneAvailable(action.milestone, state)) {
      throw new Error("This milestone is not available");
    }

    if (copy.milestones[action.milestone]) {
      throw new Error("You already have this milestone");
    }

    const percentageComplete = milestone.percentageComplete({
      game: state,
      now: createdAt,
    });

    if (percentageComplete < 100) {
      throw new Error("You do not meet the requirements");
    }

    copy.milestones[action.milestone] = 1;

    const rewards = getKeys(milestone.reward);

    for (const reward of rewards) {
      const rewardAmount = Number(milestone.reward[reward]);

      if (isInventoryItemReward(reward)) {
        const amountInInventory = copy.inventory[reward] ?? new Decimal(0);

        copy.inventory[reward] = amountInInventory.add(
          new Decimal(rewardAmount),
        );

        continue;
      }

      const amountInWardrobe = copy.wardrobe[reward] ?? 0;
      copy.wardrobe[reward] = amountInWardrobe + rewardAmount;
    }

    return copy;
  });
}
