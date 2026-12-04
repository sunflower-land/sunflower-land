import type { BoostName, GameState } from "features/game/types/game";
import { CROPS } from "features/game/types/crops";
import { SKILL_RANKS, getSkillLevel } from "features/game/types/bumpkinSkills";
import type { SellableItem } from "features/game/events/landExpansion/sellCrop";

const crops = CROPS;

export const CROP_SHORTAGE_HOURS = 2;

/**
 * How much FLOWER an item is worth
 */
export const getSellPrice = ({
  item,
  game,
  now = new Date(),
}: {
  item: SellableItem;
  game: GameState;
  now?: Date;
}): { price: number; boostsUsed: { name: BoostName; value: string }[] } => {
  const boostUsed: { name: BoostName; value: string }[] = [];
  const price = item.sellPrice;

  const { inventory, bumpkin } = game;

  if (!price) return { price: 0, boostsUsed: [] };

  let multiplier = 1;

  // apply Green Thumb boost to crop LEGACY SKILL!
  if (item.name in crops && inventory["Green Thumb"]?.greaterThanOrEqualTo(1)) {
    multiplier += 0.05;
    boostUsed.push({ name: "Green Thumb", value: "+0.05" });
  }

  // Crop Shortage during initial gameplay
  const isCropShortage =
    game.createdAt + CROP_SHORTAGE_HOURS * 60 * 60 * 1000 > now.getTime();

  if (item.name in CROPS && isCropShortage) {
    multiplier += 1;
  }

  // Special Events
  const specialEventMultiplier = Object.values(game.specialEvents.current)
    .filter((event) => !!event?.isEligible)
    .filter((event) => (event?.endAt ?? Infinity) > now.getTime())
    .filter((event) => (event?.startAt ?? 0) <= now.getTime())
    .find((event) => event?.bonus?.[item.name]?.saleMultiplier)?.bonus?.[
    item.name
  ]?.saleMultiplier;

  if (specialEventMultiplier) {
    multiplier += specialEventMultiplier - 1;
  }

  const coinSwindlerLevel = getSkillLevel(bumpkin.skills, "Coin Swindler");
  if (coinSwindlerLevel && item.name in CROPS) {
    const b = SKILL_RANKS["Coin Swindler"].ranks[coinSwindlerLevel - 1];
    multiplier += b;
    boostUsed.push({ name: "Coin Swindler", value: `+${b}` });
  }

  return { price: price * multiplier, boostsUsed: boostUsed };
};
