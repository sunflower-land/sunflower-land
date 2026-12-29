import { describe, expect, it } from "vite-plus/test";
import { INITIAL_BUMPKIN, TEST_FARM } from "features/game/lib/constants";
import type { GameState, Inventory } from "features/game/types/game";
import { ADVANCED_RESOURCES } from "features/game/types/resources";
import Decimal from "decimal.js-light";
import { upgradeTree, type UpgradeTreeAction } from "./upgradeTree";

const ancient = ADVANCED_RESOURCES["Ancient Tree"];

const gameAt = (experience: number) =>
  ({
    ...TEST_FARM,
    bumpkin: { ...INITIAL_BUMPKIN, experience },
    coins: ancient.price,
    inventory: {
      Tree: new Decimal(4),
      ...(ancient.ingredients(INITIAL_BUMPKIN.skills) as Inventory),
    },
    trees: Object.fromEntries(
      [0, 1, 2, 3].map((i) => [
        `${i}`,
        {
          createdAt: 0,
          x: i * 2 + 1,
          y: 1,
          wood: { choppedAt: 0 },
          name: "Tree",
          tier: 1,
          multiplier: 1,
        },
      ]),
    ),
  }) as GameState;

describe("upgradeTree", () => {
  it("creates the upgraded tree already on the speed-rate model", () => {
    const state = upgradeTree({
      // Level 30, the minimum to forge
      state: gameAt(205_405),
      action: { type: "tree.upgraded", upgradeTo: "Ancient Tree", id: "a" },
    });

    // Ancient Tree recovers on the base tree time: 2h.
    expect(state.trees.a.wood).toEqual({
      choppedAt: 0,
      baseDurationMs: 2 * 60 * 60 * 1000,
    });
  });

  it("upgrades trees that are still recovering", () => {
    const now = Date.now();
    const game = gameAt(205_405);

    const state = upgradeTree({
      state: {
        ...game,
        trees: Object.fromEntries(
          Object.entries(game.trees).map(([id, tree]) => [
            id,
            { ...tree, wood: { choppedAt: now - 1000 } },
          ]),
        ),
      },
      action: { type: "tree.upgraded", upgradeTo: "Ancient Tree", id: "a" },
      createdAt: now,
    });

    expect(Object.keys(state.trees)).toEqual(["a"]);
    // Created ready: Ancient Tree = 2h.
    expect(state.trees.a.wood).toEqual({
      choppedAt: 0,
      baseDurationMs: 2 * 60 * 60 * 1000,
    });
  });

  it("places the upgraded tree when every tree sits at x = 0 or y = 0", () => {
    const game = gameAt(205_405);

    const state = upgradeTree({
      state: {
        ...game,
        trees: {
          "0": { ...game.trees["0"], x: 0, y: 3 },
          "1": { ...game.trees["1"], x: 0, y: 0 },
          "2": { ...game.trees["2"], x: 2, y: 0 },
          "3": { ...game.trees["3"], x: 4, y: 0 },
        },
      },
      action: { type: "tree.upgraded", upgradeTo: "Ancient Tree", id: "a" },
    });

    expect(Object.keys(state.trees)).toEqual(["a"]);
    expect(state.trees.a).toMatchObject({ x: 0, y: 3 });
  });

  it("throws if the resource is not a tree", () => {
    const game = gameAt(205_405);

    expect(() =>
      upgradeTree({
        state: {
          ...game,
          coins: 100_000,
          inventory: { "Stone Rock": new Decimal(4), Obsidian: new Decimal(5) },
          stones: Object.fromEntries(
            [0, 1, 2, 3].map((i) => [
              `${i}`,
              { createdAt: 0, x: i * 2 + 1, y: 5, stone: { minedAt: 0 } },
            ]),
          ),
        },
        action: {
          type: "tree.upgraded",
          upgradeTo: "Fused Stone Rock" as UpgradeTreeAction["upgradeTo"],
          id: "a",
        },
      }),
    ).toThrow("Cannot upgrade tree");
  });

  it("throws if the ID is already used by another tree", () => {
    const game = gameAt(205_405);

    expect(() =>
      upgradeTree({
        state: {
          ...game,
          trees: {
            ...game.trees,
            a: { ...game.trees["0"], x: 9, name: "Sacred Tree", tier: 3 },
          },
        },
        action: { type: "tree.upgraded", upgradeTo: "Ancient Tree", id: "a" },
      }),
    ).toThrow("Tree ID exists");
  });

  it("throws if the Bumpkin is below level 30", () => {
    expect(() =>
      upgradeTree({
        // Level 30 starts at 205,405 XP, so this is the last of level 29.
        state: gameAt(205_404),
        action: { type: "tree.upgraded", upgradeTo: "Ancient Tree", id: "a" },
      }),
    ).toThrow("You do not have the required level");
  });

  it("upgrades for an ascended player whose ascension level is below 30", () => {
    const game = gameAt(0);

    const state = upgradeTree({
      state: { ...game, island: { ...game.island, ascensionLevel: 1 } },
      action: { type: "tree.upgraded", upgradeTo: "Ancient Tree", id: "a" },
    });

    expect(state.trees.a).toBeDefined();
  });
});
