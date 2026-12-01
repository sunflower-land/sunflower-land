import { TEST_FARM } from "features/game/lib/constants";
import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import {
  COMMUNITY_HARVEST_TIERS,
  type CommunityHarvestTier,
  getClaimError,
  getCompost,
  getPlantablePlots,
  getPlantError,
} from "./communityGarden";
import { CROPS } from "./crops";
import type { GameState } from "./game";

const now = new Date("2026-12-02T12:00:00Z").getTime();
const ownerId = 1;
const planterId = 2;

const owner: GameState = {
  ...TEST_FARM,
  collectibles: {
    "Community Garden": [{ id: "1", coordinates: { x: 0, y: 0 } }],
  },
};

const base = {
  owner,
  ownerId,
  // Column 2 is plots 2 and 6
  slots: { 2: { farmId: planterId, since: 0 } },
  plots: {},
  planter: { ...TEST_FARM, coins: 250 },
  planterId,
  plotIndex: 2,
  now,
};

describe("getPlantError", () => {
  it("allows a buddy to plant in their own column", () => {
    expect(getPlantError(base)).toBe(undefined);
    expect(getPlantError({ ...base, plotIndex: 6 })).toBe(undefined);
  });

  it("stops the owner planting", () => {
    expect(getPlantError({ ...base, planterId: ownerId })).toBe(
      "Cannot plant in your own garden",
    );
  });

  it("requires the garden to be placed", () => {
    expect(
      getPlantError({ ...base, owner: { ...owner, collectibles: {} } }),
    ).toBe("Community Garden is not placed");
    expect(
      getPlantError({
        ...base,
        owner: {
          ...owner,
          collectibles: { "Community Garden": [{ id: "1" }] },
        },
      }),
    ).toBe("Community Garden is not placed");
  });

  it.each([-1, 8, 2.5])("rejects plot %s", (plotIndex) => {
    expect(getPlantError({ ...base, plotIndex })).toBe("Plot does not exist");
  });

  it("requires a buddy", () => {
    expect(getPlantError({ ...base, slots: {} })).toBe("Not a buddy");
  });

  it("stops a buddy planting in another column", () => {
    expect(getPlantError({ ...base, plotIndex: 3 })).toBe(
      "Plot belongs to a buddy",
    );
  });

  it("requires the plot to be empty", () => {
    expect(
      getPlantError({
        ...base,
        plots: { 2: { farmId: planterId, plantedAt: 0 } },
      }),
    ).toBe("Plot is not empty");
  });

  it("allows each plot once per UTC day", () => {
    const planted = (date: string, plots: number[]) =>
      getPlantError({ ...base, plantedToday: { date, plots } });

    expect(planted("2026-12-02", [2])).toBe("Plot already planted today");
    expect(planted("2026-12-02", [6])).toBe(undefined);
    expect(planted("2026-12-01", [2])).toBe(undefined);
  });

  it("costs 250 coins", () => {
    expect(
      getPlantError({ ...base, planter: { ...base.planter, coins: 249 } }),
    ).toBe("Insufficient coins");
  });

  describe("on mainnet", () => {
    const network = CONFIG.NETWORK;
    beforeEach(() => ((CONFIG as any).NETWORK = "mainnet"));
    afterEach(() => ((CONFIG as any).NETWORK = network));

    const pass = { inventory: { "Beta Pass": new Decimal(1) } };
    const noPass = { inventory: {} };

    it.each([
      [noPass, pass, "Community Garden is not available"],
      [pass, noPass, "Community Garden is not available"],
      [pass, pass, undefined],
    ])("requires a Beta Pass on both farms", (mine, theirs, error) => {
      expect(
        getPlantError({
          ...base,
          owner: { ...base.owner, ...theirs },
          planter: { ...base.planter, ...mine },
        }),
      ).toBe(error);
    });
  });
});

describe("getClaimError", () => {
  const error = (
    tier: CommunityHarvestTier,
    byBuddy: Record<number, number>,
    claimedTiers: CommunityHarvestTier[] = [],
  ) =>
    getClaimError({
      tier,
      compost: {
        week: "2026-11-30",
        harvested: Object.values(byBuddy).reduce((sum, n) => sum + n, 0),
        byBuddy,
        claimedTiers,
      },
    });

  it("requires the tier to exist", () => {
    expect(error(4 as CommunityHarvestTier, { 1: 50 })).toBe(
      "Tier does not exist",
    );
  });

  it.each([
    // tier, one harvest short of 10 / 25 / 45
    [1, { 1: 5, 2: 4 }],
    [2, { 1: 8, 2: 8, 3: 8 }],
    [3, { 1: 11, 2: 11, 3: 11, 4: 11 }],
  ] as const)("requires enough harvests for tier %s", (tier, byBuddy) => {
    expect(error(tier, byBuddy)).toBe("Not enough harvests");
  });

  it.each([
    // enough harvests, but one buddy short of 2 / 3 / 4
    [1, { 1: 10 }],
    [2, { 1: 13, 2: 12 }],
    [3, { 1: 15, 2: 15, 3: 15 }],
  ] as const)("requires enough buddies for tier %s", (tier, byBuddy) => {
    expect(error(tier, byBuddy)).toBe("Not enough buddies");
  });

  it("does not count a buddy without any harvests", () => {
    expect(error(1, { 1: 10, 2: 0 })).toBe("Not enough buddies");
  });

  it.each([
    [1, { 1: 5, 2: 5 }],
    [2, { 1: 9, 2: 8, 3: 8 }],
    [3, { 1: 12, 2: 11, 3: 11, 4: 11 }],
  ] as const)("allows tier %s at its thresholds, once", (tier, byBuddy) => {
    expect(error(tier, byBuddy)).toBe(undefined);
    expect(error(tier, byBuddy, [tier])).toBe("Tier already claimed");
  });
});

describe("getCompost", () => {
  it("reads a bin from another week as empty", () => {
    const compost = {
      week: "2026-11-30",
      harvested: 5,
      byBuddy: { 1: 5 },
      claimedTiers: [],
    };

    expect(getCompost({ compost, now })).toEqual(compost);
    expect(
      getCompost({ compost: { ...compost, week: "2026-11-23" }, now }),
    ).toEqual({
      week: "2026-11-30",
      harvested: 0,
      byBuddy: {},
      claimedTiers: [],
    });
  });
});

describe("getPlantablePlots", () => {
  it("lists the two plots in the buddy's column", () => {
    expect(getPlantablePlots(base)).toEqual([2, 6]);
  });
});

describe("COMMUNITY_HARVEST_TIERS", () => {
  it("pays less in total than the coins spent to reach tier 3", () => {
    // 45 harvests x 250 coins = 11,250. Gems valued at 50 coins each.
    // 425 + 1,250 + 2,450 = 4,125
    const COINS_PER_GEM = 50;
    const value = Object.values(COMMUNITY_HARVEST_TIERS)
      .flatMap(({ items }) => Object.entries(items))
      .reduce(
        (total, [name, amount]) =>
          total +
          amount *
            (name === "Gem"
              ? COINS_PER_GEM
              : CROPS[name as keyof typeof CROPS].sellPrice),
        0,
      );

    expect(value).toBe(4125);
  });
});
