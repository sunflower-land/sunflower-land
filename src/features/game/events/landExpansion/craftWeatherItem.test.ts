import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { craftWeatherItem } from "./craftWeatherItem";

const GAME: GameState = {
  ...INITIAL_FARM,
  island: { type: "desert" },
  inventory: {
    Sand: new Decimal(12),
    Leather: new Decimal(3),
    Wood: new Decimal(40),
    Feather: new Decimal(30),
    "Green Beetle": new Decimal(10),
    "Pink Beetle": new Decimal(4),
    Honey: new Decimal(2),
    "Red Pansy": new Decimal(1),
  },
};

describe("craftWeatherItem", () => {
  it("crafts an item and takes exactly its recipe", () => {
    const state = craftWeatherItem({
      state: GAME,
      action: { type: "weatherItem.crafted", item: "Sandbag" },
    });

    expect(state.inventory.Sandbag).toEqual(new Decimal(1));
    expect(state.inventory.Sand).toEqual(new Decimal(2));
    expect(state.inventory.Leather).toEqual(new Decimal(1));
    // Untouched
    expect(state.inventory.Wood).toEqual(new Decimal(40));
  });

  it("costs no coins", () => {
    const state = craftWeatherItem({
      state: { ...GAME, coins: 100 },
      action: { type: "weatherItem.crafted", item: "Sandbag" },
    });

    expect(state.coins).toBe(100);
  });

  it("tracks the craft", () => {
    const state = craftWeatherItem({
      state: GAME,
      action: { type: "weatherItem.crafted", item: "Sandbag" },
    });

    expect(state.farmActivity["Sandbag Crafted"]).toBe(1);
  });

  it("takes only the chosen beetle for a Pest Smoker", () => {
    const state = craftWeatherItem({
      state: GAME,
      action: {
        type: "weatherItem.crafted",
        item: "Pest Smoker",
        ingredient: "Pink Beetle",
      },
    });

    expect(state.inventory["Pest Smoker"]).toEqual(new Decimal(1));
    expect(state.inventory.Wood).toEqual(new Decimal(10));
    expect(state.inventory.Feather).toEqual(new Decimal(0));
    expect(state.inventory["Pink Beetle"]).toEqual(new Decimal(0));
    expect(state.inventory["Green Beetle"]).toEqual(new Decimal(10));
  });

  it("takes the chosen flower for a Wildflower Lure", () => {
    const state = craftWeatherItem({
      state: GAME,
      action: {
        type: "weatherItem.crafted",
        item: "Wildflower Lure",
        ingredient: "Red Pansy",
      },
    });

    expect(state.inventory["Wildflower Lure"]).toEqual(new Decimal(1));
    expect(state.inventory.Honey).toEqual(new Decimal(0));
    expect(state.inventory["Green Beetle"]).toEqual(new Decimal(8));
    expect(state.inventory["Red Pansy"]).toEqual(new Decimal(0));
  });

  it("remembers the flower a Wildflower Lure was made with", () => {
    const forecast = [
      { name: "beeMigration" as const, startAt: 1000, endAt: 2000 },
    ];
    const state = craftWeatherItem({
      state: { ...GAME, weather: { forecast, overlays: [] } },
      action: {
        type: "weatherItem.crafted",
        item: "Wildflower Lure",
        ingredient: "Red Pansy",
      },
    });

    expect(state.weather).toEqual({
      forecast,
      overlays: [],
      lureFlower: "Red Pansy",
    });
  });

  it("adds the weather record a farm without one needs for the flower", () => {
    const state = craftWeatherItem({
      state: { ...GAME, weather: undefined },
      action: {
        type: "weatherItem.crafted",
        item: "Wildflower Lure",
        ingredient: "Red Pansy",
      },
    });

    expect(state.weather).toEqual({
      forecast: [],
      overlays: [],
      lureFlower: "Red Pansy",
    });
  });

  it("stores no flower for another item", () => {
    const state = craftWeatherItem({
      state: { ...GAME, weather: undefined },
      action: {
        type: "weatherItem.crafted",
        item: "Pest Smoker",
        ingredient: "Pink Beetle",
      },
    });

    expect(state.weather).toBeUndefined();
  });

  it("requires a choice for the Pest Smoker", () => {
    expect(() =>
      craftWeatherItem({
        state: GAME,
        action: { type: "weatherItem.crafted", item: "Pest Smoker" },
      }),
    ).toThrow("Invalid ingredient");
  });

  it("rejects an ingredient the recipe doesn't offer", () => {
    expect(() =>
      craftWeatherItem({
        state: GAME,
        action: {
          type: "weatherItem.crafted",
          item: "Pest Smoker",
          ingredient: "Wood",
        },
      }),
    ).toThrow("Invalid ingredient");
  });

  it("rejects an ingredient on a recipe without a choice", () => {
    expect(() =>
      craftWeatherItem({
        state: GAME,
        action: {
          type: "weatherItem.crafted",
          item: "Sandbag",
          ingredient: "Sand",
        },
      }),
    ).toThrow("Invalid ingredient");
  });

  it("rejects an item that isn't a weather item", () => {
    expect(() =>
      craftWeatherItem({
        state: GAME,
        action: {
          type: "weatherItem.crafted",
          item: "Tornado Pinwheel" as "Sandbag",
        },
      }),
    ).toThrow("Not a weather item");
  });

  it("throws when an ingredient is short", () => {
    const game: GameState = {
      ...GAME,
      inventory: { ...GAME.inventory, Leather: new Decimal(1) },
    };

    expect(() =>
      craftWeatherItem({
        state: game,
        action: { type: "weatherItem.crafted", item: "Sandbag" },
      }),
    ).toThrow("Insufficient ingredient: Leather");
  });

  it("allows only one of each item", () => {
    expect(() =>
      craftWeatherItem({
        state: {
          ...GAME,
          inventory: { ...GAME.inventory, Sandbag: new Decimal(1) },
        },
        action: { type: "weatherItem.crafted", item: "Sandbag" },
      }),
    ).toThrow("You already have this weather item");
  });

  it("doesn't spend a flower that is placed on the farm", () => {
    expect(() =>
      craftWeatherItem({
        state: {
          ...GAME,
          collectibles: {
            "Red Pansy": [
              {
                id: "1",
                coordinates: { x: 0, y: 0 },
                createdAt: 0,
                readyAt: 0,
              },
            ],
          },
        },
        action: {
          type: "weatherItem.crafted",
          item: "Wildflower Lure",
          ingredient: "Red Pansy",
        },
      }),
    ).toThrow("Insufficient ingredient: Red Pansy");
  });

  it.each(["basic", "spring"] as const)(
    "can't be crafted on the %s island",
    (type) => {
      expect(() =>
        craftWeatherItem({
          state: { ...GAME, island: { type } },
          action: { type: "weatherItem.crafted", item: "Sandbag" },
        }),
      ).toThrow("Weather items unlock at Desert");
    },
  );

  it("can be crafted past the Desert", () => {
    const state = craftWeatherItem({
      state: { ...GAME, island: { type: "volcano" } },
      action: { type: "weatherItem.crafted", item: "Sandbag" },
    });

    expect(state.inventory.Sandbag).toEqual(new Decimal(1));
  });

  describe("on mainnet", () => {
    // Weather is on for everyone from Mon 7 Dec 2026, so it's off here only
    // before then.
    const BEFORE_GO_LIVE = Date.UTC(2026, 11, 6, 12);
    beforeEach(() => {
      jest.useFakeTimers({ now: BEFORE_GO_LIVE });
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    const originalNetwork = CONFIG.NETWORK;

    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });

    afterAll(() => {
      CONFIG.NETWORK = originalNetwork;
    });

    it("isn't available yet", () => {
      expect(() =>
        craftWeatherItem({
          state: GAME,
          action: { type: "weatherItem.crafted", item: "Sandbag" },
        }),
      ).toThrow("Weather items are not available");
    });
  });

  describe("Pig Bristles", () => {
    const withBristles = (game: GameState): GameState => ({
      ...game,
      inventory: {
        ...game.inventory,
        "Pig Bristles": new Decimal(30),
        "Merino Wool": new Decimal(10),
      },
    });
    const bristlesLeft = (game: GameState) =>
      craftWeatherItem({
        state: withBristles(game),
        action: { type: "weatherItem.crafted", item: "Shade Cloth" },
      }).inventory["Pig Bristles"];

    it("takes 8 from a beta tester (every farm on testnet)", () => {
      expect(bristlesLeft(GAME)).toEqual(new Decimal(22));
    });

    describe("on mainnet", () => {
      const originalNetwork = CONFIG.NETWORK;
      beforeAll(() => {
        CONFIG.NETWORK = "mainnet";
      });
      afterAll(() => {
        CONFIG.NETWORK = originalNetwork;
      });

      it("takes 25 without a Beta Pass", () => {
        expect(bristlesLeft(GAME)).toEqual(new Decimal(5));
      });

      it("takes 8 with a Beta Pass", () => {
        expect(
          bristlesLeft({
            ...GAME,
            inventory: { ...GAME.inventory, "Beta Pass": new Decimal(1) },
          }),
        ).toEqual(new Decimal(22));
      });
    });
  });
});
