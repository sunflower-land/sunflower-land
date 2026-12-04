import Decimal from "decimal.js-light";
import { trackFarmActivity } from "features/game/types/farmActivity";
import {
  type Consumable,
  type ConsumableName,
  type CookableName,
  CONSUMABLES,
  COOKABLES,
  COOKABLE_CAKES,
  FISH_CONSUMABLES,
  isAgedFish,
  isCookable,
  isPrimeAgedFish,
} from "features/game/types/consumables";
import type { BoostName, GameState } from "features/game/types/game";
import { isCollectibleBuilt } from "features/game/lib/collectibleBuilt";
import { getBudExperienceBoosts } from "features/game/lib/getBudExperienceBoosts";
import { isWearableActive } from "features/game/lib/wearables";
import { SKILL_RANKS, getSkillLevel } from "features/game/types/bumpkinSkills";
import { getFactionPetBoostMultiplier } from "features/game/lib/factions";
import { setPrecision } from "lib/utils/formatNumber";
import { hasVipAccess } from "features/game/lib/vipAccess";
import { produce } from "immer";
import { updateBoostUsed } from "features/game/types/updateBoostUsed";

export enum FEED_BUMPKIN_ERRORS {
  MISSING_BUMPKIN = "You do not have a Bumpkin",
  INVALID_AMOUNT = "Invalid amount",
  NOT_ENOUGH_FOOD = "Insufficient quantity to feed bumpkin",
}

export function isFoodMadeWithHoney(food: Consumable) {
  const cookable = COOKABLES[food.name as CookableName];
  return !!cookable?.ingredients.Honey;
}

export function isFoodMadeWithCheese(food: Consumable) {
  const cookable = COOKABLES[food.name as CookableName];
  return !!cookable?.ingredients.Cheese;
}

/**
 * Get boosted exp from Bumpkin skills.
 * Decimal mul for precision.
 * @todo add "Curer" skill once "Fermented Goods" are finalized
 * @param foodExp value to be increased
 * @param bumpkin to check for skills
 * @returns boosted food exp
 */
export const getFoodExpBoost = ({
  food,
  game,
  createdAt,
}: {
  food: Consumable;
  game: GameState;
  createdAt: number;
}): {
  boostedExp: Decimal;
  boostsUsed: { name: BoostName; value: string }[];
} => {
  let boostedExp = new Decimal(food.experience);
  const skills = game.bumpkin.skills ?? {};
  const boostsUsed: { name: BoostName; value: string }[] = [];

  //Bumpkin Wearable Boost Golden Spatula
  if (isWearableActive({ name: "Golden Spatula", game })) {
    boostedExp = boostedExp.mul(1.1);
    boostsUsed.push({ name: "Golden Spatula", value: "x1.1" });
  }

  if (isCollectibleBuilt({ name: "Blossombeard", game })) {
    boostedExp = boostedExp.mul(1.1);
    boostsUsed.push({ name: "Blossombeard", value: "x1.1" });
  }

  if (
    food.name in FISH_CONSUMABLES &&
    isWearableActive({ name: "Luminous Anglerfish Topper", game })
  ) {
    // 50% boost
    boostedExp = boostedExp.mul(1.5);
    boostsUsed.push({ name: "Luminous Anglerfish Topper", value: "x1.5" });
  }

  if (isWearableActive({ name: "Pan", game })) {
    // 25% boost
    boostedExp = boostedExp.mul(1.25);
    boostsUsed.push({ name: "Pan", value: "x1.25" });
  }

  //Observatory is placed
  if (isCollectibleBuilt({ name: "Observatory", game })) {
    boostedExp = boostedExp.mul(1.05);
    boostsUsed.push({ name: "Observatory", value: "x1.05" });
  }

  if (
    (food.name in COOKABLE_CAKES || food.name === "Pirate Cake") &&
    isCollectibleBuilt({ name: "Grain Grinder", game })
  ) {
    boostedExp = boostedExp.mul(1.2);
    boostsUsed.push({ name: "Grain Grinder", value: "x1.2" });
  }

  // Giant Truffle: x1.6 on Smoothie Shack and Deli foods, x1.3 on every other
  // non-fish food. The two do not stack.
  if (
    !(food.name in FISH_CONSUMABLES) &&
    isCollectibleBuilt({ name: "Giant Truffle", game })
  ) {
    const isShackOrDeli =
      isCookable(food) &&
      (food.building === "Smoothie Shack" || food.building === "Deli");
    const multiplier = isShackOrDeli ? 1.6 : 1.3;
    boostedExp = boostedExp.mul(multiplier);
    boostsUsed.push({ name: "Giant Truffle", value: `x${multiplier}` });
  }

  if (
    food.name in FISH_CONSUMABLES &&
    isCollectibleBuilt({ name: "Skill Shrimpy", game })
  ) {
    boostedExp = boostedExp.mul(1.2);
    boostsUsed.push({ name: "Skill Shrimpy", value: "x1.2" });
  }

  // Fishy Feast: +20%/+25%/+30% Bumpkin XP from fish (scales with rank)
  const fishyFeastLevel = getSkillLevel(skills, "Fishy Feast");
  if (food.name in FISH_CONSUMABLES && fishyFeastLevel) {
    const multiplier =
      1 + SKILL_RANKS["Fishy Feast"].ranks[fishyFeastLevel - 1];
    boostedExp = boostedExp.mul(multiplier);
    boostsUsed.push({ name: "Fishy Feast", value: `x${multiplier}` });
  }

  if (hasVipAccess({ game, now: createdAt })) {
    boostedExp = boostedExp.mul(1.1);
    boostsUsed.push({ name: "VIP Access", value: "x1.1" });
  }

  if (
    isCollectibleBuilt({ name: "Hungry Hare", game }) &&
    food.name === "Fermented Carrots"
  ) {
    boostedExp = boostedExp.mul(2);
    boostsUsed.push({ name: "Hungry Hare", value: "x2" });
  }

  if (
    (isAgedFish(food.name) || isPrimeAgedFish(food.name)) &&
    isCollectibleBuilt({ name: "Astrolabe", game })
  ) {
    boostedExp = boostedExp.mul(1.05);
    boostsUsed.push({ name: "Astrolabe", value: "x1.05" });
  }

  // Munching Mastery - +5%/+10%/+15% exp boost (scales with rank)
  const munchingMasteryLevel = getSkillLevel(skills, "Munching Mastery");
  if (munchingMasteryLevel) {
    const multiplier =
      1 + SKILL_RANKS["Munching Mastery"].ranks[munchingMasteryLevel - 1];
    boostedExp = boostedExp.mul(multiplier);
    boostsUsed.push({ name: "Munching Mastery", value: `x${multiplier}` });
  }

  // Juicy Boost - +10%/+20%/+30% exp boost on juice (scales with rank)
  const juicyBoostLevel = getSkillLevel(skills, "Juicy Boost");
  if (
    isCookable(food) &&
    food.building === "Smoothie Shack" &&
    juicyBoostLevel
  ) {
    const multiplier =
      1 + SKILL_RANKS["Juicy Boost"].ranks[juicyBoostLevel - 1];
    boostedExp = boostedExp.mul(multiplier);
    boostsUsed.push({ name: "Juicy Boost", value: `x${multiplier}` });
  }

  // Drive-Through Deli - +15%/+20%/+25% exp boost on Deli (scales with rank)
  const driveThroughDeliLevel = getSkillLevel(skills, "Drive-Through Deli");
  if (isCookable(food) && food.building === "Deli" && driveThroughDeliLevel) {
    const multiplier =
      1 + SKILL_RANKS["Drive-Through Deli"].ranks[driveThroughDeliLevel - 1];
    boostedExp = boostedExp.mul(multiplier);
    boostsUsed.push({ name: "Drive-Through Deli", value: `x${multiplier}` });
  }

  // Buzzworthy Treats - +10%/+20%/+30% exp boost on honey foods
  const buzzworthyTreatsLevel = getSkillLevel(skills, "Buzzworthy Treats");
  if (isFoodMadeWithHoney(food) && buzzworthyTreatsLevel) {
    const multiplier =
      1 + SKILL_RANKS["Buzzworthy Treats"].ranks[buzzworthyTreatsLevel - 1];
    boostedExp = boostedExp.mul(multiplier);
    boostsUsed.push({ name: "Buzzworthy Treats", value: `x${multiplier}` });
  }

  // Swiss Whiskers - +500 exp on cheese recipes
  if (
    isFoodMadeWithCheese(food) &&
    isCollectibleBuilt({ name: "Swiss Whiskers", game })
  ) {
    boostedExp = boostedExp.plus(500);
    boostsUsed.push({ name: "Swiss Whiskers", value: "+500" });
  }

  const { exp: budExp, budUsed } = getBudExperienceBoosts(
    game.buds ?? {},
    food,
  );
  boostedExp = boostedExp.mul(budExp);
  if (budUsed) boostsUsed.push({ name: budUsed, value: `x${budExp}` });

  const factionPetMultiplier = getFactionPetBoostMultiplier(game);
  boostedExp = boostedExp.mul(factionPetMultiplier);
  if (factionPetMultiplier > 1) {
    boostsUsed.push({ name: "Faction Pet", value: `x${factionPetMultiplier}` });
  }

  return { boostedExp: setPrecision(boostedExp), boostsUsed };
};

export type FeedBumpkinAction = {
  type: "bumpkin.feed";
  food: ConsumableName;
  amount: number;
};

type Options = {
  state: Readonly<GameState>;
  action: FeedBumpkinAction;
  createdAt?: number;
};

export function feedBumpkin({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (stateCopy) => {
    const bumpkin = stateCopy.bumpkin;
    const inventory = stateCopy.inventory;

    // throws error when player does not have a bumpkin
    if (bumpkin === undefined) {
      throw new Error(FEED_BUMPKIN_ERRORS.MISSING_BUMPKIN);
    }

    // throws error when feeding invalid amount of food (undefined or negative number)
    const feedAmount = new Decimal(action.amount ?? 1);
    if (feedAmount.lessThanOrEqualTo(0)) {
      throw new Error(FEED_BUMPKIN_ERRORS.INVALID_AMOUNT);
    }

    // throws error if there are not enough in the inventory to feed the bumpkin
    const inventoryFoodCount = inventory[action.food] ?? new Decimal(0);
    if (inventoryFoodCount.lessThan(feedAmount)) {
      throw new Error(FEED_BUMPKIN_ERRORS.NOT_ENOUGH_FOOD);
    }

    // reduce inventory food amount
    inventory[action.food] = inventoryFoodCount.sub(feedAmount);

    // increase bumpkin experience
    const { boostedExp: foodExperience, boostsUsed } = getFoodExpBoost({
      food: CONSUMABLES[action.food],
      game: stateCopy,
      createdAt,
    });

    const totalExp = foodExperience.mul(feedAmount);
    bumpkin.experience += Number(totalExp);

    if (hasVipAccess({ game: stateCopy, now: createdAt })) {
      const vipExpBonus = totalExp.sub(totalExp.div(1.1));
      if (vipExpBonus.gt(0)) {
        stateCopy.farmActivity = trackFarmActivity(
          "VIP XP Earned",
          stateCopy.farmActivity,
          vipExpBonus,
        );
      }
    }

    // tracks activity
    stateCopy.farmActivity = trackFarmActivity(
      `${action.food} Fed`,
      stateCopy.farmActivity,
      feedAmount,
    );
    stateCopy.boostsUsedAt = updateBoostUsed({
      game: stateCopy,
      boostNames: boostsUsed,
      createdAt,
    });
    // return new state
    return stateCopy;
  });
}
