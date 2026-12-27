import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import cloneDeep from "lodash.clonedeep";
import { INITIAL_FARM, INITIAL_BUMPKIN } from "features/game/lib/constants";
import type { GameState, InventoryItemName } from "features/game/types/game";
import type { PlaceableLocation } from "features/game/types/collectibles";
import { DEFAULT_HONEY_PRODUCTION_TIME } from "features/game/lib/updateBeehives";
import { isOutOfBounds } from "features/game/expansion/placeable/lib/collisionDetection";
import {
  applyArrangement,
  snapshotSurface,
  ArrangementConflictError,
  type Arrangement,
  type ArrangementConflict,
} from "./applyArrangement";

const createdAt = 1_700_000_000_000;

const baseFarm: GameState = {
  ...INITIAL_FARM,
  bumpkin: { ...INITIAL_BUMPKIN, coordinates: undefined, location: undefined },
  inventory: {
    ...INITIAL_FARM.inventory,
    "Basic Land": new Decimal(3),
  },
  collectibles: {},
  buildings: {},
  trees: {},
  stones: {},
  gold: {},
  iron: {},
  crimstones: {},
  sunstones: {},
  ascensionCrystals: {},
  oilReserves: {},
  crops: {},
  fruitPatches: {},
  beehives: {},
  lavaPits: {},
  flowers: { ...INITIAL_FARM.flowers, flowerBeds: {} },
  mushrooms: { spawnedAt: 0, mushrooms: {} },
  home: { collectibles: {} },
  buds: {},
  farmHands: { bumpkins: {} },
  pets: { ...INITIAL_FARM.pets, nfts: {} },
  airdrops: [],
  socialFarming: {
    ...INITIAL_FARM.socialFarming,
    clutter: { spawnedAt: 0, locations: {} },
  },
};

const withInventory = (
  state: GameState,
  owned: Partial<Record<InventoryItemName, number>>,
): GameState => ({
  ...state,
  inventory: {
    ...state.inventory,
    ...Object.fromEntries(
      Object.entries(owned).map(([k, v]) => [k, new Decimal(v as number)]),
    ),
  },
});

const apply = (
  state: GameState,
  arrangement: Arrangement,
  location: PlaceableLocation = "farm",
) =>
  applyArrangement({
    state,
    action: { type: "arrangement.saved", location, arrangement },
    createdAt,
  });

const conflictsOf = (fn: () => unknown): ArrangementConflict[] => {
  try {
    fn();
  } catch (e) {
    if (e instanceof ArrangementConflictError) return e.conflicts;
    throw e;
  }
  throw new Error("expected an ArrangementConflictError");
};

describe("applyArrangement", () => {
  it("is a no-op for an identical arrangement", () => {
    const state: GameState = withInventory(
      {
        ...baseFarm,
        collectibles: {
          "Basic Bear": [{ id: "a", coordinates: { x: 0, y: 0 } }],
        },
        buildings: {
          "Fire Pit": [
            {
              id: "fp",
              coordinates: { x: -3, y: 3 },
              createdAt: 1,
              readyAt: 1,
            },
          ],
        },
        trees: { t1: { x: 2, y: 2, createdAt: 1, wood: { choppedAt: 0 } } },
      },
      { "Basic Bear": 1, "Fire Pit": 1, Tree: 1 },
    );
    const before = cloneDeep(state);

    const result = apply(state, snapshotSurface(state, "farm"));

    expect(result).toEqual(before);
    expect(state).toEqual(before);
  });

  describe("duplicate ids already on the farm", () => {
    // Some farms carry the same placed instance twice (same name and id).
    // Saving must still work, and the commit drops the extra copy.
    const withDuplicateTile = (): GameState =>
      withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Black Tile": [
              { id: "dup", coordinates: { x: 0, y: 0 } },
              { id: "dup", coordinates: { x: 0, y: 0 } },
              { id: "other", coordinates: { x: 1, y: 0 } },
            ],
          },
          buildings: {
            "Fire Pit": [
              {
                id: "fp",
                coordinates: { x: -3, y: 3 },
                createdAt: 1,
                readyAt: 1,
              },
              {
                id: "fp",
                coordinates: { x: -3, y: 3 },
                createdAt: 1,
                readyAt: 1,
              },
            ],
          },
        },
        { "Black Tile": 3, "Fire Pit": 1 },
      );

    it("snapshots each placed id once", () => {
      const arrangement = snapshotSurface(withDuplicateTile(), "farm");

      expect(arrangement.collectibles["Black Tile"]).toEqual([
        { id: "dup", coordinates: { x: 0, y: 0 } },
        { id: "other", coordinates: { x: 1, y: 0 } },
      ]);
      expect(arrangement.buildings!["Fire Pit"]).toEqual([
        { id: "fp", coordinates: { x: -3, y: 3 } },
      ]);
    });

    it("saves and drops the duplicate copy", () => {
      const state = withDuplicateTile();
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Black Tile"]![1].coordinates = { x: 2, y: 0 };

      const result = apply(state, arrangement);

      expect(result.collectibles["Black Tile"]).toEqual([
        { id: "dup", coordinates: { x: 0, y: 0 } },
        { id: "other", coordinates: { x: 2, y: 0 } },
      ]);
      expect(result.buildings["Fire Pit"]).toHaveLength(1);
    });
  });

  it("throws for a surface that is not unlocked", () => {
    const noUpstairs: GameState = {
      ...baseFarm,
      interior: { ground: { collectibles: {} } },
    };

    expect(() => apply(noUpstairs, { collectibles: {} }, "level_one")).toThrow(
      /not unlocked/,
    );
  });

  describe("moves", () => {
    it("moves a building without touching its timers or stamping removedAt", () => {
      const state = withInventory(
        {
          ...baseFarm,
          buildings: {
            "Fire Pit": [
              {
                id: "fp",
                coordinates: { x: -3, y: 3 },
                createdAt: 5,
                readyAt: 5,
                crafting: [
                  {
                    name: "Mashed Potato",
                    readyAt: createdAt + 60_000,
                  },
                ],
              },
            ],
          },
        },
        { "Fire Pit": 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.buildings!["Fire Pit"]![0].coordinates = { x: 0, y: 3 };

      const result = apply(state, arrangement);

      const firePit = result.buildings["Fire Pit"]![0];
      expect(firePit.coordinates).toEqual({ x: 0, y: 3 });
      expect(firePit.createdAt).toBe(5);
      expect(firePit.readyAt).toBe(5);
      expect(firePit.removedAt).toBeUndefined();
      expect(firePit.crafting).toEqual([
        { name: "Mashed Potato", readyAt: createdAt + 60_000 },
      ]);
    });

    it("writes pixel offsets and flips on a collectible move", () => {
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Basic Bear": [{ id: "a", coordinates: { x: 0, y: 0 } }],
          },
        },
        { "Basic Bear": 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"]![0] = {
        id: "a",
        coordinates: { x: 1, y: 1, oX: 3, oY: -2 },
        flipped: true,
      };

      const result = apply(state, arrangement);

      expect(result.collectibles["Basic Bear"]![0]).toEqual({
        id: "a",
        coordinates: { x: 1, y: 1, oX: 3, oY: -2 },
        flipped: true,
      });
    });

    it("carries a resource's pixel offsets on a move, and clears them when absent", () => {
      // Nothing in the UI nudges a resource, but a saved layout can write
      // offsets onto one and Land.tsx renders them - so the commit treats
      // them exactly like a collectible's.
      const state = withInventory(
        {
          ...baseFarm,
          trees: {
            t1: { x: 2, y: 2, createdAt: 1, wood: { choppedAt: 123 } },
            t2: {
              x: 4,
              y: 4,
              oX: 2,
              oY: 2,
              createdAt: 1,
              wood: { choppedAt: 5 },
            },
          },
        },
        { Tree: 2 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.resources!.trees.t1 = { x: 0, y: 0, oX: 4, oY: 4 };
      arrangement.resources!.trees.t2 = { x: 4, y: 3 };

      const result = apply(state, arrangement);

      expect(result.trees.t1).toEqual({
        x: 0,
        y: 0,
        oX: 4,
        oY: 4,
        createdAt: 1,
        wood: { choppedAt: 123 },
      });
      expect(result.trees.t2).toEqual({
        x: 4,
        y: 3,
        createdAt: 1,
        wood: { choppedAt: 5 },
      });
    });

    it("does not treat an unchanged offset resource as a move", () => {
      const state = withInventory(
        {
          ...baseFarm,
          beehives: {
            h1: {
              x: -2,
              y: -2,
              oX: 3,
              oY: 1,
              swarm: false,
              honey: { updatedAt: 0, produced: 0 },
              flowers: [],
            },
          },
        },
        { Beehive: 1 },
      );

      const result = apply(state, snapshotSurface(state, "farm"));

      expect(result.beehives.h1.honey.updatedAt).toBe(0);
    });

    it("lets two items swap positions", () => {
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Basic Bear": [
              { id: "a", coordinates: { x: 0, y: 0 } },
              { id: "b", coordinates: { x: 1, y: 0 } },
            ],
          },
        },
        { "Basic Bear": 2 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"] = [
        { id: "a", coordinates: { x: 1, y: 0 } },
        { id: "b", coordinates: { x: 0, y: 0 } },
      ];

      const result = apply(state, arrangement);

      expect(result.collectibles["Basic Bear"]).toEqual([
        { id: "a", coordinates: { x: 1, y: 0 } },
        { id: "b", coordinates: { x: 0, y: 0 } },
      ]);
    });
  });

  describe("removals", () => {
    it("runs the real remove reducer: a lifted beehive credits its honey once", () => {
      const state = withInventory(
        {
          ...baseFarm,
          beehives: {
            h1: {
              x: 0,
              y: 0,
              swarm: false,
              honey: {
                updatedAt: createdAt,
                produced: DEFAULT_HONEY_PRODUCTION_TIME,
              },
              flowers: [],
            },
          },
        },
        { Beehive: 1, Honey: 0 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.resources!.beehives = {};

      const result = apply(state, arrangement);

      expect(result.inventory.Honey).toEqual(new Decimal(1));
      expect(result.beehives.h1.x).toBeUndefined();
      expect(result.beehives.h1.removedAt).toBe(createdAt);
    });

    it("rejects the whole commit when a removal is blocked, leaving the input untouched", () => {
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Time Warp Totem": [
              { id: "totem", coordinates: { x: 0, y: 0 }, createdAt },
            ],
            "Basic Bear": [{ id: "a", coordinates: { x: 2, y: 2 } }],
          },
        },
        { "Time Warp Totem": 1, "Basic Bear": 1 },
      );
      const before = cloneDeep(state);
      const arrangement = snapshotSurface(state, "farm");
      delete arrangement.collectibles["Time Warp Totem"];
      // A valid move in the same commit must not be applied either.
      arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 1, y: 1 };

      const conflicts = conflictsOf(() => apply(state, arrangement));

      expect(conflicts).toEqual([
        {
          code: "REMOVAL_BLOCKED",
          name: "Time Warp Totem",
          id: "totem",
          coordinates: { x: 0, y: 0 },
          reason: "This limited time item is in use",
        },
      ]);
      expect(state).toEqual(before);
    });

    it("leaves a placed temporary collectible alone when the arrangement keeps it", () => {
      // The client commits snapshotSurface, which (unlike the layout snapshot)
      // still lists an in-use totem at its spot: moving something else must
      // not trip the removal guard on the totem.
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Time Warp Totem": [
              { id: "totem", coordinates: { x: 0, y: 0 }, createdAt },
            ],
            "Basic Bear": [{ id: "a", coordinates: { x: 2, y: 2 } }],
          },
        },
        { "Time Warp Totem": 1, "Basic Bear": 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 1, y: 1 };

      const result = apply(state, arrangement);

      expect(result.collectibles["Time Warp Totem"]).toEqual([
        { id: "totem", coordinates: { x: 0, y: 0 }, createdAt },
      ]);
      expect(result.collectibles["Basic Bear"]![0].coordinates).toEqual({
        x: 1,
        y: 1,
      });
    });

    it("snapshots a placed temporary collectible", () => {
      // Unlike the layout snapshot (snapshotFarm), which leaves boosters out so
      // re-applying a layout never starts a fresh boost.
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Time Warp Totem": [
              { id: "totem", coordinates: { x: 0, y: 0 }, createdAt },
            ],
          },
        },
        { "Time Warp Totem": 1 },
      );

      expect(snapshotSurface(state, "farm").collectibles).toEqual({
        "Time Warp Totem": [{ id: "totem", coordinates: { x: 0, y: 0 } }],
      });
    });

    it("never removes the Town Center", () => {
      const state = withInventory(
        {
          ...baseFarm,
          buildings: {
            "Town Center": [
              {
                id: "tc",
                coordinates: { x: -1, y: 1 },
                createdAt: 0,
                readyAt: 0,
              },
            ],
          },
        },
        { "Town Center": 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.buildings = {};

      const conflicts = conflictsOf(() => apply(state, arrangement));

      expect(conflicts).toEqual([
        {
          code: "NOT_REMOVABLE",
          name: "Town Center",
          id: "tc",
          coordinates: { x: -1, y: 1 },
        },
      ]);
    });

    it("blocks lifting a building that is still under construction", () => {
      const state = withInventory(
        {
          ...baseFarm,
          buildings: {
            "Fire Pit": [
              {
                id: "fp",
                coordinates: { x: -3, y: 3 },
                createdAt,
                readyAt: createdAt + 60_000,
              },
            ],
          },
        },
        { "Fire Pit": 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.buildings = {};

      const conflicts = conflictsOf(() => apply(state, arrangement));

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0]).toMatchObject({
        code: "REMOVAL_BLOCKED",
        name: "Fire Pit",
        id: "fp",
      });
    });
  });

  describe("placements", () => {
    it("places a chest item as a new instance with the client id and server createdAt", () => {
      const state = withInventory(baseFarm, {
        "Basic Bear": 1,
        "Fire Pit": 1,
      });
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"] = [
        { id: "new-bear", coordinates: { x: 0, y: 0 } },
      ];
      arrangement.buildings!["Fire Pit"] = [
        { id: "new-pit", coordinates: { x: -3, y: 3 } },
      ];

      const result = apply(state, arrangement);

      expect(result.collectibles["Basic Bear"]).toEqual([
        { id: "new-bear", coordinates: { x: 0, y: 0 } },
      ]);
      expect(result.buildings["Fire Pit"]).toEqual([
        {
          id: "new-pit",
          coordinates: { x: -3, y: 3 },
          createdAt,
          readyAt: createdAt,
          oilSettledAt: createdAt,
        },
      ]);
    });

    it("keeps ids unique when a tile is placed on top of another tile", () => {
      const state: GameState = {
        ...withInventory(baseFarm, { "Yellow Tile": 2 }),
        collectibles: {
          "Yellow Tile": [{ id: "tile-1", coordinates: { x: 0, y: 0 } }],
        },
      };
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Yellow Tile"]!.push({
        id: "tile-2",
        coordinates: { x: 0, y: 0 },
      });

      const result = apply(state, arrangement);

      expect(
        result.collectibles["Yellow Tile"]!.map((tile) => tile.id).sort(),
      ).toEqual(["tile-1", "tile-2"]);
    });

    it("places a chest node under the tier the client named", () => {
      const state = withInventory(baseFarm, { "Ancient Tree": 1 });
      const arrangement = snapshotSurface(state, "farm");
      arrangement.resources!.trees["new-tree"] = {
        x: 0,
        y: 0,
        name: "Ancient Tree",
      };

      const result = apply(state, arrangement);

      expect(result.trees["new-tree"]).toMatchObject({
        x: 0,
        y: 0,
        name: "Ancient Tree",
        tier: 2,
      });
    });

    it("places a chest node without a tier as the base tier", () => {
      const state = withInventory(baseFarm, { Tree: 1 });
      const arrangement = snapshotSurface(state, "farm");
      arrangement.resources!.trees["new-tree"] = { x: 0, y: 0 };

      const result = apply(state, arrangement);

      expect(result.trees["new-tree"]).toMatchObject({
        x: 0,
        y: 0,
        name: "Tree",
        tier: 1,
      });
    });

    it("rejects a chest node of a tier the player does not own", () => {
      const state = withInventory(baseFarm, { Tree: 1 });
      const arrangement = snapshotSurface(state, "farm");
      arrangement.resources!.trees["new-tree"] = {
        x: 0,
        y: 0,
        name: "Sacred Tree",
      };

      const conflicts = conflictsOf(() => apply(state, arrangement));

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0]).toMatchObject({
        code: "NOT_OWNED",
        name: "Sacred Tree",
        id: "new-tree",
      });
    });

    it("reads a tier from another family as the base tier", () => {
      const state = withInventory(baseFarm, { "Stone Rock": 1 });
      const arrangement = snapshotSurface(state, "farm");
      arrangement.resources!.stones["new-rock"] = {
        x: 0,
        y: 0,
        name: "Sacred Tree",
      };

      const result = apply(state, arrangement);

      expect(result.stones["new-rock"]).toMatchObject({
        x: 0,
        y: 0,
        name: "Stone Rock",
      });
    });

    it("snapshots a placed node with its own tier", () => {
      const state: GameState = {
        ...baseFarm,
        trees: {
          t1: {
            createdAt: 1,
            wood: { choppedAt: 0 },
            name: "Ancient Tree",
            tier: 2,
            multiplier: 4,
            x: 0,
            y: 0,
          },
        },
      };

      expect(snapshotSurface(state, "farm").resources!.trees.t1).toEqual({
        x: 0,
        y: 0,
        name: "Ancient Tree",
      });
    });

    it("re-placing a lifted instance resumes its paused timer", () => {
      const state = withInventory(
        {
          ...baseFarm,
          trees: {
            t1: {
              createdAt: 1,
              removedAt: createdAt - 1000,
              wood: { choppedAt: createdAt - 5000 },
            },
          },
        },
        { Tree: 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.resources!.trees.t1 = { x: 0, y: 0 };

      const result = apply(state, arrangement);

      expect(result.trees.t1.x).toBe(0);
      expect(result.trees.t1.removedAt).toBeUndefined();
      // No marker: starts from the 2h raw recovery, less the 4s banked before
      // the lift, and resumes from the placement.
      expect(result.trees.t1.wood).toMatchObject({
        choppedAt: createdAt,
        baseDurationMs: 2 * 60 * 60 * 1000 - 4000,
      });
    });

    it("reports a placement the player cannot afford", () => {
      const state = withInventory(baseFarm, { "Basic Bear": 0 });
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"] = [
        { id: "new-bear", coordinates: { x: 0, y: 0 } },
      ];

      const conflicts = conflictsOf(() => apply(state, arrangement));

      expect(conflicts).toEqual([
        {
          code: "NOT_OWNED",
          name: "Basic Bear",
          id: "new-bear",
          coordinates: { x: 0, y: 0 },
          reason: "You can't place an item that is not on the inventory",
        },
      ]);
    });

    it("reports an unknown item name", () => {
      const arrangement = snapshotSurface(baseFarm, "farm");
      (arrangement.collectibles as Record<string, unknown>)["Not A Thing"] = [
        { id: "x", coordinates: { x: 0, y: 0 } },
      ];

      const conflicts = conflictsOf(() => apply(baseFarm, arrangement));

      expect(conflicts).toEqual([
        {
          code: "UNKNOWN_ITEM",
          name: "Not A Thing",
          id: "x",
          coordinates: { x: 0, y: 0 },
        },
      ]);
    });

    it("never pulls an instance that is placed in another location", () => {
      const state = withInventory(
        {
          ...baseFarm,
          home: {
            collectibles: {
              "Basic Bear": [{ id: "h", coordinates: { x: 0, y: 0 } }],
            },
          },
        },
        { "Basic Bear": 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"] = [
        { id: "h", coordinates: { x: 0, y: 0 } },
      ];

      const conflicts = conflictsOf(() => apply(state, arrangement));

      expect(conflicts).toEqual([
        {
          code: "PLACED_ELSEWHERE",
          name: "Basic Bear",
          id: "h",
          coordinates: { x: 0, y: 0 },
        },
      ]);
    });
  });

  describe("payload shape", () => {
    // Malformed payloads, not player-fixable conflicts. The API's Joi stops
    // them on the wire; the reducer stops them for ART_MODE.
    it("rejects a duplicate id within a placement array", () => {
      const state = withInventory(baseFarm, { "Basic Bear": 2 });
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"] = [
        { id: "a", coordinates: { x: 0, y: 0 } },
        { id: "a", coordinates: { x: 1, y: 1 } },
      ];

      expect(() => apply(state, arrangement)).toThrow(/Duplicate id/);
    });

    it("rejects a farm arrangement that omits a bucket the farm holds", () => {
      const state = withInventory(
        {
          ...baseFarm,
          buildings: {
            "Fire Pit": [
              {
                id: "fp",
                coordinates: { x: -3, y: 3 },
                createdAt: 1,
                readyAt: 1,
              },
            ],
          },
        },
        { "Fire Pit": 1 },
      );
      const { buildings: _buildings, ...withoutBuildings } = snapshotSurface(
        state,
        "farm",
      );

      expect(() => apply(state, withoutBuildings)).toThrow(
        /must include buildings/,
      );
      expect(state.buildings["Fire Pit"]![0].coordinates).toEqual({
        x: -3,
        y: 3,
      });
    });

    it("rejects an arrangement that omits collectibles", () => {
      const state: GameState = {
        ...baseFarm,
        collectibles: {
          "Basic Bear": [{ id: "a", coordinates: { x: 0, y: 0 } }],
        },
      };
      const { collectibles: _collectibles, ...withoutCollectibles } =
        snapshotSurface(state, "farm");

      // Every surface holds collectibles, so an omitted bucket is a malformed
      // payload - not an instruction to lift everything placed on the surface.
      expect(() =>
        apply(state, withoutCollectibles as unknown as Arrangement),
      ).toThrow(/must include collectibles/);
      expect(state.collectibles["Basic Bear"]).toHaveLength(1);
    });

    it("rejects an indoor arrangement that omits a bucket the surface holds", () => {
      const state: GameState = {
        ...baseFarm,
        home: { collectibles: {} },
      };
      const { buds: _buds, ...withoutBuds } = snapshotSurface(state, "home");

      expect(() => apply(state, withoutBuds, "home")).toThrow(
        /must include buds/,
      );
    });
  });

  describe("validation of the final state", () => {
    it("reports an item moved off the land", () => {
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Basic Bear": [{ id: "a", coordinates: { x: 0, y: 0 } }],
          },
        },
        { "Basic Bear": 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 50, y: 50 };

      const conflicts = conflictsOf(() => apply(state, arrangement));

      expect(conflicts).toEqual([
        {
          code: "OFF_LAND",
          name: "Basic Bear",
          id: "a",
          coordinates: { x: 50, y: 50 },
        },
      ]);
    });

    it("reports each overlapping pair once", () => {
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Basic Bear": [
              { id: "a", coordinates: { x: 0, y: 0 } },
              { id: "b", coordinates: { x: 1, y: 0 } },
            ],
          },
        },
        { "Basic Bear": 2 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"]![1].coordinates = { x: 0, y: 0 };

      const conflicts = conflictsOf(() => apply(state, arrangement));

      expect(conflicts).toEqual([
        {
          code: "COLLISION",
          name: "Basic Bear",
          id: "b",
          coordinates: { x: 0, y: 0 },
          with: { name: "Basic Bear", id: "a" },
        },
      ]);
    });

    it("lets rugs share a tile with other items", () => {
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Basic Bear": [{ id: "a", coordinates: { x: 0, y: 0 } }],
            Rug: [{ id: "r", coordinates: { x: 1, y: 0 } }],
          },
        },
        { "Basic Bear": 1, Rug: 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles.Rug![0].coordinates = { x: 0, y: 0 };

      const result = apply(state, arrangement);

      expect(result.collectibles.Rug![0].coordinates).toEqual({ x: 0, y: 0 });
    });

    describe("items the arrangement leaves where they are", () => {
      // A footprint can grow after an item is placed (e.g. a decoration's
      // dimensions are corrected), leaving stored items overlapping or past
      // the land edge. Those must not block saves of unrelated changes.
      it("lets already-overlapping items stay while something else moves", () => {
        const state = withInventory(
          {
            ...baseFarm,
            collectibles: {
              "Potato Statue": [
                { id: "a", coordinates: { x: 0, y: 0 } },
                { id: "b", coordinates: { x: 1, y: 0 } },
              ],
              "Basic Bear": [{ id: "c", coordinates: { x: 4, y: 0 } }],
            },
          },
          { "Potato Statue": 2, "Basic Bear": 1 },
        );
        const arrangement = snapshotSurface(state, "farm");
        arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 4, y: 2 };

        const result = apply(state, arrangement);

        expect(result.collectibles["Basic Bear"]![0].coordinates).toEqual({
          x: 4,
          y: 2,
        });
        expect(result.collectibles["Potato Statue"]).toEqual(
          state.collectibles["Potato Statue"],
        );
      });

      it("still reports an overlapping item once it moves", () => {
        const state = withInventory(
          {
            ...baseFarm,
            collectibles: {
              "Potato Statue": [
                { id: "a", coordinates: { x: 0, y: 0 } },
                { id: "b", coordinates: { x: 1, y: 0 } },
              ],
            },
          },
          { "Potato Statue": 2 },
        );
        const arrangement = snapshotSurface(state, "farm");
        arrangement.collectibles["Potato Statue"]![1].coordinates = {
          x: 0,
          y: 0,
        };

        const conflicts = conflictsOf(() => apply(state, arrangement));

        expect(conflicts).toEqual([
          {
            code: "COLLISION",
            name: "Potato Statue",
            id: "b",
            coordinates: { x: 0, y: 0 },
            with: { name: "Potato Statue", id: "a" },
          },
        ]);
      });

      it("still reports a new placement onto an already-overlapping item", () => {
        const state = withInventory(
          {
            ...baseFarm,
            collectibles: {
              "Potato Statue": [
                { id: "a", coordinates: { x: 0, y: 0 } },
                { id: "b", coordinates: { x: 1, y: 0 } },
              ],
            },
          },
          { "Potato Statue": 2, "Basic Bear": 1 },
        );
        const arrangement = snapshotSurface(state, "farm");
        arrangement.collectibles["Basic Bear"] = [
          { id: "new", coordinates: { x: 0, y: 0 } },
        ];

        const conflicts = conflictsOf(() => apply(state, arrangement));

        expect(conflicts).toEqual([
          expect.objectContaining({
            code: "COLLISION",
            name: "Basic Bear",
            id: "new",
            with: { name: "Potato Statue", id: "a" },
          }),
        ]);
      });

      it("lets an item already past the land edge stay while something else moves", () => {
        const state = withInventory(
          {
            ...baseFarm,
            collectibles: {
              "Basic Bear": [
                { id: "a", coordinates: { x: 50, y: 50 } },
                { id: "b", coordinates: { x: 0, y: 0 } },
              ],
            },
          },
          { "Basic Bear": 2 },
        );
        const arrangement = snapshotSurface(state, "farm");
        arrangement.collectibles["Basic Bear"]![1].coordinates = { x: 1, y: 0 };

        const result = apply(state, arrangement);

        expect(result.collectibles["Basic Bear"]).toEqual([
          { id: "a", coordinates: { x: 50, y: 50 } },
          { id: "b", coordinates: { x: 1, y: 0 } },
        ]);
      });
    });
  });

  describe("buds, pets, farm hands and the bumpkin", () => {
    const bud = { type: "Plaza", colour: "Red" } as unknown as NonNullable<
      GameState["buds"]
    >[number];

    it("moves and removes buds by id", () => {
      const state: GameState = {
        ...baseFarm,
        buds: {
          1: { ...bud, coordinates: { x: 0, y: 0 }, location: "farm" },
          2: { ...bud, coordinates: { x: 2, y: 2 }, location: "farm" },
        },
      };
      const arrangement = snapshotSurface(state, "farm");
      arrangement.buds = { 1: { x: 1, y: 1 } };

      const result = apply(state, arrangement);

      expect(result.buds?.[1]).toEqual({
        ...bud,
        coordinates: { x: 1, y: 1 },
        location: "farm",
      });
      expect(result.buds?.[2].coordinates).toBeUndefined();
      expect(result.buds?.[2].location).toBeUndefined();
    });

    it("reports a bud the player does not own", () => {
      const arrangement = snapshotSurface(baseFarm, "farm");
      arrangement.buds = { 99: { x: 1, y: 1 } };

      const conflicts = conflictsOf(() => apply(baseFarm, arrangement));

      expect(conflicts).toEqual([
        {
          code: "NOT_OWNED",
          name: "Bud",
          id: "99",
          coordinates: { x: 1, y: 1 },
          reason: "This NFT does not exist",
        },
      ]);
    });

    it("flips a bud and a pet NFT in place", () => {
      const pet = {
        id: 1,
        name: "Pet #1",
        requests: { food: [], fedAt: 0 },
        energy: 100,
        experience: 0,
        pettedAt: 0,
      } as NonNullable<NonNullable<GameState["pets"]>["nfts"]>[number];
      const state: GameState = {
        ...baseFarm,
        buds: { 1: { ...bud, coordinates: { x: 0, y: 0 }, location: "farm" } },
        pets: {
          ...baseFarm.pets,
          nfts: {
            1: { ...pet, coordinates: { x: 3, y: 3 }, location: "farm" },
          },
        },
      };
      const arrangement = snapshotSurface(state, "farm");
      arrangement.buds = { 1: { x: 0, y: 0, flipped: true } };
      arrangement.petNFTs = { 1: { x: 3, y: 3, flipped: true } };

      const result = apply(state, arrangement);

      expect(result.buds?.[1].flipped).toBe(true);
      expect(result.buds?.[1].coordinates).toEqual({ x: 0, y: 0 });
      expect(result.pets?.nfts?.[1].flipped).toBe(true);
      expect(result.pets?.nfts?.[1].coordinates).toEqual({ x: 3, y: 3 });
    });

    it("keeps a bud's pixel offset when only its flip changes", () => {
      const state: GameState = {
        ...baseFarm,
        buds: {
          1: {
            ...bud,
            coordinates: { x: 0, y: 0, oX: 3, oY: -2 },
            location: "farm",
          },
        },
      };
      const arrangement = snapshotSurface(state, "farm");
      arrangement.buds = { 1: { x: 0, y: 0, oX: 3, oY: -2, flipped: true } };

      const result = apply(state, arrangement);

      expect(result.buds?.[1].coordinates).toEqual({
        x: 0,
        y: 0,
        oX: 3,
        oY: -2,
      });
      expect(result.buds?.[1].flipped).toBe(true);
    });

    it("drops a stale flip when a bud is placed without one", () => {
      const state: GameState = {
        ...baseFarm,
        buds: { 1: { ...bud, flipped: true } },
      };
      const arrangement = snapshotSurface(state, "farm");
      arrangement.buds = { 1: { x: 1, y: 1 } };

      const result = apply(state, arrangement);

      expect(result.buds?.[1].coordinates).toEqual({ x: 1, y: 1 });
      expect(result.buds?.[1].flipped).toBeUndefined();
    });

    it("places a bud from the chest with its flip", () => {
      const state: GameState = { ...baseFarm, buds: { 1: { ...bud } } };
      const arrangement = snapshotSurface(state, "farm");
      arrangement.buds = { 1: { x: 1, y: 1, flipped: true } };

      const result = apply(state, arrangement);

      expect(result.buds?.[1]).toEqual({
        ...bud,
        coordinates: { x: 1, y: 1 },
        location: "farm",
        flipped: true,
      });
    });

    it("places a farm hand with its flip", () => {
      const state: GameState = {
        ...baseFarm,
        farmHands: {
          bumpkins: { fh1: { equipped: INITIAL_BUMPKIN.equipped } },
        },
      };
      const arrangement = snapshotSurface(state, "farm");
      arrangement.farmHands = { fh1: { x: 0, y: 0, flipped: true } };

      const result = apply(state, arrangement);

      expect(result.farmHands.bumpkins.fh1).toEqual({
        equipped: INITIAL_BUMPKIN.equipped,
        coordinates: { x: 0, y: 0 },
        location: "farm",
        flipped: true,
      });
    });

    it("moves and flips the player's bumpkin", () => {
      const state: GameState = {
        ...baseFarm,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          coordinates: { x: 0, y: 0 },
          location: "farm",
        },
      };
      const arrangement = snapshotSurface(state, "farm");
      arrangement.bumpkin = { x: 1, y: 1, flipped: true };

      const result = apply(state, arrangement);

      expect(result.bumpkin.coordinates).toEqual({ x: 1, y: 1 });
      expect(result.bumpkin.flipped).toBe(true);
      expect(result.bumpkin.location).toBe("farm");
    });
  });

  describe("indoor surfaces", () => {
    /** Any 1x1 tile the given surface accepts, found by asking the bounds check. */
    const validTile = (state: GameState, location: PlaceableLocation) => {
      for (let x = -6; x <= 6; x++) {
        for (let y = 6; y >= -6; y--) {
          const position = { x, y, width: 1, height: 1 };
          if (!isOutOfBounds({ state, position, location })) return { x, y };
        }
      }
      throw new Error(`no valid tile for ${location}`);
    };

    const homeFarm: GameState = {
      ...baseFarm,
      inventory: { ...baseFarm.inventory, "Basic Bear": new Decimal(2) },
      home: {
        collectibles: {
          "Basic Bear": [{ id: "h1", coordinates: { x: 0, y: 0 } }],
        },
      },
    };

    it("moves an item within the home without touching the farm", () => {
      // Same item name placed on BOTH surfaces, at the same coordinates —
      // indoor and outdoor coordinate spaces overlap numerically, so this is
      // the case that catches a commit reading the wrong bucket.
      const state: GameState = {
        ...homeFarm,
        collectibles: {
          "Basic Bear": [{ id: "f1", coordinates: { x: 0, y: 0 } }],
        },
      };
      const arrangement = snapshotSurface(state, "home");
      arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 1, y: 1 };

      const result = apply(state, arrangement, "home");

      expect(result.home.collectibles["Basic Bear"]![0].coordinates).toEqual({
        x: 1,
        y: 1,
      });
      expect(result.collectibles["Basic Bear"]![0].coordinates).toEqual({
        x: 0,
        y: 0,
      });
    });

    it("reports an item pushed outside the home bounds", () => {
      const arrangement = snapshotSurface(homeFarm, "home");
      arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 40, y: 40 };

      const conflicts = conflictsOf(() => apply(homeFarm, arrangement, "home"));

      expect(conflicts).toEqual([
        {
          code: "OFF_LAND",
          name: "Basic Bear",
          id: "h1",
          coordinates: { x: 40, y: 40 },
        },
      ]);
    });

    it("removes an item from the home", () => {
      const arrangement = snapshotSurface(homeFarm, "home");
      arrangement.collectibles = {};

      const result = apply(homeFarm, arrangement, "home");

      expect(
        result.home.collectibles["Basic Bear"]![0].coordinates,
      ).toBeUndefined();
    });

    it("places a chest item into the home", () => {
      const arrangement = snapshotSurface(homeFarm, "home");
      arrangement.collectibles["Basic Bear"]!.push({
        id: "h2",
        coordinates: { x: 2, y: 2 },
      });

      const result = apply(homeFarm, arrangement, "home");

      expect(result.home.collectibles["Basic Bear"]).toHaveLength(2);
      expect(result.home.collectibles["Basic Bear"]![1].coordinates).toEqual({
        x: 2,
        y: 2,
      });
    });

    it("moves the bumpkin within the home and keeps its location", () => {
      const state: GameState = {
        ...homeFarm,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          coordinates: { x: 0, y: 1 },
          location: "home",
        },
      };
      const arrangement = snapshotSurface(state, "home");
      arrangement.bumpkin = { x: 1, y: 2 };

      const result = apply(state, arrangement, "home");

      expect(result.bumpkin.coordinates).toEqual({ x: 1, y: 2 });
      expect(result.bumpkin.location).toBe("home");
    });

    it("never carries an item between surfaces", () => {
      // The farm instance is placed, so the home arrangement cannot claim it.
      const state: GameState = {
        ...homeFarm,
        collectibles: {
          "Basic Bear": [{ id: "f1", coordinates: { x: 3, y: 3 } }],
        },
      };
      const arrangement = snapshotSurface(state, "home");
      arrangement.collectibles["Basic Bear"]!.push({
        id: "f1",
        coordinates: { x: 2, y: 2 },
      });

      const conflicts = conflictsOf(() => apply(state, arrangement, "home"));

      expect(conflicts).toEqual([
        expect.objectContaining({ code: "PLACED_ELSEWHERE", id: "f1" }),
      ]);
    });

    it("rejects farm-only buckets in an indoor arrangement", () => {
      const arrangement = snapshotSurface(homeFarm, "home");
      arrangement.buildings = {
        "Fire Pit": [{ id: "fp", coordinates: { x: 0, y: 0 } }],
      };

      expect(() => apply(homeFarm, arrangement, "home")).toThrow(
        /cannot contain buildings/,
      );
    });

    it("rearranges the interior floor", () => {
      const state: GameState = {
        ...baseFarm,
        inventory: { ...baseFarm.inventory, "Basic Bear": new Decimal(1) },
        interior: {
          ground: {
            collectibles: {
              "Basic Bear": [{ id: "i1", coordinates: { x: 0, y: 0 } }],
            },
          },
        },
      };
      const from = validTile(state, "interior");
      const placed: GameState = {
        ...state,
        interior: {
          ground: {
            collectibles: {
              "Basic Bear": [{ id: "i1", coordinates: from }],
            },
          },
        },
      };
      const arrangement = snapshotSurface(placed, "interior");
      arrangement.collectibles["Basic Bear"]![0].coordinates = {
        ...from,
        x: from.x + 1,
      };

      const result = apply(placed, arrangement, "interior");

      expect(
        result.interior.ground.collectibles["Basic Bear"]![0].coordinates,
      ).toEqual({ ...from, x: from.x + 1 });
    });

    it("rearranges the pet house and rejects entities it cannot hold", () => {
      const state: GameState = {
        ...baseFarm,
        inventory: { ...baseFarm.inventory, Barkley: new Decimal(1) },
        petHouse: {
          level: 1,
          pets: { Barkley: [{ id: "p1", coordinates: { x: 0, y: 0 } }] },
        },
      };
      const arrangement = snapshotSurface(state, "petHouse");
      arrangement.collectibles.Barkley![0].coordinates = { x: 1, y: 1 };

      const result = apply(state, arrangement, "petHouse");
      expect(result.petHouse.pets.Barkley![0].coordinates).toEqual({
        x: 1,
        y: 1,
      });

      const withBumpkin = snapshotSurface(state, "petHouse");
      withBumpkin.bumpkin = { x: 0, y: 0 };
      expect(() => apply(state, withBumpkin, "petHouse")).toThrow(
        /cannot contain a bumpkin/,
      );
    });

    it("leaves indoor surfaces out of the farm's post passes", () => {
      // A stale hive on the farm must not be re-derived by a home commit.
      const state: GameState = {
        ...homeFarm,
        beehives: {
          h1: {
            x: -2,
            y: -2,
            swarm: false,
            honey: { updatedAt: 0, produced: 0 },
            flowers: [],
          },
        },
      };
      const arrangement = snapshotSurface(state, "home");
      arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 1, y: 1 };

      const result = apply(state, arrangement, "home");

      expect(result.beehives.h1.honey.updatedAt).toBe(0);
    });
  });

  describe("post passes", () => {
    // updateBeehives stamps every hive's honey.updatedAt to `createdAt`, which
    // makes it observable without spying on the module.
    const staleHive = {
      x: -2,
      y: -2,
      swarm: false,
      honey: { updatedAt: 0, produced: 0 },
      flowers: [],
    };

    it("recomputes beehives once when a flower bed moves", () => {
      const state = withInventory(
        {
          ...baseFarm,
          beehives: { h1: staleHive },
          flowers: {
            ...baseFarm.flowers,
            flowerBeds: { fb: { createdAt: 1, x: 0, y: 0 } },
          },
        },
        { "Flower Bed": 1, Beehive: 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.resources!.flowerBeds.fb = { x: 1, y: 1 };

      const result = apply(state, arrangement);

      expect(result.beehives.h1.honey.updatedAt).toBe(createdAt);
    });

    it("does not recompute beehives when nothing bee-related changed", () => {
      const state = withInventory(
        {
          ...baseFarm,
          beehives: { h1: staleHive },
          collectibles: {
            "Basic Bear": [{ id: "a", coordinates: { x: 0, y: 0 } }],
          },
        },
        { "Basic Bear": 1, Beehive: 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 1, y: 1 };

      const result = apply(state, arrangement);

      expect(result.beehives.h1.honey.updatedAt).toBe(0);
    });

    it("refreshes the Basic Scarecrow AOE after applying", () => {
      const plantedAt = createdAt - 10_000;
      const baseDurationMs = 60_000;
      const state = withInventory(
        {
          ...baseFarm,
          collectibles: {
            "Basic Scarecrow": [{ id: "s", coordinates: { x: 0, y: 0 } }],
            "Basic Bear": [{ id: "a", coordinates: { x: 2, y: 2 } }],
          },
          crops: {
            p1: {
              createdAt: 1,
              x: 1,
              y: 0,
              crop: { name: "Sunflower", plantedAt, baseDurationMs },
            },
          },
          // Stale cell: the plot sits at offset (1, 0) from the scarecrow.
          aoe: { "Basic Scarecrow": { 1: { 0: 123 } } },
        },
        { "Basic Scarecrow": 1, "Basic Bear": 1, "Crop Plot": 1 },
      );
      const arrangement = snapshotSurface(state, "farm");
      arrangement.collectibles["Basic Bear"]![0].coordinates = { x: 2, y: 1 };

      const result = apply(state, arrangement);

      expect(result.aoe["Basic Scarecrow"]![1]![0]).toBe(
        plantedAt + baseDurationMs,
      );
    });
  });
});

describe("applyArrangement keeps paint", () => {
  it("keeps a painted collectible's colour when it moves", () => {
    const state: GameState = withInventory(
      {
        ...baseFarm,
        collectibles: {
          "Basic Bear": [
            {
              id: "a",
              coordinates: { x: 0, y: 0 },
              createdAt: 1,
              paint: "Red",
            },
          ],
        },
      },
      { "Basic Bear": 1 },
    );
    const arrangement = snapshotSurface(state, "farm");
    arrangement.collectibles!["Basic Bear"]![0].coordinates = { x: 3, y: 3 };

    const result = apply(state, arrangement);

    expect(result.collectibles["Basic Bear"]).toEqual([
      expect.objectContaining({
        id: "a",
        paint: "Red",
        coordinates: { x: 3, y: 3 },
      }),
    ]);
  });
});
