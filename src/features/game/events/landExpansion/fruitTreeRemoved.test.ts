import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { INITIAL_BUMPKIN, TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { removeFruitTree } from "./fruitTreeRemoved";

const now = Date.now();

const GAME_STATE: GameState = {
  ...TEST_FARM,
  bumpkin: INITIAL_BUMPKIN,
  inventory: {
    Wood: new Decimal(1),
    Axe: new Decimal(1),
  },
  fruitPatches: {
    0: {
      createdAt: now,
      fruit: {
        name: "Apple",
        plantedAt: 123,
        harvestedAt: 0,
        harvestsLeft: 0,
      },
      x: -2,
      y: 0,
    },
    1: {
      createdAt: now,
      x: -2,
      y: 0,
    },
    2: {
      createdAt: now,
      fruit: {
        name: "Blueberry",
        plantedAt: 123,
        harvestedAt: 0,
        harvestsLeft: 0,
      },
      x: -2,
      y: 0,
    },
  },
};

describe("fruitTreeRemoved", () => {
  it("does not remove on non-existent fruit patch", () => {
    expect(() =>
      removeFruitTree({
        state: GAME_STATE,
        action: {
          type: "fruitTree.removed",
          index: "-1",
          selectedItem: "Axe",
        },
      }),
    ).toThrow("Fruit patch does not exist");
  });

  it("does not remove empty air", () => {
    expect(() =>
      removeFruitTree({
        state: GAME_STATE,
        action: {
          type: "fruitTree.removed",
          index: "1",
          selectedItem: "Axe",
        },
      }),
    ).toThrow("Nothing was planted");
  });

  it("does not remove if harvest is available", () => {
    expect(() =>
      removeFruitTree({
        state: {
          ...GAME_STATE,
          fruitPatches: {
            0: {
              createdAt: now,
              fruit: {
                name: "Apple",
                plantedAt: 123,
                harvestedAt: 0,
                harvestsLeft: 3,
              },
              x: -2,
              y: 0,
            },
          },
        },
        action: {
          type: "fruitTree.removed",
          index: "0",
          selectedItem: "Axe",
        },
      }),
    ).toThrow("Fruit is still available");
  });

  it("removes the dead tree", () => {
    const state = removeFruitTree({
      state: GAME_STATE,
      action: {
        type: "fruitTree.removed",
        index: "0",
        selectedItem: "Axe",
      },
    });

    const fruitAfterChop = state.fruitPatches?.[1].fruit;
    expect(fruitAfterChop).toBeUndefined();

    expect(state.inventory.Wood).toStrictEqual(new Decimal(2));
  });

  it("throws an error if axe is not selected", () => {
    expect(() =>
      removeFruitTree({
        state: {
          ...GAME_STATE,
        },
        createdAt: Date.now(),
        action: {
          type: "fruitTree.removed",
          selectedItem: "Sunflower Statue",
          index: "0",
        },
      }),
    ).toThrow("No axe");
  });

  it("throws an error if no axes are left", () => {
    expect(() =>
      removeFruitTree({
        state: { ...GAME_STATE, inventory: { Axe: new Decimal(0) } },
        createdAt: Date.now(),
        action: {
          type: "fruitTree.removed",
          selectedItem: "Axe",
          index: "0",
        },
      }),
    ).toThrow("No axes left");
  });

  it("deducts ONE axe from inventory", () => {
    const state = removeFruitTree({
      state: GAME_STATE,
      action: {
        type: "fruitTree.removed",
        index: "0",
        selectedItem: "Axe",
      },
    });

    expect(state.inventory.Axe).toStrictEqual(new Decimal(0));
  });

  it("does not require an axe for Apples when Foreman Beaver is placed and ready", () => {
    const state = removeFruitTree({
      state: {
        ...GAME_STATE,
        collectibles: {
          "Foreman Beaver": [
            {
              id: "123",
              createdAt: Date.now(),
              coordinates: { x: 1, y: 1 },
              // Ready at < now
              readyAt: Date.now() - 5 * 60 * 1000,
            },
          ],
        },
      },
      action: {
        type: "fruitTree.removed",
        index: "0",
        selectedItem: "Sunflower",
      },
    });

    expect(state.inventory.Axe).toStrictEqual(new Decimal(1));
  });

  it("applies a +1 wood reward on removal with Fruity Woody skill", () => {
    const state = removeFruitTree({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            ...INITIAL_BUMPKIN.skills,
            "Fruity Woody": 1,
          },
        },
      },
      action: {
        type: "fruitTree.removed",
        index: "0",
        selectedItem: "Axe",
      },
    });

    expect(state.inventory.Wood).toStrictEqual(new Decimal(3));
  });

  it("applies a +1.25 wood reward on removal with Fruity Woody skill at rank 2", () => {
    const state = removeFruitTree({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            ...INITIAL_BUMPKIN.skills,
            "Fruity Woody": 2,
          },
        },
      },
      action: {
        type: "fruitTree.removed",
        index: "0",
        selectedItem: "Axe",
      },
    });

    expect(state.inventory.Wood).toStrictEqual(new Decimal(3.25));
  });

  it("applies a +1.5 wood reward on removal with Fruity Woody skill at rank 3", () => {
    const state = removeFruitTree({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            ...INITIAL_BUMPKIN.skills,
            "Fruity Woody": 3,
          },
        },
      },
      action: {
        type: "fruitTree.removed",
        index: "0",
        selectedItem: "Axe",
      },
    });

    expect(state.inventory.Wood).toStrictEqual(new Decimal(3.5));
  });

  it.each([
    [1, 1],
    [2, 1.1],
    [3, 1.2],
  ])(
    "shrinks the No Axe No Worries wood penalty at rank %i (final Wood %f)",
    (rank, expectedWood) => {
      const state = removeFruitTree({
        state: {
          ...GAME_STATE,
          bumpkin: {
            ...INITIAL_BUMPKIN,
            skills: {
              ...INITIAL_BUMPKIN.skills,
              "No Axe No Worries": rank,
            },
          },
        },
        action: {
          type: "fruitTree.removed",
          index: "0",
          selectedItem: "Axe",
        },
      });

      expect(state.inventory.Wood).toStrictEqual(new Decimal(expectedWood));
    },
  );
});
