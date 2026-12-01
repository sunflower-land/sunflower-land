import type { GameState } from "features/game/types/game";
import { CROPS } from "features/game/types/crops";
import { getKeys } from "lib/object";
import {
  getTotalCropsPlanted,
  hasEmptyPlot,
  holdsCropSeeds,
  TUTORIAL_PLOT_COUNT,
} from "features/island/plots/lib/tutorialPlots";
import { hasFulfilledFirstDelivery } from "features/island/delivery/lib/onboarding";

/**
 * Shared onboarding predicates for Betty's market, kept in one place so the
 * default market tab and the buy helpers stay in sync (the Workbench does
 * the same in workBench/lib/onboarding.ts).
 *
 * The market's tutorial job is the free first Sunflower Seeds. There is
 * deliberately no sell lesson: deliveries are the coin loop the tutorial
 * teaches, and the market sell tab is left for players to discover on their
 * own.
 */

/** Whether the player has ever sold a crop to Betty. */
export const hasSoldAnyCrop = (game: GameState): boolean =>
  getKeys(CROPS).some((crop) => (game.farmActivity?.[`${crop} Sold`] ?? 0) > 0);

/** Whether the player has ever bought a crop seed from Betty. */
export const hasBoughtCropSeeds = (game: GameState): boolean =>
  getKeys(CROPS).some(
    (crop) => (game.farmActivity?.[`${crop} Seed Bought`] ?? 0) > 0,
  );

/**
 * The tutorial island's first seed purchase, which is Betty's cue to send the
 * player back to their plots.
 */
export const isFirstSeedPurchase = (game: GameState): boolean =>
  game.island.type === "basic" && !hasBoughtCropSeeds(game);

/**
 * Nudge a tutorial player to Betty for Sunflower Seeds (the first batch is
 * free, see getFreeSunflowerSeedsLeft): their first plots are revealed and
 * empty, they hold no crop seeds and they have not yet grown the Sunflowers
 * for Peggy's first delivery. Also covers a player who runs out part-way.
 *
 * Farms whose first plots came preloaded with Sunflowers (before the plots
 * arrived empty) never match while those crops stand: they have bought no
 * Sunflower Seeds, so any growing crop is a preloaded one. A player who
 * bought fewer seeds than plots goes back to Betty while their crops grow.
 */
export const needsFirstSeedPurchase = (game: GameState): boolean => {
  if (game.island.type !== "basic") return false;
  if (
    (game.farmActivity?.["Sunflower Harvested"] ?? 0) >= TUTORIAL_PLOT_COUNT
  ) {
    return false;
  }
  if (getTotalCropsPlanted(game) >= TUTORIAL_PLOT_COUNT) return false;
  if (holdsCropSeeds(game)) return false;
  if (!hasEmptyPlot(game)) return false;

  if ((game.farmActivity?.["Sunflower Seed Bought"] ?? 0) > 0) return true;

  return Object.values(game.crops).every((plot) => !plot.crop);
};

/**
 * Betty's in-shop helpers (the Buy tab and the Buy hand). They follow the
 * tutorial's seed step, and also keep the old first-seeds cue for farms that
 * were past their preloaded Sunflowers when the first plots started arriving
 * empty: delivered (or sold a crop) and never bought a seed. Those farms keep
 * their expansion pointer on the farm; only the shop helps them.
 */
export const showsFirstSeedHelpers = (game: GameState): boolean =>
  needsFirstSeedPurchase(game) ||
  (isFirstSeedPurchase(game) &&
    (hasFulfilledFirstDelivery(game) || hasSoldAnyCrop(game)));
