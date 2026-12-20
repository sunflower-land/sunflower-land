import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { CONFIG } from "lib/config";
import { buyPaint } from "./buyPaint";

const GAME_STATE: GameState = {
  ...TEST_FARM,
  coins: 1000,
  inventory: {
    Gold: new Decimal(10),
    Obsidian: new Decimal(2),
  },
};

describe("paint.bought", () => {
  it("buys Red Paint for 200 coins", () => {
    const state = buyPaint({
      state: GAME_STATE,
      action: { type: "paint.bought", name: "Red Paint" },
    });

    expect(state.coins).toBe(800);
    expect(state.inventory["Red Paint"]).toEqual(new Decimal(1));
  });

  it("buys Blue Paint for 200 coins", () => {
    const state = buyPaint({
      state: GAME_STATE,
      action: { type: "paint.bought", name: "Blue Paint" },
    });

    expect(state.coins).toBe(800);
    expect(state.inventory["Blue Paint"]).toEqual(new Decimal(1));
  });

  it("buys Green Paint for 200 coins", () => {
    const state = buyPaint({
      state: GAME_STATE,
      action: { type: "paint.bought", name: "Green Paint" },
    });

    expect(state.coins).toBe(800);
    expect(state.inventory["Green Paint"]).toEqual(new Decimal(1));
  });

  it("buys Gold Paint for 5 Gold", () => {
    const state = buyPaint({
      state: GAME_STATE,
      action: { type: "paint.bought", name: "Gold Paint" },
    });

    expect(state.coins).toBe(1000);
    expect(state.inventory.Gold).toEqual(new Decimal(5));
    expect(state.inventory["Gold Paint"]).toEqual(new Decimal(1));
  });

  it("buys Purple Paint for 1 Obsidian", () => {
    const state = buyPaint({
      state: GAME_STATE,
      action: { type: "paint.bought", name: "Purple Paint" },
    });

    expect(state.coins).toBe(1000);
    expect(state.inventory.Obsidian).toEqual(new Decimal(1));
    expect(state.inventory["Purple Paint"]).toEqual(new Decimal(1));
  });

  it("adds to paint already owned", () => {
    const state = buyPaint({
      state: {
        ...GAME_STATE,
        inventory: { ...GAME_STATE.inventory, "Red Paint": new Decimal(3) },
      },
      action: { type: "paint.bought", name: "Red Paint" },
    });

    expect(state.inventory["Red Paint"]).toEqual(new Decimal(4));
  });

  it("throws without enough coins", () => {
    expect(() =>
      buyPaint({
        state: { ...GAME_STATE, coins: 199 },
        action: { type: "paint.bought", name: "Red Paint" },
      }),
    ).toThrow("Insufficient coins");
  });

  it("throws without enough Gold", () => {
    expect(() =>
      buyPaint({
        state: { ...GAME_STATE, inventory: { Gold: new Decimal(4) } },
        action: { type: "paint.bought", name: "Gold Paint" },
      }),
    ).toThrow("Insufficient ingredient: Gold");
  });

  it("throws without Obsidian", () => {
    expect(() =>
      buyPaint({
        state: { ...GAME_STATE, inventory: {} },
        action: { type: "paint.bought", name: "Purple Paint" },
      }),
    ).toThrow("Insufficient ingredient: Obsidian");
  });

  it("throws for an item that isn't paint", () => {
    expect(() =>
      buyPaint({
        state: GAME_STATE,
        action: { type: "paint.bought", name: "Sunflower" as "Red Paint" },
      }),
    ).toThrow("Not paint");
  });

  describe("on mainnet", () => {
    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    it("throws without a Beta Pass", () => {
      expect(() =>
        buyPaint({
          state: GAME_STATE,
          action: { type: "paint.bought", name: "Red Paint" },
        }),
      ).toThrow("Painting is not available");
    });

    it("lets a Beta Pass holder buy paint", () => {
      const state = buyPaint({
        state: {
          ...GAME_STATE,
          inventory: { ...GAME_STATE.inventory, "Beta Pass": new Decimal(1) },
        },
        action: { type: "paint.bought", name: "Red Paint" },
      });

      expect(state.inventory["Red Paint"]).toEqual(new Decimal(1));
    });
  });
});
