import { hasFeatureAccess } from "lib/flags";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { hasReputation, Reputation } from "features/game/lib/reputation";
import type { GameState } from "./game";

export type BuddySlot = 0 | 1 | 2 | 3;

export const BUDDY_SLOTS: BuddySlot[] = [0, 1, 2, 3];

const DAY_MS = 24 * 60 * 60 * 1000;

// Signed off for the beta only - revisit before a wider release.
export const BUDDY_REQUEST_EXPIRY_MS = 3 * DAY_MS;
export const BUDDY_SLOT_LOCK_MS = 7 * DAY_MS;
export const BUDDY_REQUIRED_REPUTATION = Reputation.Seedling;
export const BUDDY_REQUIRED_LEVEL = { ascension: 0, level: 10 };

export type BuddySlotState = {
  farmId?: number;
  since?: number;
  lockedUntil?: number;
};

/** A farm's buddy slots, as stored outside the game state. */
export type BuddySlots = Partial<Record<BuddySlot, BuddySlotState>>;

export type BuddyRequest = {
  farmId: number;
  direction: "sent" | "received";
  createdAt: number;
};

export function getBuddySlot({
  slots,
  farmId,
}: {
  slots: BuddySlots;
  farmId: number;
}): BuddySlot | undefined {
  return BUDDY_SLOTS.find((slot) => slots[slot]?.farmId === farmId);
}

export function isBuddySlotLocked({
  slots,
  slot,
  now,
}: {
  slots: BuddySlots;
  slot: BuddySlot;
  now: number;
}): boolean {
  return (slots[slot]?.lockedUntil ?? 0) > now;
}

/** Slots that are neither taken nor locked. */
export function getFreeBuddySlots({
  slots,
  now,
}: {
  slots: BuddySlots;
  now: number;
}): BuddySlot[] {
  return BUDDY_SLOTS.filter(
    (slot) =>
      slots[slot]?.farmId === undefined &&
      !isBuddySlotLocked({ slots, slot, now }),
  );
}

/** The first slot that is neither taken nor locked. */
export function getFreeBuddySlot({
  slots,
  now,
}: {
  slots: BuddySlots;
  now: number;
}): BuddySlot | undefined {
  return getFreeBuddySlots({ slots, now })[0];
}

/**
 * Whether the player can send another request: pending requests they sent
 * can't outnumber their free slots.
 */
export function canSendBuddyRequest({
  slots,
  requests,
  now,
}: {
  slots: BuddySlots;
  requests: BuddyRequest[];
  now: number;
}): boolean {
  const sent = requests.filter(
    (request) =>
      request.direction === "sent" && !isBuddyRequestExpired(request, now),
  );

  return sent.length < getFreeBuddySlots({ slots, now }).length;
}

export function isBuddyRequestExpired(
  request: Pick<BuddyRequest, "createdAt">,
  now: number,
): boolean {
  return now >= request.createdAt + BUDDY_REQUEST_EXPIRY_MS;
}

/** Whether the player may send or accept buddy requests. */
export function canHaveBuddies({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): boolean {
  return (
    hasFeatureAccess(game, "BUDDIES") &&
    hasReputation({ game, reputation: BUDDY_REQUIRED_REPUTATION, now }) &&
    meetsLevelRequirement(
      getAscensionLevel({
        experience: game.bumpkin.experience,
        ascensionLevel: game.island.ascensionLevel ?? 0,
      }),
      BUDDY_REQUIRED_LEVEL,
    )
  );
}
