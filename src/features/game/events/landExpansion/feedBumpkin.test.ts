import { describe, expect, it, vi } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { INITIAL_BUMPKIN, TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { CONSUMABLES } from "features/game/types/consumables";
import { FEED_BUMPKIN_ERRORS, feedBumpkin } from "./feedBumpkin";

describe("feedBumpkin", () => {
  it("throws error if food amount is invalid", () => {
    const state: GameState = { ...TEST_FARM, inventory: {} };
    expect(() =>
      feedBumpkin({
        state,
        action: { type: "bumpkin.feed", food: "Boiled Eggs", amount: -1 },
      }),
    ).toThrow(FEED_BUMPKIN_ERRORS.INVALID_AMOUNT);
  });

  it("throws error if no food is found in inventory", () => {
    const state: GameState = { ...TEST_FARM, inventory: {} };
    expect(() =>
      feedBumpkin({
        state,
        action: { type: "bumpkin.feed", food: "Boiled Eggs", amount: 1 },
      }),
    ).toThrow(FEED_BUMPKIN_ERRORS.NOT_ENOUGH_FOOD);
  });

  it("throws error if food in inventory is not enough to feed bumpkin", () => {
    const state: GameState = {
      ...TEST_FARM,
      inventory: { "Boiled Eggs": new Decimal(8) },
    };
    expect(() =>
      feedBumpkin({
        state,
        action: { type: "bumpkin.feed", food: "Boiled Eggs", amount: 9 },
      }),
    ).toThrow(FEED_BUMPKIN_ERRORS.NOT_ENOUGH_FOOD);
  });

  it("deducts one food from inventory", () => {
    const state: GameState = {
      ...TEST_FARM,
      inventory: { "Boiled Eggs": new Decimal(11) },
    };

    const stateCopy = feedBumpkin({
      state,
      action: { type: "bumpkin.feed", food: "Boiled Eggs", amount: 1 },
    });

    expect(stateCopy.inventory["Boiled Eggs"]).toEqual(new Decimal(10));
  });

  it("deducts multiple food from inventory", () => {
    const state: GameState = {
      ...TEST_FARM,
      inventory: { "Boiled Eggs": new Decimal(11) },
    };

    const stateCopy = feedBumpkin({
      state,
      action: { type: "bumpkin.feed", food: "Boiled Eggs", amount: 5 },
    });

    expect(stateCopy.inventory["Boiled Eggs"]).toEqual(new Decimal(6));
  });

  it("adds experience when feeding 1 food", () => {
    const state: GameState = {
      ...TEST_FARM,
      inventory: { "Boiled Eggs": new Decimal(8) },
    };

    const stateCopy = feedBumpkin({
      state,
      action: { type: "bumpkin.feed", food: "Boiled Eggs", amount: 1 },
    });

    expect(stateCopy.bumpkin?.experience).toBe(
      (state.bumpkin?.experience as number) +
        CONSUMABLES["Boiled Eggs"].experience,
    );
  });

  it("adds more experience when feeding multiple food", () => {
    const state: GameState = {
      ...TEST_FARM,
      inventory: { "Boiled Eggs": new Decimal(20) },
    };

    const stateCopy = feedBumpkin({
      state,
      action: { type: "bumpkin.feed", food: "Boiled Eggs", amount: 7 },
    });

    expect(stateCopy.bumpkin?.experience).toBe(
      (state.bumpkin?.experience as number) +
        CONSUMABLES["Boiled Eggs"].experience * 7,
    );
  });

  it("provides 10% more experience with Golden Spatula Bumpkin Wearable tool", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: { ...INITIAL_BUMPKIN.equipped, tool: "Golden Spatula" },
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).mul(1.1).toNumber(),
    );
  });

  it("provides 5% more experience when player has Observatory placed", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          experience: 0,
        },
        inventory: {
          Observatory: new Decimal(1),
          "Boiled Eggs": new Decimal(1),
        },
        collectibles: {
          Observatory: [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Boiled Eggs"].experience * 1.05,
    );
  });

  it("provides 20% more experience for cakes with Grain Grinder ", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          "Sunflower Cake": new Decimal(1),
        },
        collectibles: {
          "Grain Grinder": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Sunflower Cake",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Sunflower Cake"].experience * 1.2,
    );
  });

  it("does not provides experience boost with Grain Grinder if not a cake", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          Sauerkraut: new Decimal(1),
        },
        collectibles: {
          "Grain Grinder": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Sauerkraut",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Sauerkraut"].experience,
    );
  });

  it("gives 10% more xp with Blossombeard", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        inventory: {
          Gumbo: new Decimal(2),
        },
        collectibles: {
          Blossombeard: [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Gumbo",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Gumbo"].experience * 1.1,
    );
  });

  it("gives 50% more xp for a fish product if Luminous Anglerfish Topper is equipped", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Luminous Anglerfish Topper",
          },
        },
        inventory: {
          Gumbo: new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Gumbo",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Gumbo"].experience * 1.5,
    );
  });

  it("gives 50% more xp for a fish if Luminous Anglerfish Topper is equipped", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Luminous Anglerfish Topper",
          },
        },
        inventory: {
          Anchovy: new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Anchovy",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Anchovy"].experience * 1.5,
    );
  });

  it("provides 20% more experience for Fish with Skill Shrimpy", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          Anchovy: new Decimal(1),
        },
        collectibles: {
          "Skill Shrimpy": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Anchovy",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Anchovy"].experience * 1.2,
    );
  });

  it("provides 20% more experience for Fish with Fishy Feast (rank 1)", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Fishy Feast": 1,
          },
        },
        inventory: {
          Anchovy: new Decimal(1),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Anchovy",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Anchovy"].experience * 1.2,
    );
  });

  it("scales Fishy Feast with rank (+40% experience at rank 3)", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Fishy Feast": 3,
          },
        },
        inventory: {
          Anchovy: new Decimal(1),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Anchovy",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Anchovy"].experience * 1.4,
    );
  });

  it("provides 20% more experience for Fish food with Skill Shrimpy", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          Gumbo: new Decimal(1),
        },
        collectibles: {
          "Skill Shrimpy": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Gumbo",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Gumbo"].experience * 1.2,
    );
  });

  it("provides 2x experience for Fermented Carrots with the Hungry Hare", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          "Fermented Carrots": new Decimal(1),
        },
        collectibles: {
          "Hungry Hare": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Fermented Carrots",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      CONSUMABLES["Fermented Carrots"].experience * 2,
    );
  });

  it("provides 10% more experience when Lifetime Farmer Banner is in inventory", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
          "Lifetime Farmer Banner": new Decimal(1),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).mul(1.1).toNumber(),
    );
  });

  it("provides a 10% more experience if the players faction pet is on a streak of 2", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-07-15"));

    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
        },
        faction: {
          name: "sunflorians",
          pledgedAt: 0,
          pet: {
            week: "2024-07-08",
            requests: [
              { food: "Anchovy", quantity: 1, dailyFulfilled: {} },
              { food: "Apple Pie", quantity: 1, dailyFulfilled: {} },
              { food: "Honey Cake", quantity: 1, dailyFulfilled: {} },
            ],
            qualifiesForBoost: true,
          },
          history: {
            "2024-07-08": {
              score: 100,
              petXP: 100,
              collectivePet: {
                goalReached: true,
                streak: 2,
                totalXP: 120,
                goalXP: 110,
                sleeping: false,
              },
            },
          },
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).mul(1.1).toNumber(),
    );

    vi.useRealTimers();
  });

  it("provides a 20% boost if the players faction pet is on a streak of 4", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-07-15"));

    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
        },
        faction: {
          name: "sunflorians",
          pledgedAt: 0,
          pet: {
            week: "2024-07-08",
            requests: [
              { food: "Anchovy", quantity: 1, dailyFulfilled: {} },
              { food: "Apple Pie", quantity: 1, dailyFulfilled: {} },
              { food: "Honey Cake", quantity: 1, dailyFulfilled: {} },
            ],
            qualifiesForBoost: true,
          },
          history: {
            "2024-07-08": {
              score: 100,
              petXP: 100,
              collectivePet: {
                goalReached: true,
                streak: 4,
                totalXP: 120,
                goalXP: 110,
                sleeping: false,
              },
            },
          },
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).mul(1.2).toNumber(),
    );

    vi.useRealTimers();
  });

  it("returns a boost of 50% if the players faction pet is on a streak of 10", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-07-15"));

    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
        },
        faction: {
          name: "sunflorians",
          pledgedAt: 0,
          pet: {
            week: "2024-07-08",
            requests: [
              { food: "Anchovy", quantity: 1, dailyFulfilled: {} },
              { food: "Apple Pie", quantity: 1, dailyFulfilled: {} },
              { food: "Honey Cake", quantity: 1, dailyFulfilled: {} },
            ],
            qualifiesForBoost: true,
          },
          history: {
            "2024-07-08": {
              score: 100,
              petXP: 100,
              collectivePet: {
                goalReached: true,
                streak: 10,
                totalXP: 120,
                goalXP: 110,
                sleeping: false,
              },
            },
          },
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).mul(1.5).toNumber(),
    );

    vi.useRealTimers();
  });

  it("does not provide a boost if the faction pet is on a streak of 2 but the boost is on cooldown", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        faction: {
          name: "sunflorians",
          pledgedAt: 0,
          pet: {
            week: "2024-07-08",
            requests: [
              { food: "Anchovy", quantity: 1, dailyFulfilled: {} },
              { food: "Apple Pie", quantity: 1, dailyFulfilled: {} },
              { food: "Honey Cake", quantity: 1, dailyFulfilled: {} },
            ],
            qualifiesForBoost: true,
          },
          history: {
            "2024-07-08": {
              score: 100,
              petXP: 100,
              collectivePet: {
                goalReached: true,
                streak: 2,
                totalXP: 120,
                goalXP: 110,
                sleeping: false,
              },
            },
          },
          boostCooldownUntil: Date.now() + 1000,
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).toNumber(),
    );
  });

  it("gives 5% more experience with Munching Mastery skill", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Munching Mastery": 1 },
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).mul(1.05).toNumber(),
    );
  });

  it("give 10% more experience when drinking juices with Juicy Boost skill", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Juicy Boost": 1 },
        },
        inventory: {
          "Apple Juice": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Apple Juice",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Apple Juice"].experience).mul(1.1).toNumber(),
    );
  });

  it("gives 15% more experience when eating Deli foods with Drive-Through Deli skill", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Drive-Through Deli": 1 },
        },
        inventory: {
          "Shroom Syrup": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Shroom Syrup",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Shroom Syrup"].experience).mul(1.15).toNumber(),
    );
  });

  it("gives 10% more experience with Munching Mastery rank 3", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Munching Mastery": 3 },
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).mul(1.1).toNumber(),
    );
  });

  it("gives 30% more experience when drinking juices with Juicy Boost rank 3", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Juicy Boost": 3 },
        },
        inventory: {
          "Apple Juice": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Apple Juice",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Apple Juice"].experience).mul(1.3).toNumber(),
    );
  });

  it("gives 25% more experience when eating Deli foods with Drive-Through Deli rank 3", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Drive-Through Deli": 3 },
        },
        inventory: {
          "Shroom Syrup": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Shroom Syrup",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Shroom Syrup"].experience).mul(1.25).toNumber(),
    );
  });

  it("gives 10% more experience when eating food made with Honey with Buzzworthy Treats skill", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Buzzworthy Treats": 1 },
        },
        inventory: {
          "Honey Cake": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Honey Cake",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Honey Cake"].experience).mul(1.1).toNumber(),
    );
  });

  describe("Buzzworthy Treats ranks", () => {
    const feedWithRank = (rank: number) =>
      feedBumpkin({
        state: {
          ...TEST_FARM,
          bumpkin: {
            ...INITIAL_BUMPKIN,
            skills: { "Buzzworthy Treats": rank },
          },
          inventory: {
            "Honey Cake": new Decimal(2),
          },
        },
        action: {
          type: "bumpkin.feed",
          food: "Honey Cake",
          amount: 1,
        },
      });

    it("gives +20% XP on honey food at rank 2", () => {
      expect(feedWithRank(2).bumpkin?.experience).toBe(
        new Decimal(CONSUMABLES["Honey Cake"].experience).mul(1.2).toNumber(),
      );
    });

    it("gives +30% XP on honey food at rank 3", () => {
      expect(feedWithRank(3).bumpkin?.experience).toBe(
        new Decimal(CONSUMABLES["Honey Cake"].experience).mul(1.3).toNumber(),
      );
    });
  });

  it("does not apply Buzzworthy Treats on food made without Honey", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Buzzworthy Treats": 1 },
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).toNumber(),
    );
  });

  it("gives +500 more experience when eating food made with Cheese when Swiss Whiskers is placed", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          "Pizza Margherita": new Decimal(2),
        },
        collectibles: {
          "Swiss Whiskers": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Pizza Margherita",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Pizza Margherita"].experience)
        .plus(500)
        .toNumber(),
    );
  });

  it("does not apply Swiss Whiskers boost on food made without Cheese", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
        inventory: {
          "Boiled Eggs": new Decimal(2),
        },
        collectibles: {
          "Swiss Whiskers": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "123",
              readyAt: 0,
            },
          ],
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).toNumber(),
    );
  });
  it("provides 5% more experience on Aged fish when Astrolabe is placed", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          experience: 0,
        },
        collectibles: {
          Astrolabe: [{ id: "1", createdAt: 0, coordinates: { x: 0, y: 0 } }],
        },
        inventory: {
          "Aged Anchovy": new Decimal(1),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Aged Anchovy",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Aged Anchovy"].experience).mul(1.05).toNumber(),
    );
  });

  it("provides 5% more experience on Prime Aged fish when Astrolabe is placed", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          experience: 0,
        },
        collectibles: {
          Astrolabe: [{ id: "1", createdAt: 0, coordinates: { x: 0, y: 0 } }],
        },
        inventory: {
          "Prime Aged Anchovy": new Decimal(1),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Prime Aged Anchovy",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Prime Aged Anchovy"].experience)
        .mul(1.05)
        .toNumber(),
    );
  });

  it("does not boost non-aged food with Astrolabe placed", () => {
    const result = feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          experience: 0,
        },
        collectibles: {
          Astrolabe: [{ id: "1", createdAt: 0, coordinates: { x: 0, y: 0 } }],
        },
        inventory: {
          "Boiled Eggs": new Decimal(1),
        },
      },
      action: {
        type: "bumpkin.feed",
        food: "Boiled Eggs",
        amount: 1,
      },
    });

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).toNumber(),
    );
  });
});

describe("Giant Truffle", () => {
  const feedWithGiantTruffle = (
    food: "Boiled Eggs" | "Apple Juice" | "Blueberry Jam" | "Gumbo",
  ) =>
    feedBumpkin({
      state: {
        ...TEST_FARM,
        bumpkin: INITIAL_BUMPKIN,
        collectibles: {
          "Giant Truffle": [
            {
              id: "1",
              coordinates: { x: 0, y: 0 },
              readyAt: 0,
              createdAt: 0,
            },
          ],
        },
        inventory: { [food]: new Decimal(1) },
      },
      action: { type: "bumpkin.feed", food, amount: 1 },
    });

  it("gives 30% more experience from non-fish foods", () => {
    const result = feedWithGiantTruffle("Boiled Eggs");

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Boiled Eggs"].experience).mul(1.3).toNumber(),
    );
  });

  it("gives 60% more experience from Smoothie Shack foods instead of 30%", () => {
    const result = feedWithGiantTruffle("Apple Juice");

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Apple Juice"].experience).mul(1.6).toNumber(),
    );
  });

  it("gives 60% more experience from Deli foods instead of 30%", () => {
    const result = feedWithGiantTruffle("Blueberry Jam");

    expect(result.bumpkin?.experience).toBe(
      new Decimal(CONSUMABLES["Blueberry Jam"].experience).mul(1.6).toNumber(),
    );
  });

  it("does not boost fish foods", () => {
    const result = feedWithGiantTruffle("Gumbo");

    expect(result.bumpkin?.experience).toBe(CONSUMABLES["Gumbo"].experience);
  });

  it("records the boost used", () => {
    const result = feedWithGiantTruffle("Apple Juice");

    expect(result.boostsUsedAt?.["Giant Truffle"]).toBeDefined();
  });
});
