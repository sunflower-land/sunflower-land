import { TEST_FARM } from "features/game/lib/constants";
import {
  canHaveBuddies,
  getBuddySlot,
  getFreeBuddySlot,
  isBuddyRequestExpired,
} from "./buddies";
import type { BuddySlots } from "./buddies";
import type { GameState } from "./game";
import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-02T12:00:00Z").getTime();

describe("getBuddySlot", () => {
  it("finds the slot a buddy occupies", () => {
    const slots: BuddySlots = { 2: { farmId: 7, since: 0 } };

    expect(getBuddySlot({ slots, farmId: 7 })).toBe(2);
    expect(getBuddySlot({ slots, farmId: 8 })).toBe(undefined);
    expect(getBuddySlot({ slots: {}, farmId: 7 })).toBe(undefined);
  });
});

describe("getFreeBuddySlot", () => {
  it("skips taken and locked slots", () => {
    const slots: BuddySlots = {
      0: { farmId: 7, since: 0 },
      1: { lockedUntil: now + 1 },
      2: { lockedUntil: now },
    };

    expect(getFreeBuddySlot({ slots, now })).toBe(2);
  });

  it("starts at the first slot", () => {
    expect(getFreeBuddySlot({ slots: {}, now })).toBe(0);
  });

  it("has nothing free when all four are taken", () => {
    const slots: BuddySlots = {
      0: { farmId: 1, since: 0 },
      1: { farmId: 2, since: 0 },
      2: { farmId: 3, since: 0 },
      3: { farmId: 4, since: 0 },
    };

    expect(getFreeBuddySlot({ slots, now })).toBe(undefined);
  });
});

describe("isBuddyRequestExpired", () => {
  it("expires after 3 days", () => {
    expect(isBuddyRequestExpired({ createdAt: now - 3 * DAY }, now)).toBe(true);
    expect(isBuddyRequestExpired({ createdAt: now - 3 * DAY + 1 }, now)).toBe(
      false,
    );
  });
});

describe("canHaveBuddies", () => {
  // Basic island, level 10: Seedling (250 points) comes from VIP (600)
  const eligible: GameState = {
    ...TEST_FARM,
    bumpkin: { ...TEST_FARM.bumpkin, experience: 10905 },
    island: { ...TEST_FARM.island, type: "basic", ascensionLevel: 0 },
    discord: undefined,
    verified: false,
    buds: {},
    vip: { bundles: [], expiresAt: now + DAY },
  };

  it("requires level 10", () => {
    expect(
      canHaveBuddies({
        game: { ...eligible, bumpkin: { ...eligible.bumpkin, experience: 0 } },
        now,
      }),
    ).toBe(false);
    expect(canHaveBuddies({ game: eligible, now })).toBe(true);
  });

  it("requires Seedling reputation", () => {
    // Discord (50) alone is below 250
    const game: GameState = {
      ...eligible,
      vip: undefined,
      discord: { connected: true, verified: true },
    };

    expect(canHaveBuddies({ game, now })).toBe(false);
    // Discord (50) + proof of humanity (100) + spring island (100) = 250
    expect(
      canHaveBuddies({
        game: {
          ...game,
          verified: true,
          island: { ...game.island, type: "spring" },
        },
        now,
      }),
    ).toBe(true);
  });

  it("requires a Beta Pass on mainnet", () => {
    const network = CONFIG.NETWORK;
    (CONFIG as any).NETWORK = "mainnet";

    try {
      expect(
        canHaveBuddies({ game: { ...eligible, inventory: {} }, now }),
      ).toBe(false);
      expect(
        canHaveBuddies({
          game: { ...eligible, inventory: { "Beta Pass": new Decimal(1) } },
          now,
        }),
      ).toBe(true);
    } finally {
      (CONFIG as any).NETWORK = network;
    }
  });
});
