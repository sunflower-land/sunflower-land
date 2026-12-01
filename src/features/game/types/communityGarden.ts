import { hasFeatureAccess } from "lib/flags";
import { getWeekKey } from "features/game/lib/factions";
import { type BuddySlot, BUDDY_SLOTS, getBuddySlot } from "./buddies";
import type { GameState, InventoryItemName } from "./game";

// Signed off for the beta only - revisit before a wider release.
export const GARDEN_PLANT_COST = 250;
export const GARDEN_GROW_MS = 8 * 60 * 60 * 1000;

export const GARDEN_PLOT_INDEXES = [0, 1, 2, 3, 4, 5, 6, 7];

export type GardenPlot = { farmId: number; plantedAt: number };

export type GardenCompost = {
  week: string;
  harvested: number;
  byBuddy: Record<number, number>;
  claimedTiers: CommunityHarvestTier[];
};

export type CommunityGarden = {
  plots: Partial<Record<number, GardenPlot>>;
  compost: GardenCompost;
};

export type CommunityHarvestTier = 1 | 2 | 3;

export const COMMUNITY_HARVEST_TIERS: Record<
  CommunityHarvestTier,
  {
    harvests: number;
    buddies: number;
    items: Partial<Record<InventoryItemName, number>>;
  }
> = {
  1: { harvests: 10, buddies: 2, items: { Cauliflower: 100 } },
  2: { harvests: 25, buddies: 3, items: { Eggplant: 100, Corn: 50 } },
  3: { harvests: 45, buddies: 4, items: { Kale: 100, Radish: 100, Gem: 10 } },
};

/** The buddy slot that owns a plot. Each slot is a column of two plots. */
export function getGardenColumn(plotIndex: number): BuddySlot {
  return BUDDY_SLOTS[plotIndex % BUDDY_SLOTS.length];
}

export function makeGardenPlotKey(farmId: number, plotIndex: number) {
  return `${farmId}:${plotIndex}`;
}

/** This week's compost bin. A bin left over from another week reads as empty. */
export function getCompost({
  game,
  now,
}: {
  game: Pick<GameState, "communityGarden">;
  now: number;
}): GardenCompost {
  const week = getWeekKey({ date: new Date(now) });
  const compost = game.communityGarden?.compost;

  if (compost?.week === week) return compost;

  return { week, harvested: 0, byBuddy: {}, claimedTiers: [] };
}

/** How many different buddies have been credited this week. */
export function getCreditedBuddies(compost: GardenCompost): number[] {
  return Object.keys(compost.byBuddy)
    .map(Number)
    .filter((farmId) => compost.byBuddy[farmId] > 0);
}

export function isGardenPlotReady(plot: GardenPlot, now: number) {
  return now >= plot.plantedAt + GARDEN_GROW_MS;
}

/** Visitors can only reach a garden on the land, not one inside the house. */
export function isCommunityGardenPlaced(game: Pick<GameState, "collectibles">) {
  return !!game.collectibles["Community Garden"]?.some(
    (garden) => !!garden.coordinates,
  );
}

/** Why `planter` can't plant in a plot of `owner`'s garden, if they can't. */
export function getPlantError({
  owner,
  ownerId,
  planter,
  planterId,
  plotIndex,
  now,
}: {
  owner: GameState;
  ownerId: number;
  planter: GameState;
  planterId: number;
  plotIndex: number;
  now: number;
}): string | undefined {
  if (
    !hasFeatureAccess(planter, "BUDDIES") ||
    !hasFeatureAccess(owner, "BUDDIES")
  ) {
    return "Community Garden is not available";
  }

  if (ownerId === planterId) return "Cannot plant in your own garden";

  if (!isCommunityGardenPlaced(owner)) return "Community Garden is not placed";

  if (!GARDEN_PLOT_INDEXES.includes(plotIndex)) return "Plot does not exist";

  const slot = getBuddySlot({
    socialFarming: owner.socialFarming,
    farmId: planterId,
  });
  const isMutual =
    getBuddySlot({ socialFarming: planter.socialFarming, farmId: ownerId }) !==
    undefined;

  if (slot === undefined || !isMutual) return "Not a buddy";

  if (getGardenColumn(plotIndex) !== slot) return "Plot belongs to a buddy";

  if (owner.communityGarden?.plots[plotIndex]) return "Plot is not empty";

  const today = new Date(now).toISOString().split("T")[0];
  const planted = planter.socialFarming.buddies?.gardenPlanted;

  if (
    planted?.date === today &&
    planted.plots.includes(makeGardenPlotKey(ownerId, plotIndex))
  ) {
    return "Plot already planted today";
  }

  if (planter.coins < GARDEN_PLANT_COST) return "Insufficient coins";

  return undefined;
}

/** The plots `planter` can plant in right now. */
export function getPlantablePlots(
  options: Omit<Parameters<typeof getPlantError>[0], "plotIndex">,
): number[] {
  return GARDEN_PLOT_INDEXES.filter(
    (plotIndex) => !getPlantError({ ...options, plotIndex }),
  );
}
