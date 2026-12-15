import type { MachineState } from "features/game/lib/gameMachine";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import Decimal from "decimal.js-light";
import { getKeys } from "lib/object";
import { CROPS } from "features/game/types/crops";
import { BUILDINGS } from "features/game/types/buildings";
import { EXPANSION_REQUIREMENTS } from "features/game/types/expansions";
import { WORKBENCH_TOOLS } from "features/game/types/tools";
import { translate } from "lib/i18n/translate";
import { hasFulfilledFirstDelivery } from "features/island/delivery/lib/onboarding";
import { getTutorialNudge } from "features/island/lib/tutorialNudge";
import {
  getTotalCropsHarvested,
  TUTORIAL_PLOT_COUNT,
} from "features/island/plots/lib/tutorialPlots";

/** Pete's current teaser hint (null = nothing to say), shown on his boat. */
export const getPeteHint = (state: MachineState) => hint(state);

const hint = (state: MachineState) => {
  const game = state.context.state;
  const activity = game.farmActivity;
  const inventory = game.inventory;
  const ascension = getAscensionLevel({
    experience: game.bumpkin.experience ?? 0,
    ascensionLevel: game.island.ascensionLevel ?? 0,
  });

  if (meetsLevelRequirement(ascension, { ascension: 0, level: 2 })) {
    // Peggy's tart orders recur through the work cycle, so only call one
    // out while a tart is actually in hand - while the Rhubarb is still
    // growing, the well/mine/expand cues below own the guidance.
    const hasDeliverableTart = game.delivery.orders.some(
      (order) =>
        order.from === "peggy" &&
        !order.completedAt &&
        !!order.items["Rhubarb Tart"] &&
        (inventory["Rhubarb Tart"] ?? new Decimal(0)).gte(
          order.items["Rhubarb Tart"] ?? 0,
        ),
    );
    if (game.island.type === "basic" && hasDeliverableTart) {
      return translate("pete.teaser.deliverTart");
    }

    // Pete never promises deliveries that don't exist: with an empty board
    // (the server's onboarding rescue aside) he falls back to exploring.
    const hasOpenDelivery = game.delivery.orders.some(
      (order) => !order.completedAt,
    );
    const moreDeliveries = hasOpenDelivery
      ? translate("pete.teaser.moreDeliveries")
      : "Explore";

    const basicLand = inventory["Basic Land"]?.toNumber() ?? 3;

    // The post-expansion work cycle: deliveries bankroll the Water Well
    // while the Rhubarb regrows, then Pete points at the Well itself.
    // (Before the sixth expansion the next-expansion cues below apply.)
    if (
      game.island.type === "basic" &&
      basicLand >= 6 &&
      !game.buildings["Water Well"]?.length
    ) {
      return game.coins >= (BUILDINGS["Water Well"].coins ?? 0)
        ? translate("pete.teaser.waterWell")
        : moreDeliveries;
    }

    // Working toward the next expansion (the Stone expansion, then the
    // stretch expansion): deliveries fund the Pickaxes and the coins, then
    // the Stone gets mined. Keyed off whatever the expansion actually asks
    // for, so the ate-both-tarts path gets the right cue too.
    const requirements = EXPANSION_REQUIREMENTS.basic[basicLand + 1];
    if (game.island.type === "basic" && basicLand <= 6 && requirements) {
      const resources = requirements.resources;
      const missing = getKeys(resources).filter((name) =>
        (inventory[name] ?? new Decimal(0)).lt(resources[name] ?? 0),
      );

      if (missing.includes("Wood")) {
        return translate("pete.teaser.one");
      }

      if (missing.includes("Stone")) {
        const stoneShort =
          (resources.Stone ?? 0) - (inventory.Stone?.toNumber() ?? 0);
        const pickaxesNeeded = Math.max(
          0,
          Math.ceil(stoneShort) - (inventory.Pickaxe?.toNumber() ?? 0),
        );
        const pickaxeCoins = pickaxesNeeded * WORKBENCH_TOOLS.Pickaxe.price;

        return game.coins >= (requirements.coins ?? 0) + pickaxeCoins
          ? translate("pete.teaser.mineStone")
          : moreDeliveries;
      }

      return game.coins >= (requirements.coins ?? 0)
        ? translate("expand.land")
        : moreDeliveries;
    }

    return "Explore";
  }

  const choppedTrees = activity["Tree Chopped"] ?? 0;
  if (choppedTrees === 0 && !inventory.Axe?.gt(0)) {
    return translate("pete.teaser.zero");
  }

  if (choppedTrees < 3) {
    return translate("pete.teaser.one");
  }

  if (inventory["Basic Land"]?.lte(3)) {
    return translate("expand.land");
  }

  // From the first plots on, say the same thing the farm's pointer shows
  // (see getTutorialNudge): seeds, plant, scarecrow, harvest, deliver, then
  // the next expansion.
  switch (getTutorialNudge(game)) {
    case "market-seeds":
      return translate("pete.teaser.five");
    case "plant-plot":
      return translate("pete.teaser.six");
    case "workbench-scarecrow":
      return translate("pete.teaser.seven");
    case "harvest-plot":
      // The Rhubarb walk after the next expansion is a harvest step too; the
      // hints below cover it.
      if (getTotalCropsHarvested(game) < TUTORIAL_PLOT_COUNT) {
        return translate("pete.teaser.three");
      }
      break;
    case "travel-first-delivery":
      return translate("pete.teaser.deliver");
    case "workbench-axes":
      return translate("pete.teaser.zero");
    case "chop-trees":
      return translate("pete.teaser.one");
    case "expand-land":
      return translate("expand.land");
  }

  const soldCrops = getKeys(CROPS).reduce(
    (total, crop) => total + (activity?.[`${crop} Sold`] ?? 0),
    0,
  );

  const boughtCrops = getKeys(CROPS).reduce(
    (total, crop) => total + (activity?.[`${crop} Seed Bought`] ?? 0),
    0,
  );

  if ((hasFulfilledFirstDelivery(game) || soldCrops > 0) && boughtCrops === 0) {
    return translate("pete.teaser.five");
  }

  const plantedCrops = getKeys(CROPS).reduce(
    (total, crop) => total + (activity?.[`${crop} Planted`] ?? 0),
    0,
  );

  if (inventory["Sunflower Seed"] && plantedCrops === 0) {
    return translate("pete.teaser.six");
  }

  if (
    plantedCrops >= 3 &&
    !inventory["Sunflower Seed"]?.gt(0) &&
    !inventory["Basic Scarecrow"]
  ) {
    return translate("pete.teaser.seven");
  }

  if (inventory["Basic Scarecrow"] && ascension.level === 1) {
    return translate("pete.teaser.eight");
  }

  return null;
};
