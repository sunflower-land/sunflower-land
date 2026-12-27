import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState, PlacedItem } from "features/game/types/game";
import { upgradeWildflowerLure } from "./upgradeWildflowerLure";

const NOW = Date.UTC(2026, 11, 3);
const HOUR = 60 * 60 * 1000;

const lure = (fields: Partial<PlacedItem> = {}): PlacedItem => ({
  id: "1",
  coordinates: { x: 0, y: 0 },
  createdAt: 0,
  readyAt: 0,
  placedAt: NOW - HOUR,
  ...fields,
});

const farm = (fields: Partial<GameState> = {}): GameState => ({
  ...TEST_FARM,
  inventory: {
    Honey: new Decimal(3),
    "Green Beetle": new Decimal(4),
    "Wildflower Lure": new Decimal(1),
    "Red Pansy": new Decimal(2),
    "White Daffodil": new Decimal(1),
    "Primula Enigma": new Decimal(1),
  },
  collectibles: { "Wildflower Lure": [lure()] },
  weather: { forecast: [], overlays: [], lureFlower: "Red Pansy" },
  ...fields,
});

const upgrade = (
  state: GameState,
  flower: string,
  fields: { id?: string; location?: "farm" | "home" } = {},
) =>
  upgradeWildflowerLure({
    state,
    action: {
      type: "wildflowerLure.upgraded",
      id: fields.id ?? "1",
      location: fields.location ?? "farm",
      flower: flower as "Primula Enigma",
    },
    createdAt: NOW,
  });

describe("upgradeWildflowerLure", () => {
  it("swaps in a higher-tier flower for that one flower alone", () => {
    const state = upgrade(farm(), "Primula Enigma");

    expect(state.weather?.lureFlower).toBe("Primula Enigma");
    expect(state.inventory["Primula Enigma"]).toEqual(new Decimal(0));
    // Nothing else is charged.
    expect(state.inventory.Honey).toEqual(new Decimal(3));
    expect(state.inventory["Green Beetle"]).toEqual(new Decimal(4));
    expect(state.inventory["Red Pansy"]).toEqual(new Decimal(2));
    expect(state.inventory["Wildflower Lure"]).toEqual(new Decimal(1));
  });

  it("upgrades a Lure with no flower stored, which counts as tier 1", () => {
    const state = upgrade(
      farm({ weather: { forecast: [], overlays: [] } }),
      "White Daffodil",
    );

    expect(state.weather?.lureFlower).toBe("White Daffodil");
  });

  it("can upgrade more than once", () => {
    const state = upgrade(upgrade(farm(), "White Daffodil"), "Primula Enigma");

    expect(state.weather?.lureFlower).toBe("Primula Enigma");
  });

  it("rejects a flower of the same tier", () => {
    expect(() =>
      upgrade(
        farm({
          inventory: { ...farm().inventory, "Yellow Pansy": new Decimal(1) },
        }),
        "Yellow Pansy",
      ),
    ).toThrow("The Lure can only be upgraded to a higher tier");
  });

  it("rejects a flower of a lower tier", () => {
    expect(() =>
      upgrade(
        farm({
          weather: { forecast: [], overlays: [], lureFlower: "Primula Enigma" },
        }),
        "White Daffodil",
      ),
    ).toThrow("The Lure can only be upgraded to a higher tier");
  });

  it("rejects something that isn't a flower", () => {
    expect(() => upgrade(farm(), "Sunflower")).toThrow("Not a flower");
  });

  it("rejects a used Lure, which is renewed instead", () => {
    expect(() =>
      upgrade(
        farm({
          collectibles: { "Wildflower Lure": [lure({ usedUntil: NOW - 1 })] },
        }),
        "Primula Enigma",
      ),
    ).toThrow("Wildflower Lure is used");
  });

  it("rejects a Lure that isn't placed", () => {
    expect(() =>
      upgrade(
        farm({
          collectibles: {
            "Wildflower Lure": [lure({ coordinates: undefined })],
          },
        }),
        "Primula Enigma",
      ),
    ).toThrow("Wildflower Lure is not placed");
    expect(() => upgrade(farm(), "Primula Enigma", { id: "2" })).toThrow(
      "Wildflower Lure is not placed",
    );
    expect(() =>
      upgrade(farm(), "Primula Enigma", { location: "home" }),
    ).toThrow("Wildflower Lure is not placed");
  });

  it("finds a Lure placed in the home", () => {
    const state = upgrade(
      farm({
        collectibles: {},
        home: {
          ...TEST_FARM.home,
          collectibles: { "Wildflower Lure": [lure()] },
        },
      }),
      "Primula Enigma",
      { location: "home" },
    );

    expect(state.weather?.lureFlower).toBe("Primula Enigma");
  });

  it("throws when the player has none of the flower", () => {
    expect(() =>
      upgrade(
        farm({
          inventory: { ...farm().inventory, "Primula Enigma": new Decimal(0) },
        }),
        "Primula Enigma",
      ),
    ).toThrow("Insufficient ingredient: Primula Enigma");
  });

  it("doesn't spend a flower that is placed on the farm", () => {
    expect(() =>
      upgrade(
        farm({
          collectibles: {
            "Wildflower Lure": [lure()],
            "Primula Enigma": [lure({ id: "f1", coordinates: { x: 4, y: 4 } })],
          },
        }),
        "Primula Enigma",
      ),
    ).toThrow("Insufficient ingredient: Primula Enigma");
  });

  describe("without the Weather flag", () => {
    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    it("isn't available", () => {
      expect(() => upgrade(farm(), "Primula Enigma")).toThrow(
        "Weather items are not available",
      );
    });
  });
});
