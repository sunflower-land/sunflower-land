import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { TEST_FARM } from "./constants";
import type { GameState } from "../types/game";
import {
  GOLDEN_SHRINE_BUFFS,
  isTemporaryCollectibleActive,
} from "./collectibleBuilt";
import {
  CROP_PLOT_BOOST_SPEED,
  getBoostWindows,
  getCropPlotBoostWindows,
} from "./boostWindows";
import { placeCollectible } from "../events/landExpansion/placeCollectible";
import { removeCollectible } from "../events/landExpansion/removeCollectible";

const HOUR = 60 * 60 * 1000;
const t0 = 1_700_000_000_000;
const FOREVER = Number.MAX_SAFE_INTEGER;

const farm: GameState = {
  ...TEST_FARM,
  inventory: {
    ...TEST_FARM.inventory,
    "Basic Land": new Decimal(1),
    "Golden Shrine": new Decimal(1),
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
  flowers: { ...TEST_FARM.flowers, flowerBeds: {} },
  boostHistory: undefined,
};

const withGoldenShrine = (placement: {
  coordinates?: { x: number; y: number };
  placedAt?: number;
}): GameState => ({
  ...farm,
  collectibles: {
    "Golden Shrine": [{ id: "gs", createdAt: t0, ...placement }],
  },
});

const place = (state: GameState, createdAt: number) =>
  placeCollectible({
    state,
    action: {
      type: "collectible.placed",
      name: "Golden Shrine",
      id: "gs",
      coordinates: { x: 0, y: 0 },
      location: "farm",
    },
    createdAt,
  });

const remove = (state: GameState, createdAt: number) =>
  removeCollectible({
    state,
    action: {
      type: "collectible.removed",
      name: "Golden Shrine",
      id: "gs",
      location: "farm",
    },
    createdAt,
  });

describe("Golden Shrine", () => {
  it("grants the Obsidian Shrine and every animal shrine but Legendary and Trading", () => {
    expect([...GOLDEN_SHRINE_BUFFS].sort()).toEqual(
      [
        "Obsidian Shrine",
        "Boar Shrine",
        "Hound Shrine",
        "Sparrow Shrine",
        "Fox Shrine",
        "Toucan Shrine",
        "Collie Shrine",
        "Moth Shrine",
        "Badger Shrine",
        "Mole Shrine",
        "Tortoise Shrine",
        "Stag Shrine",
        "Bear Shrine",
        "Bantam Shrine",
      ].sort(),
    );
  });

  it.each(GOLDEN_SHRINE_BUFFS)("makes %s active while placed", (name) => {
    const game = withGoldenShrine({
      coordinates: { x: 0, y: 0 },
      placedAt: t0,
    });

    expect(isTemporaryCollectibleActive({ name, game, now: t0 + HOUR })).toBe(
      true,
    );
  });

  it("stays active long after any shrine would have expired", () => {
    const game = withGoldenShrine({
      coordinates: { x: 0, y: 0 },
      placedAt: t0,
    });
    const aYearLater = t0 + 365 * 24 * HOUR;

    expect(
      isTemporaryCollectibleActive({
        name: "Obsidian Shrine",
        game,
        now: aYearLater,
      }),
    ).toBe(true);
  });

  it.each(["Legendary Shrine", "Trading Shrine"] as const)(
    "does not grant the %s",
    (name) => {
      const game = withGoldenShrine({
        coordinates: { x: 0, y: 0 },
        placedAt: t0,
      });

      expect(isTemporaryCollectibleActive({ name, game, now: t0 + HOUR })).toBe(
        false,
      );
    },
  );

  it("grants nothing while it sits in the inventory", () => {
    const game = withGoldenShrine({});

    expect(
      isTemporaryCollectibleActive({
        name: "Sparrow Shrine",
        game,
        now: t0 + HOUR,
      }),
    ).toBe(false);
  });

  it("grants nothing for a placed copy that was never stamped", () => {
    // Every real placement is stamped by syncGuardianPlacements, so a copy
    // without placedAt must not count as placed since time 0.
    const game = withGoldenShrine({ coordinates: { x: 0, y: 0 } });

    expect(
      isTemporaryCollectibleActive({
        name: "Sparrow Shrine",
        game,
        now: t0 + HOUR,
      }),
    ).toBe(false);
    expect(
      getBoostWindows({ game, name: "Sparrow Shrine", speed: 1.35 }),
    ).toEqual([]);
  });

  it("opens a never-ending speed window from when it was placed", () => {
    const game = withGoldenShrine({
      coordinates: { x: 0, y: 0 },
      placedAt: t0,
    });

    expect(
      getBoostWindows({ game, name: "Sparrow Shrine", speed: 1.35 }),
    ).toEqual([{ from: t0, to: FOREVER, speed: 1.35 }]);
  });

  it("does not stack with the shrine it stands in for", () => {
    const game: GameState = {
      ...withGoldenShrine({ coordinates: { x: 0, y: 0 }, placedAt: t0 }),
    };
    game.collectibles["Sparrow Shrine"] = [
      {
        id: "sp",
        coordinates: { x: 3, y: 3 },
        createdAt: t0 - HOUR,
        readyAt: t0 - HOUR,
      },
    ];

    // Sparrow from t0 - 1h, Golden from t0: one merged 1.35x window.
    expect(
      getBoostWindows({ game, name: "Sparrow Shrine", speed: 1.35 }),
    ).toEqual([{ from: t0 - HOUR, to: FOREVER, speed: 1.35 }]);
  });

  it("speeds up crop plots by the Sparrow Shrine's 1.35x", () => {
    const game = withGoldenShrine({
      coordinates: { x: 0, y: 0 },
      placedAt: t0,
    });

    expect(getCropPlotBoostWindows(game)).toContainEqual({
      from: t0,
      to: FOREVER,
      speed: CROP_PLOT_BOOST_SPEED["Sparrow Shrine"],
    });
  });

  it("stamps placedAt when placed", () => {
    const state = place(farm, t0);

    expect(state.collectibles["Golden Shrine"]?.[0].placedAt).toBe(t0);
    expect(
      isTemporaryCollectibleActive({
        name: "Bear Shrine",
        game: state,
        now: t0,
      }),
    ).toBe(true);
  });

  it("keeps the placed period once lifted, so in-progress timers keep it", () => {
    const state = remove(place(farm, t0), t0 + HOUR);

    expect(state.boostHistory?.["Golden Shrine"]).toEqual([
      { from: t0, to: t0 + HOUR },
    ]);
    expect(
      getBoostWindows({ game: state, name: "Moth Shrine", speed: 1.35 }),
    ).toEqual([{ from: t0, to: t0 + HOUR, speed: 1.35 }]);
    expect(
      isTemporaryCollectibleActive({
        name: "Moth Shrine",
        game: state,
        now: t0 + 2 * HOUR,
      }),
    ).toBe(false);
  });

  it("archives nothing when an unstamped copy is lifted", () => {
    const state = remove(
      withGoldenShrine({ coordinates: { x: 0, y: 0 } }),
      t0 + HOUR,
    );

    expect(state.boostHistory?.["Golden Shrine"]).toBeUndefined();
    expect(
      getBoostWindows({ game: state, name: "Sparrow Shrine", speed: 1.35 }),
    ).toEqual([]);
  });

  it("can be lifted at any time", () => {
    expect(() => remove(place(farm, t0), t0 + 1)).not.toThrow();
  });
});
