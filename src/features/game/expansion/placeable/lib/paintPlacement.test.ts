import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import {
  canPlaceAnother,
  isPaintable,
  paintCellsBetween,
  paintMaterial,
  paintSource,
} from "./paintPlacement";

describe("isPaintable", () => {
  it("paints paths, fences and coloured tiles", () => {
    expect(isPaintable("Dirt Path")).toBe(true);
    expect(isPaintable("Fence")).toBe(true);
    expect(isPaintable("Stone Fence")).toBe(true);
    expect(isPaintable("Golden Fence")).toBe(true);
    expect(isPaintable("Golden Stone Fence")).toBe(true);
    expect(isPaintable("Red Tile")).toBe(true);
    expect(isPaintable("Black Tile")).toBe(true);
  });

  it("places everything else one by one", () => {
    expect(isPaintable("Letter A Tile")).toBe(false);
    expect(isPaintable("Bush")).toBe(false);
    expect(isPaintable("Basic Scarecrow")).toBe(false);
    expect(isPaintable(undefined)).toBe(false);
  });
});

describe("paintCellsBetween", () => {
  it("returns just the target when it is the next cell", () => {
    expect(paintCellsBetween({ x: 0, y: 0 }, { x: 1, y: 0 })).toEqual([
      { x: 1, y: 0 },
    ]);
  });

  it("fills a straight gap left by a fast drag", () => {
    expect(paintCellsBetween({ x: 0, y: 0 }, { x: 0, y: -3 })).toEqual([
      { x: 0, y: -1 },
      { x: 0, y: -2 },
      { x: 0, y: -3 },
    ]);
  });

  it("steps a diagonal one axis at a time so fences stay joined", () => {
    const cells = paintCellsBetween({ x: 0, y: 0 }, { x: 2, y: 2 });

    expect(cells).toHaveLength(4);
    expect(cells[cells.length - 1]).toEqual({ x: 2, y: 2 });
    let previous = { x: 0, y: 0 };
    cells.forEach((cell) => {
      const step =
        Math.abs(cell.x - previous.x) + Math.abs(cell.y - previous.y);
      expect(step).toBe(1);
      previous = cell;
    });
  });

  it("returns nothing when the cell has not changed", () => {
    expect(paintCellsBetween({ x: 4, y: 4 }, { x: 4, y: 4 })).toEqual([]);
  });
});

describe("canPlaceAnother", () => {
  const farm = (overrides: Partial<GameState>): GameState => ({
    ...TEST_FARM,
    ...overrides,
  });

  it("keeps placing from the chest while more than one is left", () => {
    const state = farm({ inventory: { Fence: new Decimal(2) } });

    expect(canPlaceAnother({ state, placeable: { name: "Fence" } })).toBe(true);
  });

  it("stops on the last one in the chest", () => {
    const state = farm({ inventory: { Fence: new Decimal(1) } });

    expect(canPlaceAnother({ state, placeable: { name: "Fence" } })).toBe(
      false,
    );
  });

  it("treats a zero-cost selection as placing from the chest", () => {
    const state = farm({ coins: 1000, inventory: { Fence: new Decimal(1) } });

    expect(
      canPlaceAnother({
        state,
        placeable: { name: "Fence" },
        requirements: { coins: 0, ingredients: {} },
      }),
    ).toBe(false);
  });

  it("keeps buying while the player can afford this one and the next", () => {
    const state = farm({ coins: 81, inventory: { Wood: new Decimal(10) } });

    expect(
      canPlaceAnother({
        state,
        placeable: { name: "Fence" },
        requirements: { coins: 40, ingredients: { Wood: new Decimal(5) } },
      }),
    ).toBe(true);
  });

  it("stops buying when the next one is unaffordable", () => {
    const state = farm({ coins: 81, inventory: { Wood: new Decimal(9) } });

    expect(
      canPlaceAnother({
        state,
        placeable: { name: "Fence" },
        requirements: { coins: 40, ingredients: { Wood: new Decimal(5) } },
      }),
    ).toBe(false);
  });

  it("stops one short of the maximum", () => {
    const state = farm({
      coins: 10000,
      inventory: { Fence: new Decimal(4), Wood: new Decimal(100) },
    });

    expect(
      canPlaceAnother({
        state,
        placeable: { name: "Fence" },
        requirements: { coins: 40, ingredients: { Wood: new Decimal(5) } },
        maximum: 5,
      }),
    ).toBe(false);
  });

  it("never repeats an owned instance", () => {
    const state = farm({});

    expect(
      canPlaceAnother({ state, placeable: { name: "FarmHand", id: "1" } }),
    ).toBe(false);
  });
});

describe("paintSource", () => {
  const farm = (overrides: Partial<GameState>): GameState => ({
    ...TEST_FARM,
    ...overrides,
  });
  const fenceCost = { coins: 40, ingredients: { Wood: new Decimal(5) } };
  const placedFence = {
    Fence: [{ id: "1", coordinates: { x: 0, y: 0 }, createdAt: 0, readyAt: 0 }],
  };

  it("paints the last one left in the chest", () => {
    const state = farm({ inventory: { Fence: new Decimal(1) } });

    expect(paintSource({ state, placeable: { name: "Fence" } })).toBe("chest");
  });

  it("has nothing to paint when the chest is empty", () => {
    const state = farm({
      inventory: { Fence: new Decimal(1) },
      collectibles: placedFence,
    });

    expect(paintSource({ state, placeable: { name: "Fence" } })).toBe(
      undefined,
    );
  });

  it("uses a piece in the chest before buying another", () => {
    // An erased piece goes back to the chest: repainting must not charge.
    const state = farm({ coins: 0, inventory: { Fence: new Decimal(1) } });

    expect(
      paintSource({
        state,
        placeable: { name: "Fence" },
        requirements: fenceCost,
      }),
    ).toBe("chest");
  });

  it("buys while the player can pay for exactly one more", () => {
    const state = farm({ coins: 40, inventory: { Wood: new Decimal(5) } });

    expect(
      paintSource({
        state,
        placeable: { name: "Fence" },
        requirements: fenceCost,
      }),
    ).toBe("buy");
  });

  it("stops buying when short on coins or ingredients", () => {
    expect(
      paintSource({
        state: farm({ coins: 39, inventory: { Wood: new Decimal(5) } }),
        placeable: { name: "Fence" },
        requirements: fenceCost,
      }),
    ).toBe(undefined);
    expect(
      paintSource({
        state: farm({ coins: 40, inventory: { Wood: new Decimal(4) } }),
        placeable: { name: "Fence" },
        requirements: fenceCost,
      }),
    ).toBe(undefined);
  });

  it("stops buying at the maximum", () => {
    const state = farm({
      coins: 10000,
      inventory: { Fence: new Decimal(5), Wood: new Decimal(100) },
      collectibles: {
        Fence: [1, 2, 3, 4, 5].map((id) => ({
          id: String(id),
          coordinates: { x: id, y: 0 },
          createdAt: 0,
          readyAt: 0,
        })),
      },
    });

    expect(
      paintSource({
        state,
        placeable: { name: "Fence" },
        requirements: fenceCost,
        maximum: 5,
      }),
    ).toBe(undefined);
  });
});

describe("paintMaterial", () => {
  it("throws chips in each item's colours", () => {
    expect(paintMaterial("Fence")).toBe("wood");
    expect(paintMaterial("Stone Fence")).toBe("stone");
    expect(paintMaterial("Golden Fence")).toBe("gold");
    expect(paintMaterial("Dirt Path")).toBe("soil");
    expect(paintMaterial("Blue Tile")).toBe("crystal");
    expect(paintMaterial("Green Tile")).toBe("leaf");
  });
});
