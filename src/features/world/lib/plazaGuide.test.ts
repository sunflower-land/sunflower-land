import { describe, expect, it } from "vite-plus/test";
import fs from "fs";
import path from "path";
import {
  MAYOR_POST,
  NPC_TALK_DISTANCE,
  TOUR_FOLLOW_GAP,
  createPlazaGrid,
  getNPCBodyRect,
  getPathLength,
  getPlazaTour,
  getPointAlongPath,
  type PlazaGrid,
  type PlazaPoint,
  type PlazaRect,
} from "./plazaGuide";

// Read the real map off disk.
const plazaMap: {
  width: number;
  height: number;
  layers: { name: string; objects?: PlazaRect[] }[];
} = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../../../assets/map/seasonal_plaza.json"),
    "utf-8",
  ),
);

const collisions =
  plazaMap.layers.find((layer) => layer.name === "Collision")?.objects ?? [];

/**
 * Where the plaza's NPCs stand - `PLAZA_BUMPKINS` and the everyday and
 * holiday extras in `PlazaScene.create`. Keep in step with the scene.
 */
const EVERYDAY_NPCS: Record<string, PlazaPoint> = {
  chase: { x: 165, y: 143 },
  peggy: { x: 207, y: 379 },
  "hammerin harry": { x: 640, y: 227 },
  poppy: { x: 815, y: 213 },
  stella: { x: 321, y: 259 },
  blacksmith: { x: 367, y: 120 },
  grimbly: { x: 755, y: 390 },
  grimtooth: { x: 810, y: 380 },
  betty: { x: 534, y: 88 },
  bailey: { x: 728, y: 274 },
  eins: { x: 672, y: 384 },
  "pumpkin' pete": { x: 371, y: 420 },
  bert: { x: 795, y: 118 },
  timmy: { x: 631, y: 98 },
  raven: { x: 307, y: 72 },
  cornwell: { x: 480, y: 140 },
  tywin: { x: 90, y: 70 },
  "new year pete": { x: 832, y: 140 },
};

const HOLIDAY_NPCS: Record<string, PlazaPoint> = {
  "pumpkin' pete": { x: 555, y: 252 },
  tywin: { x: 575, y: 252 },
  cornwell: { x: 640, y: 250 },
  bert: { x: 620, y: 245 },
  timmy: { x: 584, y: 230 },
};

/** The grid the scene builds: map collisions plus every NPC's body. */
const gridWith = (npcs: PlazaPoint[]): PlazaGrid =>
  createPlazaGrid({
    width: plazaMap.width,
    height: plazaMap.height,
    collisions,
    extra: npcs.map(getNPCBodyRect),
  });

const distance = (a: PlazaPoint, b: PlazaPoint) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** How far a point is from the nearest leg of a walk. */
const distanceToPath = (point: PlazaPoint, walk: PlazaPoint[]) =>
  Math.min(
    ...walk.slice(1).map((end, i) => {
      const start = walk[i];
      const leg = distance(start, end);
      const t =
        leg === 0
          ? 0
          : Math.max(
              0,
              Math.min(
                1,
                ((point.x - start.x) * (end.x - start.x) +
                  (point.y - start.y) * (end.y - start.y)) /
                  (leg * leg),
              ),
            );
      return distance(point, {
        x: start.x + (end.x - start.x) * t,
        y: start.y + (end.y - start.y) * t,
      });
    }),
  );

/**
 * Every 2px along the walk, the Bumpkin's feet (the 10x8 box `BaseScene` gives
 * the player's body, 2px to 10px below its position) touch no collision
 * rectangle and no NPC.
 */
const expectClear = (walk: PlazaPoint[], npcs: PlazaPoint[]) => {
  const obstacles = [...collisions, ...npcs.map(getNPCBodyRect)];
  const length = getPathLength(walk);

  for (let walked = 0; walked <= length; walked += 2) {
    const { x, y } = getPointAlongPath(walk, walked);
    const feet = { x: x - 5, y: y + 2, width: 10, height: 8 };

    const hit = obstacles.find(
      (rect) =>
        feet.x < rect.x + rect.width &&
        feet.x + feet.width > rect.x &&
        feet.y < rect.y + rect.height &&
        feet.y + feet.height > rect.y,
    );
    expect(hit).toBeUndefined();
  }
};

describe("getPlazaTour", () => {
  const everydayGrid = gridWith(Object.values(EVERYDAY_NPCS));

  // Someone who has just clicked the Mayor, standing to his left
  const player = { x: MAYOR_POST.x - 30, y: MAYOR_POST.y };

  it.each(Object.entries(EVERYDAY_NPCS))("walks the player to %s", (_, npc) => {
    const tour = getPlazaTour({
      grid: everydayGrid,
      mayor: MAYOR_POST,
      player,
      npc,
    });

    expect(tour).toBeDefined();
    if (!tour) return;

    expectClear(tour.mayor, Object.values(EVERYDAY_NPCS));
    expectClear(tour.player, Object.values(EVERYDAY_NPCS));

    // The Mayor stops in front of the NPC, not on top of them, and the
    // player a step behind him is still close enough to talk to them
    const end = tour.player[tour.player.length - 1];
    const mayorEnd = tour.mayor[tour.mayor.length - 1];
    expect(distance(mayorEnd, npc)).toBeGreaterThanOrEqual(20);
    expect(distance(end, npc)).toBeLessThanOrEqual(NPC_TALK_DISTANCE);
    expect(distance(end, npc)).toBeGreaterThanOrEqual(20);
  });

  it.each(Object.entries(HOLIDAY_NPCS))(
    "walks the player to %s on a holiday",
    (_, npc) => {
      const npcs = Object.values({ ...EVERYDAY_NPCS, ...HOLIDAY_NPCS });
      const grid = gridWith(npcs);
      const tour = getPlazaTour({ grid, mayor: MAYOR_POST, player, npc });

      expect(tour).toBeDefined();
      if (!tour) return;

      expectClear(tour.mayor, npcs);
      expectClear(tour.player, npcs);
      const end = tour.player[tour.player.length - 1];
      expect(distance(end, npc)).toBeLessThanOrEqual(NPC_TALK_DISTANCE);
    },
  );

  it("has the player walk the Mayor's own route, behind him", () => {
    // The player starts nearer Raven than the Mayor does, so their own
    // shortest way would put them in front of him
    const ahead = { x: MAYOR_POST.x - 20, y: MAYOR_POST.y - 60 };
    const tour = getPlazaTour({
      grid: everydayGrid,
      mayor: MAYOR_POST,
      player: ahead,
      npc: EVERYDAY_NPCS.raven,
    });

    expect(tour).toBeDefined();
    if (!tour) return;

    // Over to where he set off, then along his line the rest of the way
    expect(getPointAlongPath(tour.player, tour.leadIn)).toEqual(MAYOR_POST);

    const length = getPathLength(tour.player);
    for (let walked = tour.leadIn; walked <= length; walked += 2) {
      const point = getPointAlongPath(tour.player, walked);
      expect(distanceToPath(point, tour.mayor)).toBeLessThan(0.01);
    }
  });

  it("stops the player a step behind the Mayor", () => {
    const tour = getPlazaTour({
      grid: everydayGrid,
      mayor: MAYOR_POST,
      player,
      npc: EVERYDAY_NPCS.raven,
    });

    expect(tour).toBeDefined();
    if (!tour) return;

    // 26px short of where he stops, along the same route
    expect(tour.leadIn + getPathLength(tour.mayor)).toBeCloseTo(
      getPathLength(tour.player) + TOUR_FOLLOW_GAP,
    );
  });

  it("finds no tour to somewhere walled off", () => {
    // The middle of the water at the bottom of the map
    const tour = getPlazaTour({
      grid: everydayGrid,
      mayor: MAYOR_POST,
      player,
      npc: { x: 120, y: 500 },
    });

    expect(tour).toBeUndefined();
  });
});

describe("getPointAlongPath", () => {
  const walk = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 20 },
  ];

  it("measures the walk end to end", () => {
    expect(getPathLength(walk)).toBe(30);
  });

  it("finds a point part way along a leg", () => {
    expect(getPointAlongPath(walk, 15)).toEqual({ x: 10, y: 5 });
  });

  it("stays at the start before it and at the end after it", () => {
    expect(getPointAlongPath(walk, -5)).toEqual({ x: 0, y: 0 });
    expect(getPointAlongPath(walk, 99)).toEqual({ x: 10, y: 20 });
  });
});
