import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { harvestGarden } from "./harvestGarden";

const HOUR = 60 * 60 * 1000;
// A Wednesday: the week runs Monday 2026-11-30 to Sunday 2026-12-06
const now = new Date("2026-12-02T12:00:00Z").getTime();
const WEEK = "2026-11-30";

const garden = (
  communityGarden: Partial<NonNullable<GameState["communityGarden"]>>,
): GameState => ({
  ...TEST_FARM,
  collectibles: {
    "Community Garden": [{ id: "1", coordinates: { x: 0, y: 0 } }],
  },
  communityGarden: {
    plots: {},
    compost: { week: WEEK, harvested: 0, byBuddy: {}, claimedTiers: [] },
    ...communityGarden,
  },
});

const harvest = (state: GameState, plotIndex = 0, createdAt = now) =>
  harvestGarden({
    state,
    action: { type: "garden.harvested", plotIndex },
    createdAt,
  });

describe("harvestGarden", () => {
  it("requires the garden to be placed", () => {
    expect(() => harvest({ ...garden({}), collectibles: {} })).toThrow(
      "Community Garden is not placed",
    );
  });

  // A buddy can leave, which clears their plants on the server, while the
  // owner's client still shows them. Throwing would reject the whole save.
  it("does nothing when the plot is already empty", () => {
    const state = garden({});

    expect(harvest(state)).toEqual(state);
    expect(harvest({ ...state, communityGarden: undefined })).toEqual({
      ...state,
      communityGarden: undefined,
    });
  });

  it("requires the plant to be ripe", () => {
    const state = garden({
      plots: { 0: { farmId: 7, plantedAt: now - 8 * HOUR + 1 } },
    });

    expect(() => harvest(state)).toThrow("Plant is not ready");
  });

  it("empties the plot and credits the buddy after 8 hours", () => {
    const state = garden({
      plots: {
        0: { farmId: 7, plantedAt: now - 8 * HOUR },
        1: { farmId: 9, plantedAt: now - 8 * HOUR },
      },
    });

    const result = harvest(state).communityGarden;

    expect(result?.plots).toEqual({
      1: { farmId: 9, plantedAt: now - 8 * HOUR },
    });
    expect(result?.compost).toEqual({
      week: WEEK,
      harvested: 1,
      byBuddy: { 7: 1 },
      claimedTiers: [],
    });
  });

  it("adds to the buddy's existing credit", () => {
    const state = garden({
      plots: { 4: { farmId: 7, plantedAt: 0 } },
      compost: {
        week: WEEK,
        harvested: 5,
        byBuddy: { 7: 2, 9: 3 },
        claimedTiers: [1],
      },
    });

    expect(harvest(state, 4).communityGarden?.compost).toEqual({
      week: WEEK,
      harvested: 6,
      byBuddy: { 7: 3, 9: 3 },
      claimedTiers: [1],
    });
  });

  it("starts a new bin when the week has changed", () => {
    const state = garden({
      plots: { 0: { farmId: 7, plantedAt: 0 } },
      compost: {
        week: "2026-11-23",
        harvested: 50,
        byBuddy: { 9: 50 },
        claimedTiers: [1, 2, 3],
      },
    });

    expect(harvest(state).communityGarden?.compost).toEqual({
      week: WEEK,
      harvested: 1,
      byBuddy: { 7: 1 },
      claimedTiers: [],
    });
  });

  it("gives nothing to the owner", () => {
    const state = garden({ plots: { 0: { farmId: 7, plantedAt: 0 } } });
    const result = harvest(state);

    expect(result.inventory).toEqual(state.inventory);
    expect(result.coins).toEqual(state.coins);
  });

  it("tracks the harvest", () => {
    const state = garden({ plots: { 0: { farmId: 7, plantedAt: 0 } } });

    expect(harvest(state).farmActivity["Community Garden Harvested"]).toBe(1);
  });

  describe("on mainnet", () => {
    const network = CONFIG.NETWORK;
    beforeEach(() => ((CONFIG as any).NETWORK = "mainnet"));
    afterEach(() => ((CONFIG as any).NETWORK = network));

    const ripe = garden({ plots: { 0: { farmId: 7, plantedAt: 0 } } });

    it("is closed to players without a Beta Pass", () => {
      expect(() => harvest({ ...ripe, inventory: {} })).toThrow(
        "Community Garden is not available",
      );
    });

    it("is open to Beta Pass holders", () => {
      const state = { ...ripe, inventory: { "Beta Pass": new Decimal(1) } };

      expect(harvest(state).communityGarden?.compost.harvested).toBe(1);
    });
  });
});
