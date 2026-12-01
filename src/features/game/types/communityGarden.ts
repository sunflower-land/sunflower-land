import { hasFeatureAccess } from "lib/flags";
import { getWeekKey } from "features/game/lib/factions";
import {
  type BuddySlot,
  BUDDY_SLOTS,
  type BuddySlots,
  getBuddySlot,
} from "./buddies";
import type { GameState, InventoryItemName } from "./game";

// Signed off for the beta only - revisit before a wider release.
export const GARDEN_PLANT_COST = 250;
export const GARDEN_GROW_MS = 8 * 60 * 60 * 1000;

export const GARDEN_PLOT_INDEXES = [0, 1, 2, 3, 4, 5, 6, 7];

export type GardenPlot = { farmId: number; plantedAt: number };

export type GardenPlots = Partial<Record<number, GardenPlot>>;

export type GardenCompost = {
  week: string;
  harvested: number;
  byBuddy: Record<number, number>;
  claimedTiers: CommunityHarvestTier[];
};

/** Plots the visitor has planted in this garden on `date` */
export type GardenPlantedToday = { date: string; plots: number[] };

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

export function getGardenDay(now: number): string {
  return new Date(now).toISOString().split("T")[0];
}

export function getGardenWeek(now: number): string {
  return getWeekKey({ date: new Date(now) });
}

/** This week's compost bin. A bin from another week reads as empty. */
export function getCompost({
  compost,
  now,
}: {
  compost?: GardenCompost;
  now: number;
}): GardenCompost {
  const week = getGardenWeek(now);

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

/** Why the tier can't be claimed, if it can't. */
export function getClaimError({
  compost,
  tier,
}: {
  compost: GardenCompost;
  tier: CommunityHarvestTier;
}): string | undefined {
  const requirement = COMMUNITY_HARVEST_TIERS[tier];

  if (!requirement) return "Tier does not exist";

  if (compost.claimedTiers.includes(tier)) return "Tier already claimed";

  if (compost.harvested < requirement.harvests) return "Not enough harvests";

  if (getCreditedBuddies(compost).length < requirement.buddies) {
    return "Not enough buddies";
  }

  return undefined;
}

/** Why `planter` can't plant in a plot of `owner`'s garden, if they can't. */
export function getPlantError({
  owner,
  ownerId,
  slots,
  plots,
  planter,
  planterId,
  plantedToday,
  plotIndex,
  now,
}: {
  owner: GameState;
  ownerId: number;
  /** The owner's buddy slots */
  slots: BuddySlots;
  /** The owner's growing plants */
  plots: GardenPlots;
  planter: GameState;
  planterId: number;
  plantedToday?: GardenPlantedToday;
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

  const slot = getBuddySlot({ slots, farmId: planterId });

  if (slot === undefined) return "Not a buddy";

  if (getGardenColumn(plotIndex) !== slot) return "Plot belongs to a buddy";

  if (plots[plotIndex]) return "Plot is not empty";

  if (
    plantedToday?.date === getGardenDay(now) &&
    plantedToday.plots.includes(plotIndex)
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
