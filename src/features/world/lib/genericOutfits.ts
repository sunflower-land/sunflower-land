import { INITIAL_EQUIPMENT } from "features/game/lib/constants";
import type { BumpkinParts } from "lib/utils/tokenUriBuilder";

/**
 * Looks worn by other players past the outfit cap [crowdDetail.ts]: a few
 * starter-style outfits, so a crowd past the cap doesn't look cloned. Each
 * farm always gets the same one.
 */
export const GENERIC_OUTFITS: BumpkinParts[] = [
  INITIAL_EQUIPMENT,
  {
    ...INITIAL_EQUIPMENT,
    body: "Light Brown Farmer Potion",
    hair: "Explorer Hair",
    shirt: "Yellow Farmer Shirt",
    pants: "Farmer Pants",
  },
  {
    ...INITIAL_EQUIPMENT,
    body: "Dark Brown Farmer Potion",
    hair: "Buzz Cut",
    shirt: "Blue Farmer Shirt",
    pants: "Lumberjack Overalls",
  },
  {
    ...INITIAL_EQUIPMENT,
    hair: "Brown Long Hair",
    shirt: "Blue Farmer Shirt",
    pants: "Farmer Pants",
    shoes: "Brown Boots",
  },
  {
    ...INITIAL_EQUIPMENT,
    body: "Light Brown Farmer Potion",
    hair: "Sun Spots",
    pants: "Lumberjack Overalls",
  },
  {
    ...INITIAL_EQUIPMENT,
    body: "Dark Brown Farmer Potion",
    hair: "White Long Hair",
    shirt: "Yellow Farmer Shirt",
    shoes: "Brown Boots",
  },
];

export function genericOutfitFor(farmId: number | undefined): BumpkinParts {
  const index = Math.abs(Math.floor(farmId ?? 0)) % GENERIC_OUTFITS.length;
  return GENERIC_OUTFITS[index];
}
