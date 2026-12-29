import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { removeCollectiblePaint } from "./removeCollectiblePaint";

const GAME_STATE: GameState = {
  ...TEST_FARM,
  inventory: {
    "Basic Bear": new Decimal(1),
    "Red Paint": new Decimal(2),
  },
  collectibles: {
    "Basic Bear": [
      { id: "1", coordinates: { x: 0, y: 0 }, readyAt: 0, createdAt: 0 },
      { id: "2", coordinates: { x: 2, y: 0 }, paint: "Red" },
    ],
  },
};

describe("collectible.paintRemoved", () => {
  it("removes the paint from a placed collectible", () => {
    const state = removeCollectiblePaint({
      state: GAME_STATE,
      action: {
        type: "collectible.paintRemoved",
        name: "Basic Bear",
        id: "2",
        location: "farm",
      },
    });

    expect(state.collectibles["Basic Bear"]?.[1].paint).toBeUndefined();
  });

  it("refunds one paint of the removed colour", () => {
    const state = removeCollectiblePaint({
      state: GAME_STATE,
      action: {
        type: "collectible.paintRemoved",
        name: "Basic Bear",
        id: "2",
        location: "farm",
      },
    });

    // 2 Red Paint held + 1 back from the bear = 3
    expect(state.inventory["Red Paint"]).toEqual(new Decimal(3));
  });

  it("refunds paint the player has none of", () => {
    const state = removeCollectiblePaint({
      state: {
        ...GAME_STATE,
        collectibles: {
          "Basic Bear": [
            { id: "3", coordinates: { x: 0, y: 0 }, paint: "Gold" },
          ],
        },
      },
      action: {
        type: "collectible.paintRemoved",
        name: "Basic Bear",
        id: "3",
        location: "farm",
      },
    });

    expect(state.inventory["Gold Paint"]).toEqual(new Decimal(1));
  });

  it("removes paint from a collectible inside the home", () => {
    const state = removeCollectiblePaint({
      state: {
        ...GAME_STATE,
        collectibles: {},
        home: {
          collectibles: {
            "Basic Bear": [
              { id: "7", coordinates: { x: 1, y: 1 }, paint: "Blue" },
            ],
          },
        },
      },
      action: {
        type: "collectible.paintRemoved",
        name: "Basic Bear",
        id: "7",
        location: "home",
      },
    });

    expect(state.home.collectibles["Basic Bear"]?.[0].paint).toBeUndefined();
  });

  it("throws if the collectible is not painted", () => {
    expect(() =>
      removeCollectiblePaint({
        state: GAME_STATE,
        action: {
          type: "collectible.paintRemoved",
          name: "Basic Bear",
          id: "1",
          location: "farm",
        },
      }),
    ).toThrow("Collectible is not painted");
  });

  it("throws if the collectible is not placed", () => {
    expect(() =>
      removeCollectiblePaint({
        state: GAME_STATE,
        action: {
          type: "collectible.paintRemoved",
          name: "Basic Bear",
          id: "99",
          location: "farm",
        },
      }),
    ).toThrow("Collectible not found");
  });
});
