import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import {
  buildWalkGrid,
  landTiles,
  movesPlacement,
  setOutTile,
  tileInFrontOf,
  tileKey,
  walkGridBuilder,
  walkGridKey,
} from "./walkGrid";

/** INITIAL_FARM with nothing placed on it. */
const emptyLand = (): GameState => ({
  ...INITIAL_FARM,
  buildings: {},
  collectibles: {},
  crops: {},
  trees: {},
  stones: {},
  iron: {},
  gold: {},
  crimstones: {},
  sunstones: {},
  oilReserves: {},
  lavaPits: {},
  fruitPatches: {},
  beehives: {},
  flowers: { ...INITIAL_FARM.flowers, flowerBeds: {} },
  buds: {},
  farmHands: { bumpkins: {} },
  airdrops: [],
  mushrooms: { spawnedAt: 0, mushrooms: {} },
  bumpkin: { ...INITIAL_FARM.bumpkin, coordinates: undefined },
});

const placed = (x: number, y: number) => ({
  id: `${x},${y}`,
  createdAt: 0,
  readyAt: 0,
  coordinates: { x, y },
});

const farmHand = (x: number, y: number) =>
  ({
    equipped: INITIAL_FARM.bumpkin.equipped,
    coordinates: { x, y },
  }) as GameState["farmHands"]["bumpkins"][string];

describe("landTiles", () => {
  it("covers 3 expansions as 108 distinct tiles", () => {
    expect(landTiles(3)).toHaveLength(108);
    expect(new Set(landTiles(3).map(tileKey)).size).toBe(108);
  });

  it("includes the centre tile and excludes sea", () => {
    const keys = landTiles(3).map(tileKey);
    expect(keys).toContain("0,0");
    expect(keys).not.toContain("40,40");
  });
});

describe("buildWalkGrid", () => {
  it("makes open land walkable", () => {
    expect(buildWalkGrid(emptyLand()).walkable.has("0,0")).toBe(true);
  });

  it("blocks a placed collectible", () => {
    const state = {
      ...emptyLand(),
      collectibles: { "Basic Bear": [placed(0, 0)] },
    };
    expect(buildWalkGrid(state).walkable.has("0,0")).toBe(false);
  });

  it("treats a Dirt Path as walkable and as a path", () => {
    const state = {
      ...emptyLand(),
      collectibles: { "Dirt Path": [placed(0, 0)] },
    };
    const grid = buildWalkGrid(state);
    expect(grid.walkable.has("0,0")).toBe(true);
    expect(grid.paths.has("0,0")).toBe(true);
  });

  it("opens up every farm hand's placed tile", () => {
    const state = {
      ...emptyLand(),
      farmHands: { bumpkins: { a: farmHand(0, 0), b: farmHand(1, 0) } },
    };
    const grid = buildWalkGrid(state);
    expect(grid.walkable.has("0,0")).toBe(true);
    expect(grid.walkable.has("1,0")).toBe(true);
  });

  it("blocks the Bumpkin tile with location 'farm'", () => {
    const land = emptyLand();
    const state = {
      ...land,
      bumpkin: {
        ...land.bumpkin,
        coordinates: { x: 0, y: 0 },
        location: "farm",
      },
    } as GameState;
    expect(buildWalkGrid(state).walkable.has("0,0")).toBe(false);
  });

  it("blocks the Bumpkin tile with no location", () => {
    const land = emptyLand();
    const state = {
      ...land,
      bumpkin: {
        ...land.bumpkin,
        coordinates: { x: 0, y: 0 },
        location: undefined,
      },
    } as GameState;
    expect(buildWalkGrid(state).walkable.has("0,0")).toBe(false);
  });

  it("opens up the Bumpkin tile when the Bumpkin wanders too", () => {
    const land = emptyLand();
    const state = {
      ...land,
      bumpkin: {
        ...land.bumpkin,
        coordinates: { x: 0, y: 0 },
        location: "farm",
      },
    } as GameState;
    expect(
      buildWalkGrid(state, { bumpkinWanders: true }).walkable.has("0,0"),
    ).toBe(true);
  });

  it("does not count sea as walkable", () => {
    expect(buildWalkGrid(emptyLand()).walkable.has("40,40")).toBe(false);
  });
});

describe("walkGridBuilder", () => {
  it("pauses between tiles and ends with the same grid as buildWalkGrid", () => {
    const state = {
      ...emptyLand(),
      collectibles: {
        "Basic Bear": [placed(0, 0)],
        "Dirt Path": [placed(1, 0)],
      },
    };
    const builder = walkGridBuilder(state);
    let pauses = 0;
    let result = builder.next();
    while (!result.done) {
      pauses++;
      result = builder.next();
    }
    // One pause per land tile of the 3 starting expansions.
    expect(pauses).toBe(108);
    const whole = buildWalkGrid(state);
    expect([...result.value.walkable].sort()).toEqual(
      [...whole.walkable].sort(),
    );
    expect([...result.value.paths]).toEqual([...whole.paths]);
  });
});

describe("walkGridKey", () => {
  it("changes when a wild mushroom spawns", () => {
    const land = emptyLand();
    const withMushroom = {
      ...land,
      mushrooms: {
        spawnedAt: 0,
        mushrooms: {
          m: { name: "Wild Mushroom", amount: 1, x: 0, y: 0 },
        },
      },
    } as GameState;
    expect(walkGridKey(withMushroom)).not.toBe(walkGridKey(land));
  });

  it("changes when an airdrop lands", () => {
    const land = emptyLand();
    const withAirdrop = {
      ...land,
      airdrops: [{ id: "a", coordinates: { x: 0, y: 0 } }],
    } as GameState;
    expect(walkGridKey(withAirdrop)).not.toBe(walkGridKey(land));
  });

  it("changes when land is expanded", () => {
    const land = emptyLand();
    const bigger = {
      ...land,
      inventory: {
        ...land.inventory,
        "Basic Land": new Decimal(4),
      },
    };
    expect(walkGridKey(bigger)).not.toBe(walkGridKey(land));
  });

  it("stays the same for a crop growing", () => {
    const land = emptyLand();
    const growing = { ...land, coins: land.coins + 1 };
    expect(walkGridKey(growing)).toBe(walkGridKey(land));
  });
});

describe("movesPlacement", () => {
  it("is true for events that move, place or remove something", () => {
    for (const type of [
      "building.moved",
      "tree.moved",
      "collectible.moved",
      "collectible.placed",
      "building.removed",
      "LAYOUT_APPLIED",
    ]) {
      expect(movesPlacement(type)).toBe(true);
    }
  });

  it("is false for everything else", () => {
    for (const type of [
      "tree.chopped",
      "crop.harvested",
      "recipes.collected",
    ]) {
      expect(movesPlacement(type)).toBe(false);
    }
  });
});

describe("tileInFrontOf", () => {
  // A 3x3 house with its top-left tile at (0, 5) covers rows 5, 4 and 3, so
  // the row in front of it is y = 5 - 3 = 2.
  const house = { x: 0, y: 5 };
  const dimensions = { width: 3, height: 3 };

  it("is the tile below the building, under the figure's slot", () => {
    // World x 4 is a quarter into column 0; 20 is a quarter into column 1.
    expect(tileInFrontOf(house, dimensions, 4)).toEqual({ x: 0, y: 2 });
    expect(tileInFrontOf(house, dimensions, 20)).toEqual({ x: 1, y: 2 });
  });

  it("stays under the building for a slot past its last column", () => {
    // World x 44 rounds to column 3, one past the house's last column (2).
    expect(tileInFrontOf(house, dimensions, 44)).toEqual({ x: 2, y: 2 });
  });
});

describe("setOutTile", () => {
  // The tile in front of the house is (0, 2); the slot above it is drawn at
  // world (4, -46), about a tile above that tile's world point (0, -32).
  const home = { x: 0, y: 2 };
  const rest = { x: 4, y: -46 };
  const walkable = new Set(
    [
      { x: -1, y: 2 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: -1, y: 1 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ].map(tileKey),
  );

  it("is the tile in front of the house when it's free", () => {
    expect(setOutTile({ home, rest, walkable, taken: new Set() })).toEqual(
      home,
    );
  });

  it("is the tile in front even when a side tile is nearer the slot", () => {
    // A slot at the house's left edge, drawn at (-4, -46): the tile left of
    // the house's bottom row, (-1, 3) at world (-16, -48), is 148 px² away,
    // nearer than the tile in front (0, 2) at (0, -32), 212 px² away.
    const besideHouse = new Set([...walkable, tileKey({ x: -1, y: 3 })]);
    expect(
      setOutTile({
        home,
        rest: { x: -4, y: -46 },
        walkable: besideHouse,
        taken: new Set(),
      }),
    ).toEqual(home);
  });

  it("is the free tile nearest the slot when that tile is taken", () => {
    // (1, 2) is 12 px from the slot's x and level with (0, 2); (-1, 2) is 20.
    expect(
      setOutTile({ home, rest, walkable, taken: new Set(["0,2"]) }),
    ).toEqual({ x: 1, y: 2 });
  });

  it("skips a tile something stands on", () => {
    const covered = new Set([...walkable].filter((key) => key !== "0,2"));
    expect(
      setOutTile({ home, rest, walkable: covered, taken: new Set(["1,2"]) }),
    ).toEqual({ x: -1, y: 2 });
  });

  it("doesn't step past a blocked row in front onto the row below it", () => {
    // Fences along the whole row in front (y = 2), open grass below (y = 1):
    // a step to y = 1 would cross the fences, so it stays at its slot.
    const fenced = new Set(["-1,2", "0,2", "1,2"]);
    expect(setOutTile({ home, rest, walkable, taken: fenced })).toBeUndefined();
  });

  it("is undefined when every tile beside it is blocked", () => {
    expect(
      setOutTile({ home, rest, walkable, taken: new Set(walkable) }),
    ).toBeUndefined();
  });
});
