import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";

import {
  INITIAL_BUMPKIN,
  INVENTORY_LIMIT,
  TEST_FARM,
} from "features/game/lib/constants";
import { type CropSeedName, CROP_SEEDS } from "features/game/types/crops";
import type { GameState } from "features/game/types/game";

import {
  getBuyPrice,
  getFreeSunflowerSeedsLeft,
  seedBought,
  TUTORIAL_FREE_SUNFLOWER_SEEDS,
} from "./seedBought";
import { SEEDS } from "features/game/types/seeds";
import { CHAPTER_CROP_WEEK } from "features/game/types/chapterCropWeek";
import { CONFIG } from "lib/config";

// TEST_FARM's raw inventory doesn't carry planting-spot counts (Crop Plot,
// Fruit Patch, Flower Bed, Greenhouse) even though it owns crops/plots -
// tests that buy a seed without asserting a specific planting-spot scenario
// need these present so they aren't blocked by that unrelated gap.
const GAME_STATE: GameState = {
  ...TEST_FARM,
  inventory: {
    ...TEST_FARM.inventory,
    "Crop Plot": new Decimal(20),
    "Fruit Patch": new Decimal(5),
    "Flower Bed": new Decimal(5),
    Greenhouse: new Decimal(1),
  },
};

describe("seedBought", () => {
  const dateNow = Date.now();

  describe("Chapter Crop Week seed", () => {
    // adminFeatureFlag is always on for testnet (CI runs with VITE_NETWORK=amoy),
    // so pin mainnet to exercise the real Gift Giver + Beta Pass rule.
    let previousNetwork: (typeof CONFIG)["NETWORK"];
    beforeEach(() => {
      previousNetwork = CONFIG.NETWORK;
      CONFIG.NETWORK = "mainnet";
    });
    afterEach(() => {
      CONFIG.NETWORK = previousNetwork;
    });

    const beforeStart =
      CHAPTER_CROP_WEEK.startDate.getTime() - 24 * 60 * 60 * 1000;
    const stocked: GameState = {
      ...GAME_STATE,
      coins: 1000,
      stock: { ...GAME_STATE.stock, "Crystal Leaf Seed": new Decimal(10) },
    };
    const buy = (state: GameState, createdAt: number) =>
      seedBought({
        state,
        action: { type: "seed.bought", item: "Crystal Leaf Seed", amount: 1 },
        createdAt,
      });

    it("cannot be bought by regular players before the event starts", () => {
      expect(() => buy(stocked, beforeStart)).toThrow(
        "Chapter Crop Week is not active",
      );
    });

    it("can be bought by admin testers before the event starts", () => {
      const admin: GameState = {
        ...stocked,
        wardrobe: { ...stocked.wardrobe, "Gift Giver": 1 },
        inventory: { ...stocked.inventory, "Beta Pass": new Decimal(1) },
      };
      const state = buy(admin, beforeStart);
      expect(state.inventory["Crystal Leaf Seed"]).toEqual(new Decimal(1));
    });

    it("can be bought by everyone once the event starts", () => {
      const state = buy(stocked, CHAPTER_CROP_WEEK.startDate.getTime());
      expect(state.inventory["Crystal Leaf Seed"]).toEqual(new Decimal(1));
    });

    it("never sells a seed from a previous Chapter Crop Week, even in stock", () => {
      const retiredInStock: GameState = {
        ...stocked,
        wardrobe: { ...stocked.wardrobe, "Gift Giver": 1 },
        inventory: { ...stocked.inventory, "Beta Pass": new Decimal(1) },
        stock: { ...stocked.stock, "Saltwort Seed": new Decimal(10) },
      };

      expect(() =>
        seedBought({
          state: retiredInStock,
          action: { type: "seed.bought", item: "Saltwort Seed", amount: 1 },
          createdAt: CHAPTER_CROP_WEEK.startDate.getTime(),
        }),
      ).toThrow("This seed is no longer available");
    });

    it("cannot be bought by anyone after the event ends", () => {
      const admin: GameState = {
        ...stocked,
        wardrobe: { ...stocked.wardrobe, "Gift Giver": 1 },
        inventory: { ...stocked.inventory, "Beta Pass": new Decimal(1) },
      };
      expect(() => buy(admin, CHAPTER_CROP_WEEK.endDate.getTime())).toThrow(
        "This seed is no longer available",
      );
    });
  });

  it("throws an error if item is not a seed", () => {
    expect(() =>
      seedBought({
        state: GAME_STATE,
        action: {
          type: "seed.bought",
          item: "Goblin Key" as CropSeedName,
          amount: 1,
        },
      }),
    ).toThrow("This item is not a seed");
  });

  it("does not buy seed if required level is not reached", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: {
            ...INITIAL_BUMPKIN,
            experience: 0,
          },
          season: {
            season: "autumn",
            startedAt: 0,
          },
        },
        action: {
          type: "seed.bought",
          item: "Pumpkin Seed",
          amount: 1,
        },
      }),
    ).toThrow("Inadequate level");
  });

  it("does not buy a seed with an unusual amount", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          balance: new Decimal(1),
        },
        action: {
          type: "seed.bought",
          item: "Sunflower Seed",
          amount: 0.2,
        },
      }),
    ).toThrow("Invalid amount");
  });

  it("does not buy a seed that is not in stock", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          stock: {
            "Sunflower Seed": new Decimal(0),
          },
        },
        action: {
          type: "seed.bought",
          item: "Sunflower Seed",
          amount: 1,
        },
      }),
    ).toThrow("Not enough stock");
  });

  it("does not buy a seed if there is not enough funds", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          coins: 0,
        },
        action: {
          type: "seed.bought",
          item: "Sunflower Seed",
          amount: 1,
        },
      }),
    ).toThrow("Insufficient tokens");
  });

  it("throws an error when buying would exceed inventory limit", () => {
    const sunflowerLimit =
      INVENTORY_LIMIT(GAME_STATE)["Sunflower Seed"] ?? new Decimal(0);

    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          inventory: {
            ...GAME_STATE.inventory,
            "Sunflower Seed": sunflowerLimit,
          },
          stock: {
            "Sunflower Seed": new Decimal(1),
          },
          coins: 100,
        },
        action: {
          type: "seed.bought",
          item: "Sunflower Seed",
          amount: 1,
        },
      }),
    ).toThrow("Can't buy more seeds than the inventory limit");
  });

  it("allows buying up to the limit even if inventory has a stray fractional remainder below it", () => {
    const sunflowerLimit =
      INVENTORY_LIMIT(GAME_STATE)["Sunflower Seed"] ?? new Decimal(0);

    // Simulates a historical bug that left a fractional amount in the
    // inventory (seeds are always meant to be whole units). The player is
    // still one whole seed under the limit and should be able to buy.
    const state = seedBought({
      state: {
        ...GAME_STATE,
        inventory: {
          ...GAME_STATE.inventory,
          "Sunflower Seed": sunflowerLimit.minus(1).plus(0.5),
        },
        stock: {
          "Sunflower Seed": new Decimal(1),
        },
        coins: 100,
      },
      action: {
        type: "seed.bought",
        item: "Sunflower Seed",
        amount: 1,
      },
    });

    expect(state.inventory["Sunflower Seed"]).toEqual(
      sunflowerLimit.minus(1).plus(0.5).plus(1),
    );
  });

  it("subtracts the coins on purchase", () => {
    const coins = 1;
    const balance = new Decimal(1);
    const state = seedBought({
      state: {
        ...GAME_STATE,
        balance,
        coins,
      },
      action: {
        type: "seed.bought",
        item: "Sunflower Seed",
        amount: 1,
      },
    });

    expect(state.balance).toEqual(balance);
    expect(state.coins).toEqual(coins - CROP_SEEDS["Sunflower Seed"].price);
  });

  it("adds the newly bought seed to a players inventory", () => {
    const coins = 1;
    const item = "Sunflower Seed";
    const amount = 1;
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins,
      },
      action: {
        item,
        amount,
        type: "seed.bought",
      },
    });

    const oldAmount = GAME_STATE.inventory[item] ?? new Decimal(0);

    expect(state.inventory[item]).toEqual(oldAmount.add(amount));
  });

  it("purchases a seed that requires level 2", () => {
    const coins = 1;
    const item = "Pumpkin Seed";
    const amount = 1;
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          experience: 200,
        },
        season: {
          season: "autumn",
          startedAt: 0,
        },
      },
      action: {
        item,
        amount,
        type: "seed.bought",
      },
    });

    const oldAmount = GAME_STATE.inventory[item] ?? new Decimal(0);

    expect(state.coins).toEqual(coins - CROP_SEEDS[item].price);
    expect(state.inventory[item]).toEqual(oldAmount.add(amount));
  });

  it("buys seed in bulk given sufficient balance", () => {
    const coins = 100;
    const item = "Pumpkin Seed";
    const amount = 10;
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          experience: 200,
        },
        season: {
          season: "autumn",
          startedAt: 0,
        },
      },
      action: {
        item,
        amount,
        type: "seed.bought",
      },
    });

    const oldAmount = GAME_STATE.inventory[item] ?? new Decimal(0);

    expect(state.coins).toEqual(coins - CROP_SEEDS[item].price * amount);
    expect(state.inventory[item]).toEqual(oldAmount.add(amount));
  });

  it("increments the coin spent activity ", () => {
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins: 1,
      },
      action: {
        type: "seed.bought",
        item: "Sunflower Seed",
        amount: 1,
      },
    });
    expect(state.farmActivity["Coins Spent"]).toEqual(
      CROP_SEEDS["Sunflower Seed"].price,
    );
  });

  it("increments the seed bought activity ", () => {
    const amount = 1;
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins: 1,
      },
      action: {
        type: "seed.bought",
        item: "Sunflower Seed",
        amount,
      },
    });
    expect(state.farmActivity["Sunflower Seed Bought"]).toEqual(amount);
  });

  it("purchases seeds for free when Kuebiko is placed and ready", () => {
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins: 1,
        inventory: {
          ...GAME_STATE.inventory,
          "Sunflower Seed": new Decimal(0),
        },
        collectibles: {
          Kuebiko: [
            {
              id: "123",
              createdAt: dateNow,
              coordinates: { x: 1, y: 1 },
              // Ready at < now
              readyAt: dateNow - 5 * 60 * 1000,
            },
          ],
        },
      },
      action: {
        item: "Sunflower Seed",
        amount: 1,
        type: "seed.bought",
      },
    });

    expect(state.coins).toEqual(1);
    expect(state.inventory["Sunflower Seed"]).toEqual(new Decimal(1));
  });

  it("purchases sunflower seeds for free when Sunflower Shield is equipped", () => {
    const SHIELD_STATE: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          secondaryTool: "Sunflower Shield",
        },
      },
    };

    const state = seedBought({
      state: {
        ...SHIELD_STATE,
        coins: 1,
        inventory: {
          ...GAME_STATE.inventory,
          "Sunflower Seed": new Decimal(0),
        },
        collectibles: {},
      },
      action: {
        item: "Sunflower Seed",
        amount: 1,
        type: "seed.bought",
      },
    });

    expect(state.coins).toEqual(1);
    expect(state.inventory["Sunflower Seed"]).toEqual(new Decimal(1));
  });

  it("will not purchase seeds for free if Kuebiko is just in inventory", () => {
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins: 1,
        inventory: {
          ...GAME_STATE.inventory,
          "Sunflower Seed": new Decimal(0),
          Kuebiko: new Decimal(1),
        },
      },
      action: {
        item: "Sunflower Seed",
        amount: 1,
        type: "seed.bought",
      },
    });

    expect(state.coins).not.toEqual(1);
  });

  it("buys a fruit seed", () => {
    const coins = 100;
    const item = "Blueberry Seed";
    const amount = 1;
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins,
        bumpkin: {
          ...INITIAL_BUMPKIN,

          experience: 100000000,
        },
      },
      action: {
        item,
        amount,
        type: "seed.bought",
      },
    });

    const oldAmount = GAME_STATE.inventory[item] ?? new Decimal(0);

    expect(state.inventory[item]).toEqual(oldAmount.add(amount));
  });

  // Seedy Business — greenhouse seed cost x0.85/x0.8/x0.75 (rank 1 == now).
  it.each([
    [1, 0.85],
    [2, 0.8],
    [3, 0.75],
  ])(
    "discounts greenhouse seed cost with Seedy Business at rank %i",
    (rank, multiplier) => {
      const item = "Rice Seed";
      const { price } = getBuyPrice(item, SEEDS[item], {
        ...GAME_STATE,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Seedy Business": rank },
        },
      });

      expect(price).toEqual(SEEDS[item].price * multiplier);
    },
  );

  // Flower Sale — flower seed cost x0.8/x0.75/x0.7 (rank 1 == now).
  it.each([
    [1, 0.8],
    [2, 0.75],
    [3, 0.7],
  ])(
    "discounts flower seed cost with Flower Sale at rank %i",
    (rank, multiplier) => {
      const item = "Sunpetal Seed";
      const { price } = getBuyPrice(item, SEEDS[item], {
        ...GAME_STATE,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Flower Sale": rank },
        },
      });

      expect(price).toEqual(SEEDS[item].price * multiplier);
    },
  );

  it.each([
    [1, 0.9],
    [2, 0.85],
    [3, 0.8],
  ])(
    "discounts fruit seed cost with Fruity Heaven skill at rank %i",
    (rank, multiplier) => {
      const coins = 100;
      const item = "Blueberry Seed";
      const state = seedBought({
        state: {
          ...GAME_STATE,
          coins,
          bumpkin: {
            ...INITIAL_BUMPKIN,
            experience: 100000000,
            skills: { "Fruity Heaven": rank },
          },
        },
        action: {
          item,
          amount: 1,
          type: "seed.bought",
        },
      });

      expect(state.coins).toEqual(coins - SEEDS[item].price * multiplier);
    },
  );

  it("purchases flower seeds for free when Hungry Caterpillar is placed and ready", () => {
    const state = seedBought({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          experience: 100000000,
        },
        coins: 100,
        inventory: {
          ...GAME_STATE.inventory,
          "Sunflower Seed": new Decimal(0),
        },
        collectibles: {
          "Hungry Caterpillar": [
            {
              id: "123",
              createdAt: dateNow,
              coordinates: { x: 1, y: 1 },
              // Ready at < now
              readyAt: dateNow - 5 * 60 * 1000,
            },
          ],
        },
        island: {
          type: "spring",
        },
      },
      action: {
        item: "Lily Seed",
        amount: 1,
        type: "seed.bought",
      },
    });

    expect(state.coins).toEqual(100);
    expect(state.inventory["Lily Seed"]).toEqual(new Decimal(1));
  });

  it("requires Flower Bed to buy a flower seed", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          coins: Infinity,
          inventory: {
            "Flower Bed": new Decimal(0),
          },
        },
        action: {
          type: "seed.bought",
          item: "Lily Seed",
          amount: 1,
        },
      }),
    ).toThrow("You do not have the planting spot needed to plant this seed");

    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          coins: Infinity,
          inventory: {
            "Flower Bed": new Decimal(1),
          },
        },
        action: {
          type: "seed.bought",
          item: "Lily Seed",
          amount: 1,
        },
      }),
    ).not.toThrow();
  });

  it("requires Greenhouse to buy a greenhouse crop seed", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          coins: Infinity,
          inventory: {
            Greenhouse: new Decimal(0),
          },
        },
        action: {
          type: "seed.bought",
          item: "Rice Seed",
          amount: 1,
        },
      }),
    ).toThrow("You do not have the planting spot needed to plant this seed");

    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          coins: Infinity,
          inventory: {
            Greenhouse: new Decimal(1),
          },
        },
        action: {
          type: "seed.bought",
          item: "Rice Seed",
          amount: 1,
        },
      }),
    ).not.toThrow();
  });

  it("requires Greenhouse to buy a greenhouse fruit seed", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          coins: Infinity,
          inventory: {
            Greenhouse: new Decimal(0),
          },
        },
        action: {
          type: "seed.bought",
          item: "Grape Seed",
          amount: 1,
        },
      }),
    ).toThrow("You do not have the planting spot needed to plant this seed");

    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          inventory: {
            Greenhouse: new Decimal(1),
          },
          coins: Infinity,
        },
        action: {
          type: "seed.bought",
          item: "Grape Seed",
          amount: 1,
        },
      }),
    ).not.toThrow();
  });
  it("requires Fruit Patch to buy a fruit seed", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          coins: Infinity,
          inventory: {
            "Fruit Patch": new Decimal(0),
          },
          season: {
            season: "autumn",
            startedAt: 0,
          },
        },
        action: {
          type: "seed.bought",
          item: "Apple Seed",
          amount: 1,
        },
      }),
    ).toThrow("You do not have the planting spot needed to plant this seed");

    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          coins: Infinity,
          inventory: {
            "Fruit Patch": new Decimal(1),
          },
          season: {
            season: "autumn",
            startedAt: 0,
          },
        },
        action: {
          type: "seed.bought",
          item: "Apple Seed",
          amount: 1,
        },
      }),
    ).not.toThrow();
  });
  // Regression: a farm that has never unlocked a Fruit Patch has no
  // "Fruit Patch" key in inventory at all (not a 0) - the check must
  // treat a missing key the same as zero, not skip the guard.
  it("requires Fruit Patch to buy a fruit seed when the inventory key is missing entirely", () => {
    expect(() =>
      seedBought({
        state: {
          ...GAME_STATE,
          bumpkin: { ...INITIAL_BUMPKIN, experience: 100000000 },
          coins: Infinity,
          inventory: {},
          season: {
            season: "autumn",
            startedAt: 0,
          },
        },
        action: {
          type: "seed.bought",
          item: "Apple Seed",
          amount: 1,
        },
      }),
    ).toThrow("You do not have the planting spot needed to plant this seed");
  });

  it("requires full moon to buy full moon berry seeds", () => {
    expect(() =>
      seedBought({
        state: GAME_STATE,
        action: {
          type: "seed.bought",
          item: "Duskberry Seed",
          amount: 1,
        },
      }),
    ).toThrow("Not a full moon");
  });

  it("reduces coin cost for Onion by 25% when Ladybug Suit is worn", () => {
    const state = seedBought({
      state: {
        ...GAME_STATE,
        coins: 10,
        inventory: { "Crop Plot": new Decimal(1) },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: { ...INITIAL_BUMPKIN.equipped, suit: "Ladybug Suit" },
          experience: 1000000,
        },
        season: {
          season: "winter",
          startedAt: 0,
        },
      },
      action: {
        type: "seed.bought",
        item: "Onion Seed",
        amount: 1,
      },
    });
    const price = 10 - SEEDS["Onion Seed"].price * 0.75;
    expect(state.coins).toStrictEqual(price);
  });

  describe("tutorial free Sunflower Seeds", () => {
    // A tutorial player whose first expansion just revealed their empty plots.
    const FIRST_PLOTS_FARM: GameState = {
      ...GAME_STATE,
      coins: 0,
      inventory: {
        ...GAME_STATE.inventory,
        "Basic Land": new Decimal(4),
        "Crop Plot": new Decimal(9),
      },
      farmActivity: {},
    };

    const buySunflowerSeeds = (state: GameState, amount: number) =>
      seedBought({
        state,
        action: { type: "seed.bought", item: "Sunflower Seed", amount },
      });

    it("gives 10 free Sunflower Seeds", () => {
      expect(TUTORIAL_FREE_SUNFLOWER_SEEDS).toEqual(10);
      expect(getFreeSunflowerSeedsLeft(FIRST_PLOTS_FARM)).toEqual(10);
    });

    it("gives a new player their first Sunflower Seeds for free once their first plots are revealed", () => {
      const state = buySunflowerSeeds(FIRST_PLOTS_FARM, 10);

      expect(state.coins).toEqual(0);
      expect(state.inventory["Sunflower Seed"]).toEqual(new Decimal(10));
      expect(state.farmActivity["Sunflower Seed Bought"]).toEqual(10);
      expect(getFreeSunflowerSeedsLeft(state)).toEqual(0);
    });

    it("charges only for the Sunflower Seeds beyond the free ones", () => {
      const price = CROP_SEEDS["Sunflower Seed"].price;
      const state = buySunflowerSeeds(
        {
          ...FIRST_PLOTS_FARM,
          coins: 1,
          // 8 already claimed, so 2 of these 5 are free and 3 are paid
          farmActivity: { "Sunflower Seed Bought": 8 },
        },
        5,
      );

      expect(state.coins).toEqual(1 - price * 3);
      expect(state.inventory["Sunflower Seed"]).toEqual(new Decimal(5));
    });

    it("charges once the free Sunflower Seeds have been claimed", () => {
      expect(() =>
        buySunflowerSeeds(
          {
            ...FIRST_PLOTS_FARM,
            farmActivity: { "Sunflower Seed Bought": 10 },
          },
          1,
        ),
      ).toThrow("Insufficient tokens");
    });

    it("does not give free Sunflower Seeds before the first plots are revealed", () => {
      const state: GameState = {
        ...FIRST_PLOTS_FARM,
        inventory: {
          ...FIRST_PLOTS_FARM.inventory,
          "Basic Land": new Decimal(3),
        },
      };

      expect(getFreeSunflowerSeedsLeft(state)).toEqual(0);
      expect(() => buySunflowerSeeds(state, 1)).toThrow("Insufficient tokens");
    });

    it("does not give free Sunflower Seeds after the next expansion", () => {
      const state: GameState = {
        ...FIRST_PLOTS_FARM,
        inventory: {
          ...FIRST_PLOTS_FARM.inventory,
          "Basic Land": new Decimal(5),
        },
      };

      expect(getFreeSunflowerSeedsLeft(state)).toEqual(0);
      expect(() => buySunflowerSeeds(state, 1)).toThrow("Insufficient tokens");
    });

    it("does not give free Sunflower Seeds off the basic island", () => {
      const state: GameState = {
        ...FIRST_PLOTS_FARM,
        island: { type: "spring" },
      };

      expect(getFreeSunflowerSeedsLeft(state)).toEqual(0);
      expect(() => buySunflowerSeeds(state, 1)).toThrow("Insufficient tokens");
    });

    it("does not give other seeds for free", () => {
      expect(() =>
        seedBought({
          state: FIRST_PLOTS_FARM,
          action: { type: "seed.bought", item: "Potato Seed", amount: 1 },
        }),
      ).toThrow("Insufficient tokens");
    });
  });
});
