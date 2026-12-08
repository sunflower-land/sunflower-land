import { hasVipAccess } from "../lib/vipAccess";
import type { GameState, InventoryItemName } from "./game";

// Signed off for the beta only - revisit before a wider release.
/** What the recipient gets when they claim a gift. */
export const GIFT_REWARD: {
  coins: number;
  items: Partial<Record<InventoryItemName, number>>;
} = {
  coins: 200,
  items: { "Bronze Food Box": 1 },
};

/** A gift from one mutual follower to another. Sending it costs nothing. */
export type Gift = {
  id: string;
  from: number;
  to: number;
  sentAt: number;
  claimedAt?: number;
};

/** Errors a player can hit with a stale view of their follows or the day. */
export type GiftError =
  | "GIFT_NOT_MUTUAL"
  | "GIFT_ALREADY_SENT"
  | "GIFT_NOT_AVAILABLE";

/** A player sends one gift per UTC day. */
export function getGiftDay(now: number): string {
  return new Date(now).toISOString().split("T")[0];
}

/** When the next gift can be sent, after one was sent at `now`. */
export function getNextGiftAt(now: number): number {
  const date = new Date(now);

  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
  );
}

/** The farms you follow that follow you back, in the order you followed. */
export function getMutualFollowers({
  following,
  followedBy,
}: {
  following: number[];
  followedBy: number[];
}): number[] {
  const followers = new Set(followedBy);

  return following.filter((farmId) => followers.has(farmId));
}

/** Why `from` can't send `to` a gift, if they can't. */
export function getSendGiftError({
  from,
  to,
  following,
  followedBy,
  sentToday,
}: {
  from: number;
  to: number;
  following: number[];
  followedBy: number[];
  sentToday: boolean;
}): GiftError | undefined {
  if (
    from === to ||
    !getMutualFollowers({ following, followedBy }).includes(to)
  ) {
    return "GIFT_NOT_MUTUAL";
  }

  if (sentToday) return "GIFT_ALREADY_SENT";

  return undefined;
}

/** Sending gifts is a VIP perk. Anyone can be sent one, and claim it. */
export function canSendGifts({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): boolean {
  return hasVipAccess({ game, now });
}
