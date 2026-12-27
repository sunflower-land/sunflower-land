import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { selectPlayerBadge } from "./selectPlayerBadge";
import {
  getAvailablePlayerBadges,
  getPlayerBadgeKey,
} from "features/game/types/playerBadges";

const now = Date.now();

const GOBLIN: GameState = {
  ...TEST_FARM,
  faction: { name: "goblins", pledgedAt: now - 1000, history: {} },
};

const VIP: GameState = {
  ...TEST_FARM,
  vip: { bundles: [], expiresAt: now + 1000 },
};

describe("badge.selected", () => {
  it("selects the island badge, which every farm has", () => {
    const state = selectPlayerBadge({
      state: TEST_FARM,
      action: { type: "badge.selected", badge: "island" },
      createdAt: now,
    });

    expect(state.settings.badge).toEqual("island");
  });

  it("selects the faction badge for a farm in a faction", () => {
    const state = selectPlayerBadge({
      state: GOBLIN,
      action: { type: "badge.selected", badge: "faction" },
      createdAt: now,
    });

    expect(state.settings.badge).toEqual("faction");
  });

  it("refuses the faction badge without a faction", () => {
    expect(() =>
      selectPlayerBadge({
        state: TEST_FARM,
        action: { type: "badge.selected", badge: "faction" },
        createdAt: now,
      }),
    ).toThrow("Badge not unlocked");
  });

  it("selects the VIP badge while VIP is active", () => {
    const state = selectPlayerBadge({
      state: VIP,
      action: { type: "badge.selected", badge: "vip" },
      createdAt: now,
    });

    expect(state.settings.badge).toEqual("vip");
  });

  it("refuses the VIP badge once VIP has expired", () => {
    expect(() =>
      selectPlayerBadge({
        state: VIP,
        action: { type: "badge.selected", badge: "vip" },
        createdAt: now + 2000,
      }),
    ).toThrow("Badge not unlocked");
  });

  it("refuses an unknown badge", () => {
    expect(() =>
      selectPlayerBadge({
        state: TEST_FARM,
        action: {
          type: "badge.selected",
          badge: "crown" as unknown as "island",
        },
        createdAt: now,
      }),
    ).toThrow("Invalid badge");
  });

  it("clears the badge", () => {
    const state = selectPlayerBadge({
      state: {
        ...TEST_FARM,
        settings: { ...TEST_FARM.settings, badge: "island" },
      },
      action: { type: "badge.selected" },
      createdAt: now,
    });

    expect(state.settings.badge).toBeUndefined();
  });
});

describe("getAvailablePlayerBadges", () => {
  it("offers only the island to a farm with no faction or VIP", () => {
    expect(getAvailablePlayerBadges({ game: TEST_FARM, now })).toEqual([
      "island",
    ]);
  });

  it("offers faction, VIP and island when all are unlocked", () => {
    const game: GameState = {
      ...GOBLIN,
      vip: VIP.vip,
    };

    expect(getAvailablePlayerBadges({ game, now })).toEqual([
      "faction",
      "vip",
      "island",
    ]);
  });

  it("counts a Lifetime Farmer Banner as VIP", () => {
    const game: GameState = {
      ...TEST_FARM,
      inventory: { "Lifetime Farmer Banner": new Decimal(1) },
    };

    expect(getAvailablePlayerBadges({ game, now })).toContain("vip");
  });
});

describe("getPlayerBadgeKey", () => {
  it("shows nothing until a badge is selected", () => {
    expect(getPlayerBadgeKey({ game: GOBLIN, now })).toBeUndefined();
  });

  it("names the faction", () => {
    const game: GameState = {
      ...GOBLIN,
      settings: { ...GOBLIN.settings, badge: "faction" },
    };

    expect(getPlayerBadgeKey({ game, now })).toEqual("faction:goblins");
  });

  it("names the island type", () => {
    const game: GameState = {
      ...TEST_FARM,
      island: { type: "volcano" },
      settings: { ...TEST_FARM.settings, badge: "island" },
    };

    expect(getPlayerBadgeKey({ game, now })).toEqual("island:volcano");
  });

  it("hides a VIP badge once VIP has expired", () => {
    const game: GameState = {
      ...VIP,
      settings: { ...VIP.settings, badge: "vip" },
    };

    expect(getPlayerBadgeKey({ game, now })).toEqual("vip");
    expect(getPlayerBadgeKey({ game, now: now + 2000 })).toBeUndefined();
  });
});
