import { describe, expect, it } from "vite-plus/test";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import {
  FREE_TASKS,
  buildJobSpots,
  buildNpcSpots,
  chooseActivity,
  type JobSpot,
} from "./jobs";

/** Nothing placed: only what a test adds makes a job. */
const bare = (patch: Partial<GameState>): GameState => ({
  ...INITIAL_FARM,
  buildings: {},
  crops: {},
  trees: {},
  stones: {},
  iron: {},
  gold: {},
  crimstones: {},
  fruitPatches: {},
  flowers: { ...INITIAL_FARM.flowers, flowerBeds: {} },
  ...patch,
});

/** Every tile from -20 to 20 on both axes. */
const everywhere = new Set(
  Array.from(
    { length: 41 * 41 },
    (_, i) => `${(i % 41) - 20},${Math.floor(i / 41) - 20}`,
  ),
);

const building = (x: number, y: number) => ({
  id: `${x},${y}`,
  createdAt: 0,
  readyAt: 0,
  coordinates: { x, y },
});

describe("buildJobSpots", () => {
  it("puts spots either side of a crop plot, facing it", () => {
    const spots = buildJobSpots(
      bare({ crops: { a: { x: 0, y: 0, createdAt: 0 } as never } }),
      everywhere,
    );
    // Not above or below it: a farm hand only faces left or right.
    expect([...spots]).toEqual([
      ["-1,0", [{ kind: "soil", faceLeft: false }]],
      ["1,0", [{ kind: "soil", faceLeft: true }]],
    ]);
  });

  it("only offers spots a farm hand can stand on", () => {
    const spots = buildJobSpots(
      bare({ crops: { a: { x: 5, y: 5, createdAt: 0 } as never } }),
      new Set(["6,5"]),
    );
    expect([...spots.keys()]).toEqual(["6,5"]);
  });

  it("treats crop plots, fruit patches and flower beds as soil", () => {
    const spots = buildJobSpots(
      bare({
        crops: { a: { x: 5, y: 5, createdAt: 0 } as never },
        fruitPatches: { b: { x: -10, y: 0, createdAt: 0 } as never },
        flowers: {
          ...INITIAL_FARM.flowers,
          flowerBeds: { c: { x: 10, y: -10, createdAt: 0 } as never },
        },
      }),
      everywhere,
    );
    expect(spots.get("4,5")).toEqual([{ kind: "soil", faceLeft: false }]);
    expect(spots.get("6,5")).toEqual([{ kind: "soil", faceLeft: true }]);
    // Fruit patch: 2 wide.
    expect(spots.get("-8,0")).toEqual([{ kind: "soil", faceLeft: true }]);
    // Flower bed: 3 wide.
    expect(spots.get("13,-10")).toEqual([{ kind: "soil", faceLeft: true }]);
  });

  it("offers nothing beside trees, rocks or buildings", () => {
    const spots = buildJobSpots(
      bare({
        trees: { a: { x: -10, y: 0, wood: { choppedAt: 0 } } as never },
        stones: { a: { x: 0, y: 0, stone: { minedAt: 0 } } as never },
        iron: { b: { x: 0, y: 5, stone: { minedAt: 0 } } as never },
        gold: { c: { x: 0, y: 10, stone: { minedAt: 0 } } as never },
        crimstones: { d: { x: 0, y: -10, stone: { minedAt: 0 } } as never },
        buildings: { "Water Well": [building(10, 0)] } as never,
      }),
      everywhere,
    );
    expect(spots.size).toBe(0);
  });

  it("puts a visit spot in front of the NPC of a building that has one", () => {
    const spots = buildJobSpots(
      bare({
        buildings: {
          // 3x2; Betty's centre is 32px in, so column 2.
          Market: [building(0, 10)],
          // 3x2; the blacksmith's centre is 29px in, so column 1.
          Workbench: [building(10, 10)],
        } as never,
      }),
      everywhere,
    );
    // The row just below the footprint (y 9..10 → 8).
    expect(spots.get("2,8")).toEqual([{ kind: "visit" }]);
    expect(spots.get("11,8")).toEqual([{ kind: "visit" }]);
    expect(spots.get("1,8")).toBeUndefined();
  });

  it("lists every job a tile is next to", () => {
    const spots = buildJobSpots(
      bare({
        crops: {
          a: { x: 1, y: 0, createdAt: 0 } as never,
          b: { x: -1, y: 0, createdAt: 0 } as never,
        },
      }),
      everywhere,
    );
    expect(spots.get("0,0")).toEqual([
      { kind: "soil", faceLeft: false },
      { kind: "soil", faceLeft: true },
    ]);
  });
});

describe("buildNpcSpots", () => {
  it("finds the tile each building's NPC stands on", () => {
    const npcs = buildNpcSpots(
      bare({
        buildings: {
          // 3x2 at (0,10): Betty in column 2 of the bottom row (y 9).
          Market: [building(0, 10)],
          // 3x3 at (5,5): Neville in column 0 of the bottom row (y 3).
          "Fish Market": [building(5, 5)],
          // No NPC.
          "Water Well": [building(20, 20)],
        } as never,
      }),
    );
    expect(npcs).toEqual([
      { building: "Market", id: "0,10", tile: { x: 2, y: 9 } },
      { building: "Fish Market", id: "5,5", tile: { x: 5, y: 3 } },
    ]);
  });

  it("skips buildings that aren't placed", () => {
    expect(
      buildNpcSpots(
        bare({
          buildings: {
            Market: [{ id: "m", createdAt: 0, readyAt: 0 }],
          } as never,
        }),
      ),
    ).toEqual([]);
  });
});

describe("chooseActivity", () => {
  it("never strikes a fishing pose away from water", () => {
    for (const pose of ["casting", "waiting", "reeling", "caught", "doing"]) {
      expect(FREE_TASKS).not.toContain(pose);
    }
  });

  const soil: JobSpot[] = [{ kind: "soil", faceLeft: false }];

  it("only ever waters at soil, facing it", () => {
    for (const roll of [0, 0.5, 0.99]) {
      expect(
        chooseActivity({ spots: soil, atJob: true, random: () => roll }),
      ).toEqual({ task: "watering", faceLeft: false });
    }
  });

  it("visits an NPC it walked up to", () => {
    expect(
      chooseActivity({
        spots: [{ kind: "visit" }],
        atJob: true,
        random: () => 0,
      }),
    ).toEqual({ task: "visit" });
  });

  it("never waters with nothing beside it", () => {
    for (const roll of [0, 0.3, 0.6, 0.99]) {
      const { task } = chooseActivity({
        spots: undefined,
        atJob: false,
        random: () => roll,
      });
      expect([...FREE_TASKS, "idle"]).toContain(task);
    }
  });

  it("mostly stands when there's nothing beside it", () => {
    const at = (roll: number) =>
      chooseActivity({ spots: undefined, atJob: false, random: () => roll })
        .task;
    expect(at(0.5)).toBe("idle");
    expect(at(0.99)).toBe("idle");
    expect(at(0)).toBe("dance");
  });

  it("doesn't do the same task twice running", () => {
    const both: JobSpot[] = [...soil, { kind: "visit" }];
    expect(
      chooseActivity({
        spots: both,
        atJob: true,
        random: () => 0,
        last: "watering",
      }),
    ).toEqual({ task: "visit" });
    // Nothing else to do here: it stands rather than water again.
    expect(
      chooseActivity({
        spots: soil,
        atJob: true,
        random: () => 0,
        last: "watering",
      }).task,
    ).toBe("idle");
    expect(
      chooseActivity({
        spots: undefined,
        atJob: false,
        random: () => 0,
        last: "dance",
      }).task,
    ).toBe("idle");
  });

  it("usually takes up a job it happens to stand beside", () => {
    expect(
      chooseActivity({ spots: soil, atJob: false, random: () => 0.5 }).task,
    ).toBe("watering");
    expect([...FREE_TASKS, "idle"]).toContain(
      chooseActivity({ spots: soil, atJob: false, random: () => 0.9 }).task,
    );
  });
});
