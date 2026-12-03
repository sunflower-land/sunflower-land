import Decimal from "decimal.js-light";
import { hasFeatureAccess } from "lib/flags";
import { getObjectEntries } from "lib/object";
import { type BuddySlots, getBuddySlot } from "./buddies";
import type { GameState, InventoryItemName } from "./game";

// Signed off for the beta only - revisit before a wider release.
/** What each buddy drops into the bin, once per UTC day. */
export const COMMUNITY_BIN_REQUEST: Partial<Record<InventoryItemName, number>> =
  {
    Wood: 50,
    Stone: 20,
    Iron: 5,
  };
/** Different buddies who must drop on the same day before the owner claims. */
export const COMMUNITY_BIN_BUDDIES = 4;
export const COMMUNITY_BIN_REWARD: Partial<Record<InventoryItemName, number>> =
  { Gem: 20 };

/** A bin as it stands on `day`. */
export type CommunityBin = {
  day: string;
  /** Buddies who dropped on `day`, in order */
  droppedBy: number[];
  claimed: boolean;
};

export function getBinDay(now: number): string {
  return new Date(now).toISOString().split("T")[0];
}

/** Today's bin. A bin from another day reads as empty. */
export function getCommunityBin({
  bin,
  now,
}: {
  bin?: CommunityBin;
  now: number;
}): CommunityBin {
  const day = getBinDay(now);

  if (bin?.day === day) return bin;

  return { day, droppedBy: [], claimed: false };
}

/** Visitors can only reach a bin on the land, not one inside the house. */
export function isCommunityBinPlaced(game: Pick<GameState, "collectibles">) {
  return !!game.collectibles["Community Bin"]?.some((bin) => !!bin.coordinates);
}

/** Why the owner can't claim today's bin, if they can't. */
export function getClaimError(bin: CommunityBin): string | undefined {
  if (bin.claimed) return "Already claimed";

  if (new Set(bin.droppedBy).size < COMMUNITY_BIN_BUDDIES) {
    return "Not enough buddies";
  }

  return undefined;
}

/** Why `dropper` can't drop the request into `owner`'s bin, if they can't. */
export function getDropError({
  owner,
  ownerId,
  slots,
  dropper,
  dropperId,
  bin,
  now,
}: {
  owner: GameState;
  ownerId: number;
  /** The owner's buddy slots */
  slots: BuddySlots;
  dropper: GameState;
  dropperId: number;
  bin?: CommunityBin;
  now: number;
}): string | undefined {
  if (
    !hasFeatureAccess(dropper, "BUDDIES") ||
    !hasFeatureAccess(owner, "BUDDIES")
  ) {
    return "Community Bin is not available";
  }

  if (ownerId === dropperId) return "Cannot drop into your own bin";

  if (!isCommunityBinPlaced(owner)) return "Community Bin is not placed";

  if (getBuddySlot({ slots, farmId: dropperId }) === undefined) {
    return "Not a buddy";
  }

  const today = getCommunityBin({ bin, now });

  if (today.droppedBy.includes(dropperId)) return "Already dropped today";

  if (today.droppedBy.length >= COMMUNITY_BIN_BUDDIES) return "Bin is full";

  const missing = getObjectEntries(COMMUNITY_BIN_REQUEST).find(
    ([name, amount]) =>
      (dropper.inventory[name] ?? new Decimal(0)).lt(amount ?? 0),
  );

  if (missing) return `Insufficient ${missing[0]}`;

  return undefined;
}
