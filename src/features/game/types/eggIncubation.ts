import Decimal from "decimal.js-light";
import type { EggTier } from "./expeditionItems";
import type { InventoryItemName } from "./game";

// Both repos keep this file byte-identical.

type EggIncubationCost = {
  coins: number;
  items: Partial<Record<InventoryItemName, Decimal>>;
};

// TODO: every cost here is a placeholder.
export const EGG_INCUBATION_COSTS: Record<EggTier, EggIncubationCost> = {
  "Common Dragon Egg": {
    coins: 0,
    items: { Wood: new Decimal(10) },
  },
  "Rare Dragon Egg": {
    coins: 100,
    items: { Wood: new Decimal(20), Stone: new Decimal(5) },
  },
  "Legendary Dragon Egg": {
    coins: 500,
    items: { Wood: new Decimal(40), Stone: new Decimal(10) },
  },
};

const DAY = 24 * 60 * 60 * 1000;

/** How long an Egg takes to be ready to hatch, in milliseconds. */
// TODO: proposed times, not confirmed yet.
export const EGG_INCUBATION_TIMES: Record<EggTier, number> = {
  "Common Dragon Egg": 1 * DAY,
  "Rare Dragon Egg": 3 * DAY,
  "Legendary Dragon Egg": 7 * DAY,
};
