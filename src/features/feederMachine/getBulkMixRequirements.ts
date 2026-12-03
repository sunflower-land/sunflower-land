import Decimal from "decimal.js-light";
import {
  getBarnDelightCost,
  handleFoodXP,
  isMaxLevel,
  REQUIRED_FOOD_QTY,
} from "features/game/events/landExpansion/feedAnimal";
import { isAnimalFeedable } from "features/game/events/landExpansion/buyAnimal";
import {
  getAnimalFavoriteFood,
  getAnimalLevel,
  getAnimalMaxLevel,
  getAnimalReadyAt,
  getBoostedFoodQuantity,
  getPendingClaims,
  makeAnimalBuildingKey,
} from "features/game/lib/animals";
import { isCollectibleBuilt } from "features/game/lib/collectibleBuilt";
import { isWearableActive } from "features/game/lib/wearables";
import type { BumpkinItem } from "features/game/types/bumpkin";
import type {
  Animal,
  AnimalBuildingKey,
  AnimalFoodName,
  AnimalMedicineName,
  GameState,
  InventoryItemName,
} from "features/game/types/game";
import type { CollectibleName } from "features/game/types/craftables";
import {
  ANIMAL_FOODS,
  ANIMAL_LEVELS,
  type AnimalLevel,
  type AnimalBuildingType,
  type AnimalType,
  type FeedType,
} from "features/game/types/animals";
import {
  isPigFeed,
  PIG_FEEDS,
  type PigFeedName,
} from "features/game/types/pigFeeds";
import { getKeys } from "lib/object";
import { getIngredients } from "features/game/events/landExpansion/feedMixed";
import { MAX_BULK_MIX_AMOUNT } from "features/game/events/landExpansion/bulkMixFeed";

type FeedRequestName = AnimalFoodName | AnimalMedicineName;
type RequestTotals = Partial<Record<FeedRequestName, Decimal>>;
type FeedRequest = { item: FeedRequestName; quantity: Decimal };

/**
 * Per-feed breakdown used by the Auto Mixer's "pick & mix" UI so each feed can
 * be toggled on/off and the summary recomputed for just the selected feeds.
 */
export type BulkMixFeed = {
  item: FeedRequestName;
  /**
   * What is actually mixed to cover `item`: the item itself, or Omnifeed when
   * the player chose to cover a food with it (same quantity and XP).
   */
  mixAs: FeedRequestName;
  /** The input a Pig Slop is mixed from; undefined for other feeds. */
  ingredient?: InventoryItemName;
  type: FeedType;
  requested: Decimal;
  inInventory: Decimal;
  missing: Decimal;
  ingredients: GameState["inventory"];
  coins: number;
};

export type BulkMixEntry = {
  item: FeedRequestName;
  ingredient?: InventoryItemName;
  amount: number;
};

/**
 * The `feeds.bulkMixed` entries for the selected feeds. Foods covered by
 * Omnifeed share one Omnifeed entry, since the event takes each item once.
 * Each entry is capped at the event's per-item limit; `capped` says whether
 * anything was left over, which shows up again as a shortfall to mix next.
 */
export function getBulkMixEntries(
  feeds: Pick<BulkMixFeed, "mixAs" | "ingredient" | "missing">[],
): { entries: BulkMixEntry[]; capped: boolean } {
  const grouped = feeds.reduce<BulkMixEntry[]>((acc, feed) => {
    const entry = acc.find(({ item }) => item === feed.mixAs);
    if (entry) {
      entry.amount += feed.missing.toNumber();
    } else {
      acc.push({
        item: feed.mixAs,
        ingredient: feed.ingredient,
        amount: feed.missing.toNumber(),
      });
    }
    return acc;
  }, []);

  return {
    entries: grouped.map((entry) => ({
      ...entry,
      amount: Math.min(entry.amount, MAX_BULK_MIX_AMOUNT),
    })),
    capped: grouped.some(({ amount }) => amount > MAX_BULK_MIX_AMOUNT),
  };
}

/**
 * What the given bulk mix entries cost: their ingredients and coins at the
 * amounts actually submitted (combined and capped), not the rows' totals.
 */
export function getBulkMixEntriesCost(
  game: GameState,
  entries: BulkMixEntry[],
): { ingredients: GameState["inventory"]; coins: number } {
  const ingredients: GameState["inventory"] = {};
  let coins = 0;

  entries.forEach(({ item, ingredient, amount }) => {
    const { ingredients: perFeed } = getIngredients({
      state: game,
      name: item,
      ingredient,
    });
    coins += (ANIMAL_FOODS[item].coins ?? 0) * amount;
    getKeys(perFeed).forEach((name) => {
      ingredients[name] = (ingredients[name] ?? new Decimal(0)).add(
        perFeed[name]?.mul(amount) ?? 0,
      );
    });
  });

  return { ingredients, coins };
}

/** Whether a requested feed can be mixed as Omnifeed instead: any food but a Slop. */
export const canMixAsOmnifeed = (item: FeedRequestName) =>
  ANIMAL_FOODS[item].type === "food" && !isPigFeed(item) && item !== "Omnifeed";

/**
 * A Slop's inputs, best first: the one with the most left over after mixing,
 * counted in Slops' worth (held / quantity per Slop), leads. Every input loses
 * the same number of Slops to a mix, so this is also the input that can make
 * the most Slops. Ties (including holding none) keep the table order.
 */
export function getPigFeedIngredientOptions(
  feed: PigFeedName,
  inventory: GameState["inventory"],
): InventoryItemName[] {
  const { ingredients } = PIG_FEEDS[feed];
  const mixes = (item: InventoryItemName) =>
    (inventory[item] ?? new Decimal(0)).div(ingredients[item] ?? 1).toNumber();

  return getKeys(ingredients)
    .map((item, index) => ({ item, index, mixes: mixes(item) }))
    .sort((a, b) => b.mixes - a.mixes || a.index - b.index)
    .map(({ item }) => item);
}

const MAX_FEED_STEPS_TO_READY = 100;
const MIX_AMOUNT_EPSILON = new Decimal("0.000000000001");

const isAnimalAwake = (animal: Animal, game: GameState, now: number) =>
  getAnimalReadyAt(animal, game) <= now;

const isAnimalAwakeAndRequestingFood = (
  animal: Animal,
  game: GameState,
  now: number,
) => {
  return (
    isAnimalAwake(animal, game, now) &&
    (animal.state === "idle" ||
      animal.state === "happy" ||
      animal.state === "sad")
  );
};

// Collectible that feeds each animal type for free (no mixing needed).
// Partial: there is no Golden Pig, and an animal with no entry simply has no
// free feed rather than inheriting another animal's collectible.
const FREE_FEED_COLLECTIBLE: Partial<Record<AnimalType, CollectibleName>> = {
  Chicken: "Gold Egg",
  Cow: "Golden Cow",
  Sheep: "Golden Sheep",
};

/**
 * A free boost the Auto Mixer surfaces to explain why a building has no
 * requests: a collectible that feeds an animal type for free, or a wearable
 * (Oracle Syringe) that cures sick animals for free.
 */
export type FreeFeedBoost =
  | { source: "collectible"; item: CollectibleName; animalType: AnimalType }
  | { source: "wearable"; item: BumpkinItem };

const hasFreeFeedBoost = (animalType: AnimalType, game: GameState) => {
  const name = FREE_FEED_COLLECTIBLE[animalType];

  return !!name && isCollectibleBuilt({ name, game });
};

const addToTotals = (
  totals: RequestTotals,
  item: FeedRequestName,
  amount: Decimal,
) => {
  // A zero-quantity request means an item removed the need to mix this feed
  // (e.g. Oracle Syringe makes Barn Delight free), so it isn't a real request.
  if (amount.lte(MIX_AMOUNT_EPSILON)) {
    return;
  }

  totals[item] = (totals[item] ?? new Decimal(0)).add(amount);
};

const isReadyAfterFoodXP = ({
  animal,
  experience,
  foodXp,
  maxLevel,
}: {
  animal: AnimalType;
  experience: number;
  foodXp: number;
  maxLevel: AnimalLevel;
}) => {
  const nextExperience = experience + foodXp;

  if (!isMaxLevel(animal, experience, maxLevel)) {
    return (
      getAnimalLevel(experience, animal) !==
      getAnimalLevel(nextExperience, animal)
    );
  }

  const levelBeforeMax = (maxLevel - 1) as AnimalLevel;
  const maxLevelXp = ANIMAL_LEVELS[animal][maxLevel];
  const levelBeforeMaxXp = ANIMAL_LEVELS[animal][levelBeforeMax];
  const cycleXP = maxLevelXp - levelBeforeMaxXp;
  const excessXpBeforeFeed = Math.max(experience - maxLevelXp, 0);
  const currentCycleProgress = excessXpBeforeFeed % cycleXP;

  return currentCycleProgress + foodXp >= cycleXP;
};

const getFeedRequestsUntilReady = ({
  animal,
  game,
  now,
}: {
  animal: Animal;
  game: GameState;
  now: number;
}): FeedRequest[] => {
  const requests: FeedRequest[] = [];
  let experience = animal.experience;

  for (let step = 0; step < MAX_FEED_STEPS_TO_READY; step += 1) {
    const level = getAnimalLevel(experience, animal.type);
    const favouriteFood = getAnimalFavoriteFood(animal.type, experience);
    const { foodXp } = handleFoodXP({
      state: game,
      animal: animal.type,
      level,
      food: favouriteFood,
      // Feeding never spends a Mud charge (claiming does), so a muddy animal
      // keeps the bonus for the whole plan.
      mud: animal.mud,
    });

    if (foodXp <= 0) {
      break;
    }

    const { foodQuantity } = getBoostedFoodQuantity({
      animalType: animal.type,
      foodQuantity: REQUIRED_FOOD_QTY[animal.type],
      game,
      animal: { ...animal, experience },
      now,
    });

    requests.push({
      item: favouriteFood,
      quantity: foodQuantity,
    });

    if (
      isReadyAfterFoodXP({
        animal: animal.type,
        experience,
        foodXp,
        maxLevel: getAnimalMaxLevel(animal.type),
      })
    ) {
      break;
    }

    experience += foodXp;
  }

  return requests;
};

const getAnimalFeedRequests = ({
  animal,
  game,
  buildingKey,
  now,
}: {
  animal: Animal;
  game: GameState;
  buildingKey: AnimalBuildingKey;
  now: number;
}): FeedRequest[] => {
  if (animal.state === "sick") {
    const { amount } = getBarnDelightCost({ state: game });
    const cureRequest: FeedRequest = {
      item: "Barn Delight",
      quantity: new Decimal(amount),
    };

    // Curing only returns the animal to idle; it still needs its normal feed
    // immediately afterwards. Include that follow-up feed in the same plan
    // when the animal will be eligible for feeding after it is cured.
    // An animal with banked claims is cured back to ready - it is claimed,
    // not fed.
    if (
      getPendingClaims(animal) > 0 ||
      !isAnimalAwake(animal, game, now) ||
      hasFreeFeedBoost(animal.type, game) ||
      !isAnimalFeedable(buildingKey, game, animal.id)
    ) {
      return [cureRequest];
    }

    return [cureRequest, ...getFeedRequestsUntilReady({ animal, game, now })];
  }

  if (!isAnimalAwakeAndRequestingFood(animal, game, now)) {
    return [];
  }

  if (hasFreeFeedBoost(animal.type, game)) {
    return [];
  }

  if (!isAnimalFeedable(buildingKey, game, animal.id)) {
    return [];
  }

  return getFeedRequestsUntilReady({ animal, game, now });
};

const getBuildingRequests = ({
  buildingKey,
  animals,
  game,
  now,
}: {
  buildingKey: AnimalBuildingKey;
  animals: Animal[];
  game: GameState;
  now: number;
}): { requests: RequestTotals; animalsWaiting: number } => {
  const requests: RequestTotals = {};
  let animalsWaiting = 0;

  animals.forEach((animal) => {
    const animalRequests = getAnimalFeedRequests({
      animal,
      game,
      buildingKey,
      now,
    });

    if (animalRequests.length > 0) {
      animalsWaiting += 1;
    }

    animalRequests.forEach((request) =>
      addToTotals(requests, request.item, request.quantity),
    );
  });

  return { requests, animalsWaiting };
};

export function getBulkMixRequirements(
  game: GameState,
  building: AnimalBuildingType,
  now: number,
  /** The input the player picked for each Slop; unset means the best option. */
  pigFeedInputs: Partial<Record<PigFeedName, InventoryItemName>> = {},
  /** Foods the player chose to cover with Omnifeed instead of their recipe. */
  omnifeedFoods: Partial<Record<FeedRequestName, boolean>> = {},
) {
  const buildingKey = makeAnimalBuildingKey(building);
  const animals = Object.values(game[buildingKey].animals);
  const { requests, animalsWaiting } = getBuildingRequests({
    buildingKey,
    animals,
    game,
    now,
  });

  // Free boosts feeding/curing this building's animals, surfaced to explain
  // why there are no requests.
  const animalTypesPresent = [...new Set(animals.map((animal) => animal.type))];
  const freeFeedBoosts: FreeFeedBoost[] = animalTypesPresent.flatMap(
    (animalType) => {
      const item = FREE_FEED_COLLECTIBLE[animalType];
      if (!item || !isCollectibleBuilt({ name: item, game })) return [];

      return [{ source: "collectible" as const, item, animalType }];
    },
  );

  // Oracle Syringe cures sick animals for free (Barn Delight cost 0), so when
  // a sick animal would otherwise request it, surface the syringe instead.
  const hasSickAnimal = animals.some((animal) => animal.state === "sick");
  if (hasSickAnimal && isWearableActive({ game, name: "Oracle Syringe" })) {
    freeFeedBoosts.push({ source: "wearable", item: "Oracle Syringe" });
  }

  const missingRequests: RequestTotals = {};
  const ingredients: GameState["inventory"] = {};
  const feeds: BulkMixFeed[] = [];
  let coins = 0;
  // Omnifeed already held feeds any of these animals, so it covers the
  // shortfall of the foods switched to Omnifeed before anything is mixed
  // (saving Gems). Feeding only uses Omnifeed when it is the selected item, so
  // held Omnifeed never counts towards a food the player didn't switch.
  const isSwitched = (item: FeedRequestName) =>
    !!omnifeedFoods[item] && canMixAsOmnifeed(item);
  const omnifeedCover: Partial<Record<FeedRequestName, Decimal>> = {};
  let omnifeedLeft = game.inventory.Omnifeed ?? new Decimal(0);
  getKeys(requests)
    .filter(isSwitched)
    .forEach((item) => {
      const gap = (requests[item] ?? new Decimal(0)).sub(
        game.inventory[item] ?? new Decimal(0),
      );
      const stillNeeded = gap.gt(0) ? gap : new Decimal(0);
      const fromOmnifeed = stillNeeded.lt(omnifeedLeft)
        ? stillNeeded
        : omnifeedLeft;
      omnifeedLeft = omnifeedLeft.sub(fromOmnifeed);
      omnifeedCover[item] = fromOmnifeed;
    });

  getKeys(requests).forEach((item) => {
    const requested = requests[item] ?? new Decimal(0);
    // Omnifeed gives every animal its favourite food's XP for the same
    // quantity, so it can stand in for any food (never for medicine or Slop).
    const mixAs: FeedRequestName = isSwitched(item) ? "Omnifeed" : item;
    const inInventory = (game.inventory[item] ?? new Decimal(0)).add(
      omnifeedCover[item] ?? 0,
    );
    const difference = requested.sub(inInventory);
    // Feeds are mixed in whole units, but boosts like Fat Chicken and Medic
    // Apron make the requirement fractional, so round the shortfall up. The
    // surplus stays in the inventory for the next feed.
    const missing = difference.lte(MIX_AMOUNT_EPSILON)
      ? new Decimal(0)
      : difference.toDecimalPlaces(0, Decimal.ROUND_CEIL);

    const feedIngredients: GameState["inventory"] = {};
    let feedCoins = 0;
    const ingredient = isPigFeed(item)
      ? (pigFeedInputs[item] ??
        getPigFeedIngredientOptions(item, game.inventory)[0])
      : undefined;

    if (missing.gt(0)) {
      missingRequests[item] = missing;

      const { ingredients: mixIngredients } = getIngredients({
        state: game,
        name: mixAs,
        ingredient,
      });

      const feed = ANIMAL_FOODS[mixAs];
      // One bulk mix makes at most the event's per-item limit, so the row's
      // own cost (what its selection is checked against) covers only that;
      // the totals still plan the whole shortfall.
      const mixAmount = missing.gt(MAX_BULK_MIX_AMOUNT)
        ? new Decimal(MAX_BULK_MIX_AMOUNT)
        : missing;
      feedCoins = (feed.coins ?? 0) * mixAmount.toNumber();
      coins += (feed.coins ?? 0) * missing.toNumber();

      getKeys(mixIngredients).forEach((ingredient) => {
        const perFeed = mixIngredients[ingredient] ?? new Decimal(0);
        feedIngredients[ingredient] = perFeed.mul(mixAmount);
        ingredients[ingredient] = (
          ingredients[ingredient] ?? new Decimal(0)
        ).add(perFeed.mul(missing));
      });
    }

    feeds.push({
      item,
      mixAs,
      ingredient,
      type: ANIMAL_FOODS[item].type,
      requested,
      inInventory,
      missing,
      ingredients: feedIngredients,
      coins: feedCoins,
    });
  });

  return {
    requests,
    missingRequests,
    feeds,
    animalsWaiting,
    freeFeedBoosts,
    requirements: {
      ingredients,
      coins,
    },
  };
}
