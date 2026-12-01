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

export type BuddyRequest = {
  direction: "sent" | "received";
  createdAt: number;
};

export type Buddies = {
  slots: Partial<Record<BuddySlot, { farmId: number; since: number }>>;
  slotLockedUntil?: Partial<Record<BuddySlot, number>>;
  requests?: Record<number, BuddyRequest>;
  /** Plots planted in other players' gardens on `date` ("farmId:plotIndex") */
  gardenPlanted?: { date: string; plots: string[] };
  /** Plants given to each buddy this week, for the balance line */
  plantedThisWeek?: { week: string; byFarm: Record<number, number> };
};

type WithBuddies = { buddies?: Buddies };

export function getBuddySlot({
  socialFarming: { buddies },
  farmId,
}: {
  socialFarming: WithBuddies;
  farmId: number;
}): BuddySlot | undefined {
  return BUDDY_SLOTS.find((slot) => buddies?.slots[slot]?.farmId === farmId);
}

export function isBuddySlotLocked({
  socialFarming: { buddies },
  slot,
  now,
}: {
  socialFarming: WithBuddies;
  slot: BuddySlot;
  now: number;
}): boolean {
  return (buddies?.slotLockedUntil?.[slot] ?? 0) > now;
}

/** The first slot that is neither taken nor locked. */
export function getFreeBuddySlot({
  socialFarming,
  now,
}: {
  socialFarming: WithBuddies;
  now: number;
}): BuddySlot | undefined {
  return BUDDY_SLOTS.find(
    (slot) =>
      !socialFarming.buddies?.slots[slot] &&
      !isBuddySlotLocked({ socialFarming, slot, now }),
  );
}

/** Requests that have not expired. */
export function getActiveBuddyRequests({
  socialFarming: { buddies },
  now,
}: {
  socialFarming: WithBuddies;
  now: number;
}): Record<number, BuddyRequest> {
  return Object.fromEntries(
    Object.entries(buddies?.requests ?? {}).filter(
      ([, request]) => now < request.createdAt + BUDDY_REQUEST_EXPIRY_MS,
    ),
  );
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
