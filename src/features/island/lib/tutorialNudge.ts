import Decimal from "decimal.js-light";
import type { GameState } from "features/game/types/game";
import { EXPANSION_REQUIREMENTS } from "features/game/types/expansions";
import { HELIOS_BLACKSMITH_ITEMS } from "features/game/types/collectibles";
import {
  isTutorialHarvestPhase,
  isTutorialPlantPhase,
} from "features/island/plots/lib/tutorialPlots";
import {
  needsBasicScarecrow,
  needsFirstAxes,
  needsWaterWell,
} from "features/island/buildings/components/building/workBench/lib/onboarding";
import { needsFirstCook } from "features/island/buildings/components/building/firePit/lib/onboarding";
import { needsFirstDelivery } from "features/island/delivery/lib/onboarding";
import { needsFirstSeedPurchase } from "features/island/buildings/components/building/market/lib/onboarding";

export type TutorialNudge =
  | "workbench-axes"
  | "market-seeds"
  | "plant-plot"
  | "harvest-plot"
  | "travel-first-delivery"
  | "chop-trees"
  | "expand-land"
  | "workbench-scarecrow"
  | "firepit-cook"
  | "workbench-well";

/**
 * After the first delivery the coins fund the next expansion - the one that
 * reveals the preloaded Rhubarb. True from the delivery until that expansion
 * starts building (the pontoon and the ready disc carry their own pulse).
 */
const needsPostDeliveryExpansion = (game: GameState): boolean =>
  game.island.type === "basic" &&
  (game.delivery.fulfilledCount ?? 0) >= 1 &&
  (game.inventory["Basic Land"]?.toNumber() ?? 3) <= 4 &&
  !game.expansionConstruction;

/**
 * A tutorial step that costs Wood: point at the trees until the Wood is in,
 * then at the step itself. No Axe makes a tree a dead end - the Workbench
 * hands out the tutorial's free Axes (and sells more) before the trees take
 * over.
 */
const afterGatheringWood = (
  game: GameState,
  requiredWood: Decimal,
  nudge: TutorialNudge,
): TutorialNudge => {
  if ((game.inventory.Wood ?? new Decimal(0)).gte(requiredWood)) return nudge;

  return (game.inventory.Axe ?? new Decimal(0)).gt(0)
    ? "chop-trees"
    : "workbench-axes";
};

/**
 * The single tutorial pointer the farm shows at any moment.
 *
 * Each building used to decide its own pointer from the shared onboarding
 * predicates, which let several pulse at once whenever the predicates
 * overlapped (e.g. the sell lesson, a water well hint and a crop arrow all
 * landing together after an expansion). Every pointer site asks this one
 * function instead, so at most the highest-priority step is ever shown.
 *
 * Ordered by the tutorial's own sequence: claim axes, collect the free
 * Sunflower Seeds, plant the first plots, craft a scarecrow (the Blacksmith
 * asks as the last seed goes in; skipped until after the delivery if the
 * Sunflowers are harvested first), harvest the Sunflowers, deliver them, spend
 * the coins on the next expansion (chopping the Wood for both first), harvest
 * the Rhubarb and cook, with the (non-tutorial) water well hint last.
 *
 * Deliberately time-independent: the plot phases are coarse gates (crops
 * pending, not crops ready this second) so the answer only changes with the
 * game state and the consumers never need a ticking clock. Which exact plot
 * carries the arrow - and whether it is ready - stays Plot.tsx's business.
 */
export function getTutorialNudge(game: GameState): TutorialNudge | undefined {
  if (needsFirstAxes(game)) return "workbench-axes";
  if (needsFirstSeedPurchase(game)) return "market-seeds";
  if (isTutorialPlantPhase(game)) return "plant-plot";
  // Ahead of the scarecrow: the Sunflowers ripen in a minute, so a player can
  // harvest them all before crafting it, and Peggy's popup has already fired.
  if (needsFirstDelivery(game)) return "travel-first-delivery";

  if (needsBasicScarecrow(game)) {
    // Players past the tutorial island keep the plain Workbench pointer.
    if (game.island.type !== "basic") return "workbench-scarecrow";

    return afterGatheringWood(
      game,
      HELIOS_BLACKSMITH_ITEMS["Basic Scarecrow"].ingredients.Wood ??
        new Decimal(0),
      "workbench-scarecrow",
    );
  }

  if (isTutorialHarvestPhase(game)) return "harvest-plot";

  if (needsPostDeliveryExpansion(game)) {
    const nextExpansion = (game.inventory["Basic Land"]?.toNumber() ?? 3) + 1;

    return afterGatheringWood(
      game,
      new Decimal(
        EXPANSION_REQUIREMENTS.basic[nextExpansion]?.resources.Wood ?? 0,
      ),
      "expand-land",
    );
  }

  if (needsFirstCook(game)) return "firepit-cook";
  if (needsWaterWell(game)) return "workbench-well";

  return undefined;
}
