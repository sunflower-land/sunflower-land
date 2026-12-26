import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import {
  COLLECTIBLES_DIMENSIONS,
  type CollectibleName,
} from "features/game/types/craftables";
import type { GameState } from "features/game/types/game";
import { getChestItemCount } from "features/island/hud/components/inventory/utils/inventory";
import { getKeys } from "lib/object";
import { applyArrangement, snapshotSurface } from "./applyArrangement";
import { flipCollectible } from "./flipCollectible";
import { moveCollectible } from "./moveCollectible";
import { placeCollectible } from "./placeCollectible";
import { removeAll } from "./removeAll";

const location = "petHouse" as const;
const coordinates = { x: 0, y: 0 };
const action = (name: CollectibleName) => ({
  type: "collectible.placed" as const,
  location,
  id: "rug",
  name,
  coordinates,
});

const farmWith = (name: CollectibleName): GameState => ({
  ...TEST_FARM,
  home: { collectibles: {} },
  collectibles: {},
  inventory: { [name]: new Decimal(1) },
  petHouse: {
    level: 2,
    pets: { Barkley: [{ id: "dog", coordinates }] },
  },
});

describe("Pet House rugs", () => {
  it.each(
    getKeys(COLLECTIBLES_DIMENSIONS).filter((name) => /\brug\b/i.test(name)),
  )("places %s underneath a pet", (name) => {
    const state = placeCollectible({
      state: farmWith(name),
      action: action(name),
    });

    expect(state.petHouse.collectibles?.[name]).toEqual([
      { id: "rug", coordinates },
    ]);
    expect(state.petHouse.pets.Barkley).toEqual([{ id: "dog", coordinates }]);
  });

  it("continues to reject non-rug decorations", () => {
    expect(() =>
      placeCollectible({
        state: farmWith("Pet Bed"),
        action: action("Pet Bed"),
      }),
    ).toThrow(/pet house/i);
  });

  it("keeps rugs inside the room", () => {
    expect(() =>
      placeCollectible({
        state: farmWith("Pet Rug"),
        action: { ...action("Pet Rug"), coordinates: { x: 99, y: 0 } },
      }),
    ).toThrow(/collides/i);
  });

  it("saves a placement, move and flip, and returns the copy to the chest after removal", () => {
    const name = "Pet Rug";
    const base = farmWith(name);
    const draft = placeCollectible({ state: base, action: action(name) });
    const moved = moveCollectible({
      state: draft,
      action: {
        type: "collectible.moved",
        location,
        id: "rug",
        name,
        coordinates: { x: 1, y: 0 },
      },
    });
    const flipped = flipCollectible({
      state: moved,
      action: { type: "collectible.flipped", location, id: "rug", name },
    });

    const saved = applyArrangement({
      state: base,
      createdAt: 1_700_000_000_000,
      action: {
        type: "arrangement.saved",
        location,
        arrangement: snapshotSurface(flipped, location),
      },
    });

    expect(saved.petHouse.collectibles?.[name]).toEqual([
      { id: "rug", coordinates: { x: 1, y: 0 }, flipped: true },
    ]);
    expect(getChestItemCount(saved, name).toNumber()).toBe(0);
    expect(() =>
      placeCollectible({
        state: saved,
        action: { ...action(name), location: "home" },
      }),
    ).toThrow(/inventory/i);

    const cleared = removeAll({
      state: saved,
      action: { type: "items.removed", location },
    });
    expect(getChestItemCount(cleared, name).toNumber()).toBe(1);
    expect(
      cleared.petHouse.collectibles?.[name]?.[0].coordinates,
    ).toBeUndefined();
  });
});
