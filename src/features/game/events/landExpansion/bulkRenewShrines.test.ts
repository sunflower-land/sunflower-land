import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { GameState, PlacedItem } from "features/game/types/game";
import {
  bulkRenewShrines,
  type BulkRenewShrinesAction,
} from "./bulkRenewShrines";
import { renewPetShrine } from "./renewPetShrine";
import { extendCollectible } from "./extendCollectible";

const DAY = 24 * 60 * 60 * 1000;

describe("bulkRenewShrines", () => {
  const now = Date.now();

  const placed = (id: string, createdAt: number): PlacedItem => ({
    id,
    createdAt,
    readyAt: createdAt,
    coordinates: { x: 1, y: 1 },
  });

  // Fox Shrine: 15 Acorn, 10 Chewed Bone, 10 Ribbon (7 days)
  // Collie Shrine: 15 Acorn, 10 Frost Pebble, 10 Chewed Bone (7 days)
  const farm: GameState = {
    ...INITIAL_FARM,
    inventory: {
      "Fox Shrine": new Decimal(1),
      "Collie Shrine": new Decimal(1),
      Acorn: new Decimal(30),
      "Chewed Bone": new Decimal(25),
      Ribbon: new Decimal(10),
      "Frost Pebble": new Decimal(12),
    },
    collectibles: {
      "Fox Shrine": [placed("fox", now - 8 * DAY)], // expired yesterday
      "Collie Shrine": [placed("collie", now - 5 * DAY)], // 2 days left
    },
  };

  const FOX = { name: "Fox Shrine", id: "fox", location: "farm" } as const;
  const COLLIE = {
    name: "Collie Shrine",
    id: "collie",
    location: "farm",
  } as const;

  const bulkRenew = (
    state: GameState,
    shrines: BulkRenewShrinesAction["shrines"],
  ) =>
    bulkRenewShrines({
      state,
      action: { type: "shrines.bulkRenewed", shrines },
      createdAt: now,
    });

  it("requires at least one shrine", () => {
    expect(() => bulkRenew(farm, [])).toThrow("No shrines selected");
  });

  it("does not accept the same shrine twice", () => {
    expect(() => bulkRenew(farm, [FOX, FOX])).toThrow("Duplicate shrine");
  });

  it("does not accept a collectible that is not a shrine", () => {
    expect(() =>
      bulkRenew(
        {
          ...farm,
          inventory: { ...farm.inventory, "Super Totem": new Decimal(2) },
          collectibles: { "Super Totem": [placed("totem", now)] },
        },
        [
          {
            name: "Super Totem" as "Fox Shrine",
            id: "totem",
            location: "farm",
          },
        ],
      ),
    ).toThrow("Not a shrine");
  });

  it("requires every shrine to be placed", () => {
    expect(() => bulkRenew(farm, [FOX, { ...COLLIE, id: "other" }])).toThrow(
      "Collectible does not exist",
    );
  });

  it("renews expired shrines and extends active ones", () => {
    const state = bulkRenew(farm, [FOX, COLLIE]);

    // Expired: a fresh 7 days from now
    expect(state.collectibles["Fox Shrine"]?.[0].createdAt).toBe(now);
    expect(state.collectibles["Fox Shrine"]?.[0].extendedMs).toBeUndefined();

    // Active: keeps its start time and gains 7 days
    expect(state.collectibles["Collie Shrine"]?.[0].createdAt).toBe(
      now - 5 * DAY,
    );
    expect(state.collectibles["Collie Shrine"]?.[0].extendedMs).toBe(7 * DAY);
  });

  it("charges for every shrine", () => {
    const state = bulkRenew(farm, [FOX, COLLIE]);

    expect(state.inventory.Acorn).toEqual(new Decimal(0)); // 30 - 15 - 15
    expect(state.inventory["Chewed Bone"]).toEqual(new Decimal(5)); // 25 - 10 - 10
    expect(state.inventory.Ribbon).toEqual(new Decimal(0)); // 10 - 10
    expect(state.inventory["Frost Pebble"]).toEqual(new Decimal(2)); // 12 - 10
  });

  it("only touches the selected shrines", () => {
    const state = bulkRenew(farm, [FOX]);

    expect(state.collectibles["Collie Shrine"]).toEqual(
      farm.collectibles["Collie Shrine"],
    );
    expect(state.inventory["Frost Pebble"]).toEqual(new Decimal(12));
  });

  it("requires the resources for all of them, not just each one", () => {
    // 29 Acorn covers either shrine (15) but not both (30)
    const state: GameState = {
      ...farm,
      inventory: { ...farm.inventory, Acorn: new Decimal(29) },
    };

    expect(() => bulkRenew(state, [FOX])).not.toThrow();
    expect(() => bulkRenew(state, [COLLIE])).not.toThrow();
    expect(() => bulkRenew(state, [FOX, COLLIE])).toThrow(
      "Insufficient ingredient: Acorn",
    );
  });

  it("does not extend a shrine past 30 days", () => {
    // 24 days left + 7 = 31 days
    const state: GameState = {
      ...farm,
      collectibles: {
        ...farm.collectibles,
        "Collie Shrine": [
          { ...placed("collie", now - 4 * DAY), extendedMs: 21 * DAY },
        ],
      },
    };

    expect(() => bulkRenew(state, [FOX, COLLIE])).toThrow(
      "Shrine extension exceeds maximum duration",
    );
  });

  it("handles shrines in different places", () => {
    const state = bulkRenew(
      {
        ...farm,
        collectibles: { "Fox Shrine": farm.collectibles["Fox Shrine"] },
        interior: {
          ...farm.interior,
          ground: {
            ...farm.interior.ground,
            collectibles: {
              "Collie Shrine": farm.collectibles["Collie Shrine"],
            },
          },
        },
      },
      [FOX, { ...COLLIE, location: "interior" }],
    );

    expect(state.collectibles["Fox Shrine"]?.[0].createdAt).toBe(now);
    expect(
      state.interior.ground.collectibles["Collie Shrine"]?.[0].extendedMs,
    ).toBe(7 * DAY);
  });

  it("matches renewing and extending them one by one", () => {
    const renewed = renewPetShrine({
      state: farm,
      action: { type: "petShrine.renewed", ...FOX },
      createdAt: now,
    });
    const oneByOne = extendCollectible({
      state: renewed,
      action: { type: "collectible.extended", ...COLLIE },
      createdAt: now,
    });

    expect(bulkRenew(farm, [FOX, COLLIE])).toEqual(oneByOne);
  });
});
