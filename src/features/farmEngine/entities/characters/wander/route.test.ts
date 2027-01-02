import { describe, expect, it } from "vite-plus/test";
import { chooseDestination, findRoute, stepIsFree } from "./route";
import type { JobSpot } from "./jobs";
import type { WalkGrid } from "./walkGrid";

const grid = (
  walkable: string[],
  paths: string[] = [],
  jobs: string[] = [],
): WalkGrid => ({
  walkable: new Set([...walkable, ...paths, ...jobs]),
  paths: new Set(paths),
  jobs: new Map(jobs.map((key) => [key, [{ kind: "soil", faceLeft: true }]])),
  npcs: [],
});

const rowKeys = (y: number, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${from + i},${y}`);

const chebyshev = (key: string, x: number, y: number) => {
  const [kx, ky] = key.split(",").map(Number);
  return Math.max(Math.abs(kx - x), Math.abs(ky - y));
};

describe("findRoute", () => {
  it("walks a straight line, excluding the start", () => {
    const row = grid(rowKeys(0, 0, 3));
    expect(findRoute(row, { x: 0, y: 0 }, { x: 3, y: 0 })).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ]);
  });

  it("goes around a blocked tile", () => {
    const open = [0, 1, 2]
      .flatMap((y) => rowKeys(y, 0, 2))
      .filter((key) => key !== "1,0");
    const route = findRoute(grid(open), { x: 0, y: 0 }, { x: 2, y: 0 });
    expect(route).toHaveLength(4);
    expect(route).not.toContainEqual({ x: 1, y: 0 });
  });

  it("stays on a path rather than cutting over grass", () => {
    // Grass on y=0 and y=2, paths on y=1. (0,1)→(6,1) along the path
    // costs 6 × 1 = 6.
    const g = grid(
      [...rowKeys(0, 0, 6), ...rowKeys(2, 0, 6)],
      rowKeys(1, 0, 6),
    );
    expect(findRoute(g, { x: 0, y: 1 }, { x: 6, y: 1 })).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
      { x: 5, y: 1 },
      { x: 6, y: 1 },
    ]);
  });

  it("detours onto a path when it is cheaper", () => {
    // Grass on y=0, paths on y=1. (0,0)→(6,0):
    // straight over grass = 6 steps × 4 = 24
    // down onto the path 1 + along 6 × 1 + up onto grass 4 = 11
    const g = grid(rowKeys(0, 0, 6), rowKeys(1, 0, 6));
    expect(findRoute(g, { x: 0, y: 0 }, { x: 6, y: 0 })).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
      { x: 5, y: 1 },
      { x: 6, y: 1 },
      { x: 6, y: 0 },
    ]);
  });

  it("returns undefined when the goal is not walkable", () => {
    expect(
      findRoute(grid(rowKeys(0, 0, 3)), { x: 0, y: 0 }, { x: 5, y: 0 }),
    ).toBeUndefined();
  });

  it("returns undefined when walled off", () => {
    const g = grid(["0,0", "1,0", "3,0", "4,0"]);
    expect(findRoute(g, { x: 0, y: 0 }, { x: 4, y: 0 })).toBeUndefined();
  });

  it("returns undefined past the cost cap", () => {
    // 49 grass steps × 4 = 196 > 160
    const g = grid(rowKeys(0, 0, 49));
    expect(findRoute(g, { x: 0, y: 0 }, { x: 49, y: 0 })).toBeUndefined();
  });

  it("returns [] when already there", () => {
    expect(findRoute(grid(["0,0"]), { x: 0, y: 0 }, { x: 0, y: 0 })).toEqual(
      [],
    );
  });
});

describe("chooseDestination", () => {
  const home = { x: 0, y: 0 };
  // Grass everywhere within 20, one path row at y=10 (in path reach, out
  // of roam radius).
  const wide = grid(
    Array.from({ length: 41 }, (_, i) => rowKeys(i - 20, -20, 20)).flat(),
    rowKeys(10, -5, 5),
  );

  it("picks a path tile within reach when the roll says path", () => {
    const pick = chooseDestination({
      grid: wide,
      home,
      current: home,
      taken: new Set(),
      random: () => 0,
    });
    expect(pick).toBeDefined();
    const key = `${pick!.x},${pick!.y}`;
    expect(wide.paths.has(key)).toBe(true);
    expect(chebyshev(key, 0, 0)).toBeLessThanOrEqual(14);
  });

  it("falls back to any tile within 7 when the roll says grass", () => {
    for (const roll of [0.8, 0.9, 0.99]) {
      const pick = chooseDestination({
        grid: wide,
        home,
        current: home,
        taken: new Set(),
        random: () => roll,
      });
      expect(chebyshev(`${pick!.x},${pick!.y}`, 0, 0)).toBeLessThanOrEqual(7);
    }
  });

  it("heads at least 3 tiles from where it stands when it can", () => {
    const rolls = [0, 0.2, 0.5, 0.74, 0.8, 0.9, 0.99];
    for (const current of [home, { x: 0, y: 10 }]) {
      for (const roll of rolls) {
        const pick = chooseDestination({
          grid: wide,
          home,
          current,
          taken: new Set(),
          random: () => roll,
        });
        expect(
          chebyshev(`${pick!.x},${pick!.y}`, current.x, current.y),
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("settles for a nearer tile when nothing 3 away is free", () => {
    // Six tiles, none of them 3 from the corner.
    const block = grid(rowKeys(0, 0, 2).concat(rowKeys(1, 0, 2)));
    const pick = chooseDestination({
      grid: block,
      home,
      current: home,
      taken: new Set(),
      random: () => 0.9,
    });
    expect(pick).toBeDefined();
    expect(chebyshev(`${pick!.x},${pick!.y}`, 0, 0)).toBeLessThanOrEqual(2);
  });

  it("stays put in a pocket of fewer than 6 tiles", () => {
    const pocket = grid(rowKeys(0, 0, 4));
    for (const roll of [0, 0.5, 0.99]) {
      expect(
        chooseDestination({
          grid: pocket,
          home,
          current: home,
          taken: new Set(),
          random: () => roll,
        }),
      ).toBeUndefined();
    }
  });

  it("doesn't head back to its last job spot through the path or grass rolls", () => {
    // The only job spot is also the only path tile.
    const pathJob = grid(rowKeys(0, -6, 6), ["3,0"], ["3,0"]);
    for (const roll of [0, 0.5, 0.99]) {
      const pick = chooseDestination({
        grid: pathJob,
        home,
        current: home,
        taken: new Set(),
        random: () => roll,
        lastJob: "3,0",
      });
      expect(pick).not.toEqual({ x: 3, y: 0 });
    }
  });

  it("doesn't head back to the job spot it just worked", () => {
    const twoJobs = grid(rowKeys(0, -6, 6), [], ["5,0", "-5,0"]);
    const pick = chooseDestination({
      grid: twoJobs,
      home,
      current: home,
      taken: new Set(),
      random: () => 0,
      lastJob: "5,0",
    });
    expect(pick).toEqual({ x: -5, y: 0 });
  });

  it("heads for a job spot when the roll says job", () => {
    const withJobs = grid(
      Array.from({ length: 41 }, (_, i) => rowKeys(i - 20, -20, 20)).flat(),
      rowKeys(10, -5, 5),
      ["5,0", "-4,6"],
    );
    for (const roll of [0, 0.1, 0.3]) {
      const pick = chooseDestination({
        grid: withJobs,
        home,
        current: home,
        taken: new Set(),
        random: () => roll,
      });
      expect(withJobs.jobs.has(`${pick!.x},${pick!.y}`)).toBe(true);
    }
  });

  it("spreads job walks evenly across kinds of job, not spots", () => {
    // One soil spot against twenty visit spots.
    const visitSpots = rowKeys(-6, -10, 9);
    const mixed: WalkGrid = {
      walkable: wide.walkable,
      paths: new Set(),
      jobs: new Map<string, JobSpot[]>([
        ["6,6", [{ kind: "soil", faceLeft: true }]],
        ...visitSpots.map((key): [string, JobSpot[]] => [
          key,
          [{ kind: "visit", faceLeft: true }],
        ]),
      ]),
      npcs: [],
    };
    // Kinds in order soil, visit: 0.1 lands in the first half.
    const pick = chooseDestination({
      grid: mixed,
      home,
      current: home,
      taken: new Set(),
      random: () => 0.1,
    });
    expect(pick).toEqual({ x: 6, y: 6 });
  });

  it("doesn't walk to a job whose only task it has just done", () => {
    const soil = "6,6";
    const visit = "-6,6";
    const both: WalkGrid = {
      walkable: wide.walkable,
      paths: new Set(),
      jobs: new Map<string, JobSpot[]>([
        [soil, [{ kind: "soil", faceLeft: true }]],
        [visit, [{ kind: "visit" }]],
      ]),
      npcs: [],
    };
    const pick = (lastTask: string | undefined, roll: number) => {
      const tile = chooseDestination({
        grid: both,
        home,
        current: home,
        taken: new Set(),
        random: () => roll,
        lastTask,
      });
      return `${tile!.x},${tile!.y}`;
    };
    // Any roll under 1/3 heads for a job.
    for (const roll of [0, 0.1, 0.3]) {
      expect(pick("watering", roll)).toBe(visit);
      expect(pick("visit", roll)).toBe(soil);
      expect(pick("dance", roll)).toBe(soil);
    }
  });

  it("still considers a kind of job that's only close by", () => {
    // The visit is 2 tiles away, nearer than a walk usually aims for.
    const near: WalkGrid = {
      walkable: wide.walkable,
      paths: new Set(),
      jobs: new Map<string, JobSpot[]>([
        ["6,6", [{ kind: "soil", faceLeft: true }]],
        ["2,0", [{ kind: "visit" }]],
      ]),
      npcs: [],
    };
    const pick = chooseDestination({
      grid: near,
      home,
      current: home,
      taken: new Set(),
      random: () => 0,
      lastTask: "watering",
    });
    expect(pick).toEqual({ x: 2, y: 0 });
  });

  it("only picks tiles it can walk to", () => {
    // Two islands of grass; the job and every far tile are on the other one.
    const split = grid(
      rowKeys(0, 0, 5).concat(rowKeys(0, 10, 15)),
      [],
      ["15,0"],
    );
    for (const roll of [0, 0.5, 0.99]) {
      const pick = chooseDestination({
        grid: split,
        home,
        current: home,
        taken: new Set(),
        random: () => roll,
      });
      expect(pick!.x).toBeLessThanOrEqual(5);
    }
  });

  it("skips the job roll when every job spot is taken", () => {
    const withJobs = grid(rowKeys(0, -5, 5), [], ["5,0"]);
    const pick = chooseDestination({
      grid: withJobs,
      home,
      current: home,
      taken: new Set(["5,0"]),
      random: () => 0,
    });
    expect(pick).toBeDefined();
    expect(pick).not.toEqual({ x: 5, y: 0 });
  });

  it("falls back to grass when no path is in reach", () => {
    const farPath = grid(rowKeys(0, -3, 3), ["30,30"]);
    const pick = chooseDestination({
      grid: farPath,
      home,
      current: home,
      taken: new Set(),
      random: () => 0,
    });
    expect(pick).toBeDefined();
    expect(pick!.y).toBe(0);
  });

  it("never returns the current tile or a taken tile", () => {
    const block = grid(rowKeys(0, 0, 2).concat(rowKeys(1, 0, 2)));
    for (const roll of [0, 0.3, 0.5, 0.8, 0.99]) {
      expect(
        chooseDestination({
          grid: block,
          home,
          current: { x: 0, y: 0 },
          taken: new Set(["1,0", "2,0", "0,1", "1,1"]),
          random: () => roll,
        }),
      ).toEqual({ x: 2, y: 1 });
    }
  });

  describe("keeping clear of the other farm hands", () => {
    const at = (...xs: number[]) => xs.map((x) => ({ x, y: 10 }));
    const keys = (tiles: { x: number; y: number }[]) =>
      new Set(tiles.map((tile) => `${tile.x},${tile.y}`));

    it("heads for a tile 3 or more from all of them", () => {
      // Path row x -5..5: only x=0 is 3 from both (-3 and 3).
      const others = at(-3, 3);
      for (const roll of [0, 0.3, 0.74]) {
        expect(
          chooseDestination({
            grid: wide,
            home,
            current: home,
            taken: keys(others),
            others,
            random: () => roll,
          }),
        ).toEqual({ x: 0, y: 10 });
      }
    });

    it("settles for a tile that isn't beside one", () => {
      // Others at -4, 0 and 4: nothing on the row is 3 from all of them,
      // and only x=-2 and x=2 aren't right beside one.
      const others = at(-4, 0, 4);
      for (const roll of [0, 0.3, 0.74]) {
        const pick = chooseDestination({
          grid: wide,
          home,
          current: home,
          taken: keys(others),
          others,
          random: () => roll,
        });
        expect(pick!.y).toBe(10);
        expect(Math.abs(pick!.x)).toBe(2);
      }
    });

    it("leaves a full path for the grass", () => {
      // Others at -4, -1, 2 and 5: every free path tile is beside one.
      const others = at(-4, -1, 2, 5);
      for (const roll of [0, 0.3, 0.74]) {
        const pick = chooseDestination({
          grid: wide,
          home,
          current: home,
          taken: keys(others),
          others,
          random: () => roll,
        });
        expect(wide.paths.has(`${pick!.x},${pick!.y}`)).toBe(false);
        expect(chebyshev(`${pick!.x},${pick!.y}`, 0, 0)).toBeLessThanOrEqual(7);
      }
    });

    it("keeps clear on the grass too", () => {
      // One row of grass, x -7..7, with the others at -6 and 6. At least 3
      // from where it stands and from both of them leaves x=-3 and x=3.
      const row = grid(rowKeys(0, -7, 7));
      const others = [
        { x: -6, y: 0 },
        { x: 6, y: 0 },
      ];
      for (const roll of [0.76, 0.8, 0.9, 0.99]) {
        const pick = chooseDestination({
          grid: row,
          home,
          current: home,
          taken: keys(others),
          others,
          random: () => roll,
        });
        expect(pick!.y).toBe(0);
        expect(Math.abs(pick!.x)).toBe(3);
      }
    });

    it("stands beside one when there is nowhere else", () => {
      // Six tiles, every one of them beside (1,1).
      const block = grid(rowKeys(0, 0, 2).concat(rowKeys(1, 0, 2)));
      const others = [{ x: 1, y: 1 }];
      expect(
        chooseDestination({
          grid: block,
          home,
          current: home,
          taken: keys(others),
          others,
          random: () => 0.9,
        }),
      ).toBeDefined();
    });
  });

  it("returns undefined when nothing is eligible", () => {
    expect(
      chooseDestination({
        grid: grid(rowKeys(0, 0, 2).concat(rowKeys(1, 0, 2))),
        home,
        current: { x: 0, y: 0 },
        taken: new Set(["1,0", "2,0", "0,1", "1,1", "2,1"]),
        random: () => 0.5,
      }),
    ).toBeUndefined();
  });
});

describe("stepIsFree", () => {
  const to = { x: 2, y: 2 };

  it("is free when nobody stands on or is stepping into the tile", () => {
    expect(stepIsFree(to, [{ tile: { x: 2, y: 3 } }])).toBe(true);
  });

  it("is taken when another farm hand stands there", () => {
    expect(stepIsFree(to, [{ tile: { x: 2, y: 2 } }])).toBe(false);
  });

  it("is taken when another farm hand is stepping into it", () => {
    // Crossing paths: one walking (0,2)->(4,2), the other (2,0)->(2,4).
    expect(stepIsFree(to, [{ tile: { x: 2, y: 1 }, stepping: "2,2" }])).toBe(
      false,
    );
  });
});
