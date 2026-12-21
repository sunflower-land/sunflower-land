import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { CONFIG } from "lib/config";
import { paintCollectible } from "./paintCollectible";

const GAME_STATE: GameState = {
  ...TEST_FARM,
  inventory: {
    "Basic Bear": new Decimal(1),
    "Red Paint": new Decimal(2),
  },
  collectibles: {
    "Basic Bear": [
      { id: "1", coordinates: { x: 0, y: 0 }, readyAt: 0, createdAt: 0 },
    ],
  },
};

describe("collectible.painted", () => {
  it("paints a placed collectible and uses one paint", () => {
    const state = paintCollectible({
      state: GAME_STATE,
      action: {
        type: "collectible.painted",
        name: "Basic Bear",
        id: "1",
        location: "farm",
        paint: "Red Paint",
      },
    });

    expect(state.collectibles["Basic Bear"]?.[0].paint).toBe("Red");
    expect(state.inventory["Red Paint"]).toEqual(new Decimal(1));
  });

  it("paints a collectible inside the home", () => {
    const state = paintCollectible({
      state: {
        ...GAME_STATE,
        collectibles: {},
        home: {
          collectibles: {
            "Basic Bear": [{ id: "7", coordinates: { x: 1, y: 1 } }],
          },
        },
      },
      action: {
        type: "collectible.painted",
        name: "Basic Bear",
        id: "7",
        location: "home",
        paint: "Red Paint",
      },
    });

    expect(state.home.collectibles["Basic Bear"]?.[0].paint).toBe("Red");
  });

  it("repaints a collectible with a different colour", () => {
    const state = paintCollectible({
      state: {
        ...GAME_STATE,
        inventory: { ...GAME_STATE.inventory, "Blue Paint": new Decimal(1) },
        collectibles: {
          "Basic Bear": [
            { id: "1", coordinates: { x: 0, y: 0 }, paint: "Red" },
          ],
        },
      },
      action: {
        type: "collectible.painted",
        name: "Basic Bear",
        id: "1",
        location: "farm",
        paint: "Blue Paint",
      },
    });

    expect(state.collectibles["Basic Bear"]?.[0].paint).toBe("Blue");
    expect(state.inventory["Blue Paint"]).toEqual(new Decimal(0));
  });

  it("refunds the paint a repainted collectible had", () => {
    const state = paintCollectible({
      state: {
        ...GAME_STATE,
        inventory: { ...GAME_STATE.inventory, "Blue Paint": new Decimal(1) },
        collectibles: {
          "Basic Bear": [
            { id: "1", coordinates: { x: 0, y: 0 }, paint: "Red" },
          ],
        },
      },
      action: {
        type: "collectible.painted",
        name: "Basic Bear",
        id: "1",
        location: "farm",
        paint: "Blue Paint",
      },
    });

    // 2 Red Paint held + 1 back from the bear's old coat = 3
    expect(state.inventory["Red Paint"]).toEqual(new Decimal(3));
  });

  it("throws when the collectible is already that colour", () => {
    expect(() =>
      paintCollectible({
        state: {
          ...GAME_STATE,
          collectibles: {
            "Basic Bear": [
              { id: "1", coordinates: { x: 0, y: 0 }, paint: "Red" },
            ],
          },
        },
        action: {
          type: "collectible.painted",
          name: "Basic Bear",
          id: "1",
          location: "farm",
          paint: "Red Paint",
        },
      }),
    ).toThrow("Already painted this colour");
  });

  it("throws without the paint", () => {
    expect(() =>
      paintCollectible({
        state: { ...GAME_STATE, inventory: {} },
        action: {
          type: "collectible.painted",
          name: "Basic Bear",
          id: "1",
          location: "farm",
          paint: "Red Paint",
        },
      }),
    ).toThrow("Missing paint");
  });

  it("throws for an item that is not paint", () => {
    expect(() =>
      paintCollectible({
        state: GAME_STATE,
        action: {
          type: "collectible.painted",
          name: "Basic Bear",
          id: "1",
          location: "farm",
          paint: "Sunflower" as "Red Paint",
        },
      }),
    ).toThrow("Not paint");
  });

  it("throws when the collectible is not placed", () => {
    expect(() =>
      paintCollectible({
        state: GAME_STATE,
        action: {
          type: "collectible.painted",
          name: "Basic Bear",
          id: "2",
          location: "farm",
          paint: "Red Paint",
        },
      }),
    ).toThrow("Collectible not found");
  });

  it("throws for a pet", () => {
    expect(() =>
      paintCollectible({
        state: {
          ...GAME_STATE,
          collectibles: {
            Barkley: [{ id: "1", coordinates: { x: 0, y: 0 } }],
          },
        },
        action: {
          type: "collectible.painted",
          name: "Barkley",
          id: "1",
          location: "farm",
          paint: "Red Paint",
        },
      }),
    ).toThrow("Pets can't be painted");
  });

  describe("on mainnet", () => {
    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    it("throws while the feature is off", () => {
      expect(() =>
        paintCollectible({
          state: GAME_STATE,
          action: {
            type: "collectible.painted",
            name: "Basic Bear",
            id: "1",
            location: "farm",
            paint: "Red Paint",
          },
        }),
      ).toThrow("Painting is not available");
    });

    it("lets a Beta Pass holder paint", () => {
      const state = paintCollectible({
        state: {
          ...GAME_STATE,
          inventory: { ...GAME_STATE.inventory, "Beta Pass": new Decimal(1) },
        },
        action: {
          type: "collectible.painted",
          name: "Basic Bear",
          id: "1",
          location: "farm",
          paint: "Red Paint",
        },
      });

      expect(state.collectibles["Basic Bear"]?.[0].paint).toBe("Red");
    });
  });
});
