import { TEST_FARM } from "features/game/lib/constants";
import {
  canHaveBuddies,
  getActiveBuddyRequests,
  getBuddySlot,
  getFreeBuddySlot,
} from "./buddies";
import type { Buddies } from "./buddies";
import type { GameState } from "./game";
import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-02T12:00:00Z").getTime();

describe("getBuddySlot", () => {
  it("finds the slot a buddy occupies", () => {
    const buddies: Buddies = { slots: { 2: { farmId: 7, since: 0 } } };

    expect(getBuddySlot({ socialFarming: { buddies }, farmId: 7 })).toBe(2);
    expect(getBuddySlot({ socialFarming: { buddies }, farmId: 8 })).toBe(
      undefined,
    );
    expect(getBuddySlot({ socialFarming: {}, farmId: 7 })).toBe(undefined);
  });
});

describe("getFreeBuddySlot", () => {
  it("skips taken and locked slots", () => {
    const buddies: Buddies = {
      slots: { 0: { farmId: 7, since: 0 } },
      slotLockedUntil: { 1: now + 1, 2: now },
    };

    expect(getFreeBuddySlot({ socialFarming: { buddies }, now })).toBe(2);
  });

  it("starts at the first slot", () => {
    expect(getFreeBuddySlot({ socialFarming: {}, now })).toBe(0);
  });

  it("has nothing free when all four are taken", () => {
    const buddies: Buddies = {
      slots: {
        0: { farmId: 1, since: 0 },
        1: { farmId: 2, since: 0 },
        2: { farmId: 3, since: 0 },
        3: { farmId: 4, since: 0 },
      },
    };

    expect(getFreeBuddySlot({ socialFarming: { buddies }, now })).toBe(
      undefined,
    );
  });
});

describe("getActiveBuddyRequests", () => {
  it("drops requests after 3 days", () => {
    const buddies: Buddies = {
      slots: {},
      requests: {
        1: { direction: "sent", createdAt: now - 3 * DAY },
        2: { direction: "received", createdAt: now - 3 * DAY + 1 },
      },
    };

    expect(getActiveBuddyRequests({ socialFarming: { buddies }, now })).toEqual(
      { 2: { direction: "received", createdAt: now - 3 * DAY + 1 } },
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
