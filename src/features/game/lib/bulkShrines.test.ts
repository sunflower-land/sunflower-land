import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { GameState, PlacedItem } from "features/game/types/game";
import {
  getBulkShrineCost,
  getDefaultShrineSelection,
  getPlacedShrines,
} from "./bulkShrines";

const DAY = 24 * 60 * 60 * 1000;

describe("bulkShrines", () => {
  const now = Date.now();

  const placed = (id: string, createdAt: number): PlacedItem => ({
    id,
    createdAt,
    coordinates: { x: 1, y: 1 },
  });

  const farm: GameState = {
    ...INITIAL_FARM,
    inventory: {
      Acorn: new Decimal(1000),
      "Chewed Bone": new Decimal(1000),
      Ribbon: new Decimal(1000),
      "Frost Pebble": new Decimal(1000),
    },
    collectibles: {
      "Boar Shrine": [placed("boar", now - 8 * DAY)], // expired, 15 Acorn
      "Hound Shrine": [placed("hound", now - 8 * DAY)], // expired, 50 Acorn
      "Collie Shrine": [placed("collie", now - 5 * DAY)], // 2 days left
      "Moth Shrine": [
        { ...placed("moth", now), extendedMs: 21 * DAY }, // 28 days left
      ],
    },
    interior: {
      ...INITIAL_FARM.interior,
      ground: {
        ...INITIAL_FARM.interior.ground,
        collectibles: { "Fox Shrine": [placed("fox", now - 8 * DAY)] },
      },
    },
  };

  const select = (game: GameState, opened?: string) =>
    getDefaultShrineSelection({
      game,
      shrines: getPlacedShrines(game),
      opened,
      now,
    });

  it("finds shrines on every surface with where they stand", () => {
    expect(
      getPlacedShrines(farm).map(({ id, location }) => [id, location]),
    ).toEqual(
      expect.arrayContaining([
        ["boar", "farm"],
        ["hound", "farm"],
        ["collie", "farm"],
        ["moth", "farm"],
        ["fox", "interior"],
      ]),
    );
    expect(getPlacedShrines(farm)).toHaveLength(5);
  });

  it("leaves out shrines that are not on the map", () => {
    const game: GameState = {
      ...farm,
      collectibles: {
        "Boar Shrine": [{ ...placed("boar", 0), coordinates: undefined }],
      },
      interior: INITIAL_FARM.interior,
    };

    expect(getPlacedShrines(game)).toEqual([]);
  });

  it("adds up the cost of several shrines", () => {
    const cost = getBulkShrineCost(["Boar Shrine", "Fox Shrine"]);

    expect(cost.ingredients).toEqual({
      Acorn: new Decimal(30), // 15 + 15
      "Chewed Bone": new Decimal(10),
      Ribbon: new Decimal(10),
    });
    expect(cost.coins).toBe(0);
  });

  it("starts with the expired shrines ticked, not the active ones", () => {
    expect(select(farm, "Boar Shrine#boar").sort()).toEqual([
      "Boar Shrine#boar",
      "Fox Shrine#fox",
      "Hound Shrine#hound",
    ]);
  });

  it("also ticks the active shrine that was tapped", () => {
    expect(select(farm, "Collie Shrine#collie")).toContain(
      "Collie Shrine#collie",
    );
  });

  it("tells apart shrines of different types that share an id", () => {
    const game: GameState = {
      ...farm,
      collectibles: {
        "Boar Shrine": [placed("1", now - 8 * DAY)], // expired
        "Collie Shrine": [placed("1", now - 5 * DAY)], // active
      },
      interior: INITIAL_FARM.interior,
    };

    expect(select(game, "Boar Shrine#1")).toEqual(["Boar Shrine#1"]);
  });

  it("does not tick a tapped shrine that is at the 30 day limit", () => {
    expect(select(farm, "Moth Shrine#moth")).not.toContain("Moth Shrine#moth");
  });

  it("only ticks what the player can afford, tapped shrine first", () => {
    // 50 Acorn: the Hound Shrine (50) uses it all up
    const game: GameState = {
      ...farm,
      inventory: { ...farm.inventory, Acorn: new Decimal(50) },
    };

    expect(select(game, "Hound Shrine#hound")).toEqual(["Hound Shrine#hound"]);
    // 15 + 15
    expect(select(game, "Boar Shrine#boar").sort()).toEqual([
      "Boar Shrine#boar",
      "Fox Shrine#fox",
    ]);
  });

  it("does not tick shrines a placed Golden Shrine already covers", () => {
    const game: GameState = {
      ...farm,
      collectibles: {
        ...farm.collectibles,
        "Golden Shrine": [{ ...placed("golden", now), placedAt: now - DAY }],
        "Legendary Shrine": [placed("legendary", now - 8 * DAY)],
      },
      inventory: {
        ...farm.inventory,
        Obsidian: new Decimal(1),
        Moonfur: new Decimal(10),
      },
    };

    // The Golden Shrine does not stand in for the Legendary Shrine
    expect(select(game)).toEqual(["Legendary Shrine#legendary"]);
  });
});
