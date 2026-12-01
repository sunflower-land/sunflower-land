import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import { TEST_FARM } from "features/game/lib/constants";
import type { CommunityHarvestTier } from "features/game/types/communityGarden";
import type { GameState } from "features/game/types/game";
import { claimCommunityHarvest } from "./claimCommunityHarvest";

const now = new Date("2026-12-02T12:00:00Z").getTime();
const WEEK = "2026-11-30";

const withBin = (
  byBuddy: Record<number, number>,
  claimedTiers: CommunityHarvestTier[] = [],
  week = WEEK,
): GameState => ({
  ...TEST_FARM,
  inventory: {},
  collectibles: {
    "Community Garden": [{ id: "1", coordinates: { x: 0, y: 0 } }],
  },
  communityGarden: {
    plots: {},
    compost: {
      week,
      harvested: Object.values(byBuddy).reduce((sum, n) => sum + n, 0),
      byBuddy,
      claimedTiers,
    },
  },
});

const claim = (state: GameState, tier: CommunityHarvestTier) =>
  claimCommunityHarvest({
    state,
    action: { type: "garden.harvestClaimed", tier },
    createdAt: now,
  });

describe("claimCommunityHarvest", () => {
  it("requires the garden to be placed", () => {
    expect(() =>
      claim({ ...withBin({ 1: 5, 2: 5 }), collectibles: {} }, 1),
    ).toThrow("Community Garden is not placed");
  });

  it("requires the tier to exist", () => {
    expect(() =>
      claim(withBin({ 1: 5, 2: 5 }), 4 as CommunityHarvestTier),
    ).toThrow("Tier does not exist");
  });

  it.each([
    // tier, one harvest short of 10 / 25 / 45
    [1, { 1: 5, 2: 4 }],
    [2, { 1: 8, 2: 8, 3: 8 }],
    [3, { 1: 11, 2: 11, 3: 11, 4: 11 }],
  ] as const)("requires enough harvests for tier %s", (tier, byBuddy) => {
    expect(() => claim(withBin(byBuddy), tier)).toThrow("Not enough harvests");
  });

  it.each([
    // enough harvests, but one buddy short of 2 / 3 / 4
    [1, { 1: 10 }],
    [2, { 1: 13, 2: 12 }],
    [3, { 1: 15, 2: 15, 3: 15 }],
  ] as const)("requires enough buddies for tier %s", (tier, byBuddy) => {
    expect(() => claim(withBin(byBuddy), tier)).toThrow("Not enough buddies");
  });

  it("does not count a buddy without any harvests", () => {
    expect(() => claim(withBin({ 1: 10, 2: 0 }), 1)).toThrow(
      "Not enough buddies",
    );
  });

  it("does not count another week's bin", () => {
    expect(() => claim(withBin({ 1: 5, 2: 5 }, [], "2026-11-23"), 1)).toThrow(
      "Not enough harvests",
    );
  });

  it("can only be claimed once per week", () => {
    expect(() => claim(withBin({ 1: 5, 2: 5 }, [1]), 1)).toThrow(
      "Tier already claimed",
    );
  });

  it.each([
    [1, { 1: 5, 2: 5 }, { Cauliflower: 100 }],
    [2, { 1: 9, 2: 8, 3: 8 }, { Eggplant: 100, Corn: 50 }],
    [3, { 1: 12, 2: 11, 3: 11, 4: 11 }, { Kale: 100, Radish: 100, Gem: 10 }],
  ] as const)("grants the fixed bundle for tier %s", (tier, byBuddy, items) => {
    const result = claim(withBin(byBuddy), tier);

    expect(
      Object.fromEntries(
        Object.entries(result.inventory).map(([name, n]) => [
          name,
          n.toNumber(),
        ]),
      ),
    ).toEqual(items);
    expect(result.communityGarden?.compost.claimedTiers).toEqual([tier]);
  });

  it("adds to existing items and records the claim beside earlier ones", () => {
    const state = {
      ...withBin({ 1: 9, 2: 8, 3: 8 }, [1]),
      inventory: { Corn: new Decimal(3) },
    };

    const result = claim(state, 2);

    expect(result.inventory.Corn).toEqual(new Decimal(53));
    expect(result.communityGarden?.compost.claimedTiers).toEqual([1, 2]);
    expect(result.communityGarden?.compost.harvested).toBe(25);
  });

  it("tracks the claim", () => {
    const result = claim(withBin({ 1: 5, 2: 5 }), 1);

    expect(result.farmActivity["Community Harvest Claimed"]).toBe(1);
  });

  it("is closed to players without a Beta Pass on mainnet", () => {
    const network = CONFIG.NETWORK;
    (CONFIG as any).NETWORK = "mainnet";

    try {
      expect(() => claim(withBin({ 1: 5, 2: 5 }), 1)).toThrow(
        "Community Garden is not available",
      );
    } finally {
      (CONFIG as any).NETWORK = network;
    }
  });
});
