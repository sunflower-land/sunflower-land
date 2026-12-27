import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import Decimal from "decimal.js-light";

import {
  INITIAL_BUMPKIN,
  INVENTORY_LIMIT,
  TEST_FARM,
} from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import {
  CHAPTER_CROP_WEEK,
  CHAPTER_CROP_WEEK_SEED,
} from "features/game/types/chapterCropWeek";

import { planSeedPurchases } from "./planSeedPurchases";
import { CONFIG } from "lib/config";

const GAME_STATE: GameState = {
  ...TEST_FARM,
  coins: 1000,
  inventory: {
    ...TEST_FARM.inventory,
    "Crop Plot": new Decimal(10),
  },
};

describe("planSeedPurchases", () => {
  it("plans the max affordable amount of an affordable seed", () => {
    const plan = planSeedPurchases(GAME_STATE, ["Sunflower Seed"], Date.now());

    expect(plan.purchases).toHaveLength(1);
    expect(plan.purchases[0].seedName).toBe("Sunflower Seed");
    expect(plan.purchases[0].amount).toBeGreaterThan(0);
    expect(plan.totalCost).toBeGreaterThan(0);
  });

  it("spends the shared coin pool in list order, skipping seeds it can no longer afford", () => {
    // Sunflower Seed (0.01) is priced far below Pumpkin Seed (0.2) - with a
    // tight budget the first seed in the list should eat the whole pool,
    // leaving nothing for the second.
    const state: GameState = {
      ...GAME_STATE,
      coins: 0.01,
      bumpkin: { ...INITIAL_BUMPKIN, experience: 100 },
    };

    const plan = planSeedPurchases(
      state,
      ["Sunflower Seed", "Pumpkin Seed"],
      Date.now(),
    );

    expect(plan.purchases.map((p) => p.seedName)).toEqual(["Sunflower Seed"]);
  });

  it("does not plan the same seed twice when it appears more than once in the input", () => {
    const plan = planSeedPurchases(
      GAME_STATE,
      ["Sunflower Seed", "Sunflower Seed"],
      Date.now(),
    );

    expect(plan.purchases).toHaveLength(1);
  });

  it("is not price-limited by coins when the seed is free (e.g. Kuebiko built)", () => {
    const state: GameState = {
      ...GAME_STATE,
      coins: 0,
      collectibles: {
        Kuebiko: [
          {
            id: "1",
            coordinates: { x: 0, y: 0 },
            createdAt: 0,
            readyAt: 0,
          },
        ],
      },
    };

    const plan = planSeedPurchases(state, ["Sunflower Seed"], Date.now());

    expect(plan.purchases).toHaveLength(1);
    expect(plan.purchases[0].price).toBe(0);
    expect(plan.totalCost).toBe(0);
  });

  it("skips a seed whose planting spot is present but below 1", () => {
    const state: GameState = {
      ...GAME_STATE,
      inventory: {
        ...GAME_STATE.inventory,
        "Crop Plot": new Decimal(0),
      },
    };

    const plan = planSeedPurchases(state, ["Sunflower Seed"], Date.now());

    expect(plan.purchases).toHaveLength(0);
  });

  // Regression: a farm that has never unlocked a Fruit Patch has no
  // "Fruit Patch" key in inventory at all (not a 0) - the plan must treat
  // a missing key the same as zero, not silently include the seed.
  it("skips a seed whose planting spot is missing from inventory entirely", () => {
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: { ...INITIAL_BUMPKIN, experience: 1_000_000 },
      inventory: {
        ...GAME_STATE.inventory,
        "Fruit Patch": undefined,
      },
      stock: {
        ...GAME_STATE.stock,
        "Tomato Seed": new Decimal(10),
      },
    };

    const plan = planSeedPurchases(state, ["Tomato Seed"], Date.now());

    expect(plan.purchases).toHaveLength(0);
  });

  it("skips a seed locked by the bumpkin's level", () => {
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: { ...INITIAL_BUMPKIN, experience: 0 },
    };

    // Pumpkin Seed requires level 2
    const plan = planSeedPurchases(state, ["Pumpkin Seed"], Date.now());

    expect(plan.purchases).toHaveLength(0);
  });

  it("skips a seed that is out of stock", () => {
    const state: GameState = {
      ...GAME_STATE,
      stock: {
        ...GAME_STATE.stock,
        "Sunflower Seed": new Decimal(0),
      },
    };

    const plan = planSeedPurchases(state, ["Sunflower Seed"], Date.now());

    expect(plan.purchases).toHaveLength(0);
  });

  it("skips a seed that would exceed the inventory limit", () => {
    const state: GameState = {
      ...GAME_STATE,
      inventory: {
        ...GAME_STATE.inventory,
        "Sunflower Seed": new Decimal(1_000_000),
      },
    };

    const plan = planSeedPurchases(state, ["Sunflower Seed"], Date.now());

    expect(plan.purchases).toHaveLength(0);
  });

  it("still plans a purchase when inventory has a stray fractional remainder below the limit", () => {
    // Simulates a historical bug that left a fractional amount in the
    // inventory (seeds are always meant to be whole units). The player is
    // still one whole seed under the limit and should get a plan.
    const sunflowerLimit =
      INVENTORY_LIMIT(GAME_STATE)["Sunflower Seed"] ?? new Decimal(0);
    const state: GameState = {
      ...GAME_STATE,
      inventory: {
        ...GAME_STATE.inventory,
        "Sunflower Seed": sunflowerLimit.minus(1).plus(0.5),
      },
    };

    const plan = planSeedPurchases(state, ["Sunflower Seed"], Date.now());

    expect(plan.purchases).toHaveLength(1);
    expect(plan.purchases[0].amount).toBe(1);
  });

  it("skips full moon seeds outside of a full moon", () => {
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: { ...INITIAL_BUMPKIN, experience: 1_000_000 },
      inventory: {
        ...GAME_STATE.inventory,
        "Fruit Patch": new Decimal(10),
      },
      stock: {
        ...GAME_STATE.stock,
        "Celestine Seed": new Decimal(5),
      },
    };

    const plan = planSeedPurchases(state, ["Celestine Seed"], Date.now());

    expect(plan.purchases).toHaveLength(0);
  });

  it("includes full moon seeds during an active full moon", () => {
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: { ...INITIAL_BUMPKIN, experience: 1_000_000 },
      inventory: {
        ...GAME_STATE.inventory,
        "Fruit Patch": new Decimal(10),
      },
      stock: {
        ...GAME_STATE.stock,
        "Celestine Seed": new Decimal(5),
      },
      // Weather skips the tutorial island.
      island: { type: "spring" },
      weather: {
        forecast: [],
        overlays: [
          {
            name: "fullMoon",
            startAt: Date.now() - 60_000,
            endAt: Date.now() + 60_000,
          },
        ],
      },
    };

    const plan = planSeedPurchases(state, ["Celestine Seed"], Date.now());

    expect(plan.purchases).toHaveLength(1);
    expect(plan.purchases[0].seedName).toBe("Celestine Seed");
  });

  describe("without the Weather flag", () => {
    // Weather is on for everyone from Mon 7 Dec 2026, so it's off here only
    // before then.
    const BEFORE_GO_LIVE = Date.UTC(2026, 11, 6, 12);
    beforeEach(() => {
      vi.useFakeTimers({ now: BEFORE_GO_LIVE });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    it("includes full moon seeds during a calendar full moon", () => {
      const state: GameState = {
        ...GAME_STATE,
        bumpkin: { ...INITIAL_BUMPKIN, experience: 1_000_000 },
        inventory: {
          ...GAME_STATE.inventory,
          "Fruit Patch": new Decimal(10),
        },
        stock: {
          ...GAME_STATE.stock,
          "Celestine Seed": new Decimal(5),
        },
        calendar: {
          ...GAME_STATE.calendar,
          fullMoon: { startedAt: Date.now(), triggeredAt: Date.now() },
        },
      };

      const plan = planSeedPurchases(state, ["Celestine Seed"], Date.now());

      expect(plan.purchases).toHaveLength(1);
      expect(plan.purchases[0].seedName).toBe("Celestine Seed");
    });
  });

  describe("Chapter Crop Week seed", () => {
    // adminFeatureFlag is always on for testnet (CI runs with VITE_NETWORK=amoy),
    // so pin mainnet to exercise the real Gift Giver + Beta Pass rule. Restored
    // in afterEach (with the fake timers) so a failing assertion can't leak
    // either into later tests.
    let previousNetwork: (typeof CONFIG)["NETWORK"];
    beforeEach(() => {
      previousNetwork = CONFIG.NETWORK;
      CONFIG.NETWORK = "mainnet";
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
      CONFIG.NETWORK = previousNetwork;
    });

    const stocked: GameState = {
      ...GAME_STATE,
      stock: {
        ...GAME_STATE.stock,
        [CHAPTER_CROP_WEEK_SEED]: new Decimal(5),
      },
    };
    const admin: GameState = {
      ...stocked,
      wardrobe: { ...stocked.wardrobe, "Gift Giver": 1 },
      inventory: { ...stocked.inventory, "Beta Pass": new Decimal(1) },
    };

    it("skips the seed for regular players outside of the event window", () => {
      vi.setSystemTime(CHAPTER_CROP_WEEK.startDate.getTime() - 1);

      const plan = planSeedPurchases(
        stocked,
        [CHAPTER_CROP_WEEK_SEED],
        Date.now(),
      );

      expect(plan.purchases).toHaveLength(0);
    });

    it("includes the seed for admin testers before the event window", () => {
      vi.setSystemTime(CHAPTER_CROP_WEEK.startDate.getTime() - 1);

      const plan = planSeedPurchases(
        admin,
        [CHAPTER_CROP_WEEK_SEED],
        Date.now(),
      );

      expect(plan.purchases).toHaveLength(1);
      expect(plan.purchases[0].seedName).toBe(CHAPTER_CROP_WEEK_SEED);
    });

    it("includes the seed for everyone during the event window", () => {
      vi.setSystemTime(CHAPTER_CROP_WEEK.startDate.getTime());

      const plan = planSeedPurchases(
        stocked,
        [CHAPTER_CROP_WEEK_SEED],
        Date.now(),
      );

      expect(plan.purchases).toHaveLength(1);
      expect(plan.purchases[0].seedName).toBe(CHAPTER_CROP_WEEK_SEED);
    });

    it("skips the seed for everyone, admins included, after the event ends", () => {
      vi.setSystemTime(CHAPTER_CROP_WEEK.endDate.getTime());

      expect(
        planSeedPurchases(admin, [CHAPTER_CROP_WEEK_SEED], Date.now())
          .purchases,
      ).toHaveLength(0);
    });
  });
});
