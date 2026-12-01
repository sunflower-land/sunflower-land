import { TEST_FARM } from "features/game/lib/constants";
import {
  COMMUNITY_HARVEST_TIERS,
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
  socialFarming: {
    ...TEST_FARM.socialFarming,
    // Column 2 is plots 2 and 6
    buddies: { slots: { 2: { farmId: planterId, since: 0 } } },
  },
};

const planter: GameState = {
  ...TEST_FARM,
  coins: 250,
  socialFarming: {
    ...TEST_FARM.socialFarming,
    buddies: { slots: { 0: { farmId: ownerId, since: 0 } } },
  },
};

const base = { owner, ownerId, planter, planterId, plotIndex: 2, now };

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

  it("requires both sides to be buddies", () => {
    expect(
      getPlantError({
        ...base,
        owner: { ...owner, socialFarming: TEST_FARM.socialFarming },
      }),
    ).toBe("Not a buddy");
    expect(
      getPlantError({
        ...base,
        planter: { ...planter, socialFarming: TEST_FARM.socialFarming },
      }),
    ).toBe("Not a buddy");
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
        owner: {
          ...owner,
          communityGarden: {
            plots: { 2: { farmId: planterId, plantedAt: 0 } },
            compost: { week: "", harvested: 0, byBuddy: {}, claimedTiers: [] },
          },
        },
      }),
    ).toBe("Plot is not empty");
  });

  it("allows each plot once per UTC day", () => {
    const planted = (date: string, plots: string[]): GameState => ({
      ...planter,
      socialFarming: {
        ...planter.socialFarming,
        buddies: {
          slots: { 0: { farmId: ownerId, since: 0 } },
          gardenPlanted: { date, plots },
        },
      },
    });

    expect(
      getPlantError({ ...base, planter: planted("2026-12-02", ["1:2"]) }),
    ).toBe("Plot already planted today");
    // The other plot, the same plot elsewhere, and yesterday are all fine
    expect(
      getPlantError({
        ...base,
        planter: planted("2026-12-02", ["1:6", "9:2"]),
      }),
    ).toBe(undefined);
    expect(
      getPlantError({ ...base, planter: planted("2026-12-01", ["1:2"]) }),
    ).toBe(undefined);
  });

  it("costs 250 coins", () => {
    expect(
      getPlantError({ ...base, planter: { ...planter, coins: 249 } }),
    ).toBe("Insufficient coins");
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
