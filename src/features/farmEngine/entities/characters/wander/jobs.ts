import type { GameState } from "features/game/types/game";
import {
  BUILDINGS_DIMENSIONS,
  type BuildingName,
} from "features/game/types/buildings";
import {
  RESOURCE_DIMENSIONS,
  type ResourceName,
} from "features/game/types/resources";
import type { ANIMATION } from "features/world/lib/animations";
import { tileKey, type Tile } from "./walkGrid";

type Animation = keyof typeof ANIMATION;

/** What a farm hand can work on from a tile. */
export type JobKind = "tree" | "soil" | "rock" | "building" | "visit";

export const JOB_KINDS: JobKind[] = [
  "tree",
  "soil",
  "rock",
  "building",
  "visit",
];

/**
 * A job reachable from a tile. `faceLeft` says which way to turn to face
 * the work; a visit stands below the NPC, so it has no side.
 */
export type JobSpot = { kind: JobKind; faceLeft?: boolean };

/** Tasks a job can show. */
const JOB_TASKS: Record<Exclude<JobKind, "visit">, Animation[]> = {
  tree: ["axe"],
  soil: ["watering", "dig"],
  rock: ["mining"],
  building: ["hammering"],
};

/**
 * Tasks that need nothing beside the farm hand. Not "waiting", "casting" or
 * "reeling": those hold a fishing rod, which needs water.
 */
export const FREE_TASKS: Animation[] = ["dance"];

/** With nothing to work on, a farm hand does a free task this often; else it stands. */
const FREE_TASK_CHANCE = 1 / 3;

/** Chance a farm hand takes up a job it happens to be standing beside. */
const JOB_TASK_CHANCE = 0.8;

/**
 * Which tile column (from the building's left edge) a building's NPC stands
 * in, from the NPC's centre in BuildingRenderer's layout: Betty at the
 * Market, the blacksmith at the Workbench, the cooks and Neville.
 */
export const NPC_COLUMN: Partial<Record<BuildingName, number>> = {
  Market: 2, // right 8, 16 wide in 48 → centre 32px
  Workbench: 1, // right 12, 14 wide in 48 → centre 29px
  "Fire Pit": 1, // left 11, 14 wide → centre 18px
  Kitchen: 2, // right 14, 15 wide in 64 → centre 42.5px
  Bakery: 2, // left 29, 22 wide → centre 40px
  Deli: 3, // right 1, 15 wide in 64 → centre 55.5px
  "Smoothie Shack": 1, // right 17, 14 wide in 48 → centre 24px
  "Fish Market": 0, // left -4, 16 wide → centre 4px
};

type Footprint = { x: number; y: number; width: number; height: number };

const nodes = (
  items: Record<string, { x?: number; y?: number; name?: string }> = {},
  fallback: ResourceName,
): Footprint[] =>
  Object.values(items)
    .filter((item) => item.x !== undefined && item.y !== undefined)
    .map((item) => ({
      x: item.x!,
      y: item.y!,
      ...(RESOURCE_DIMENSIONS[item.name as ResourceName] ??
        RESOURCE_DIMENSIONS[fallback]),
    }));

/**
 * Every walkable tile a farm hand can work from, and what it can do there.
 * Work happens from the left or right of a node (sprites only face sideways);
 * a visit happens on the tile just below a building's NPC.
 */
export function buildJobSpots(
  state: GameState,
  walkable: ReadonlySet<string>,
): Map<string, JobSpot[]> {
  const spots = new Map<string, JobSpot[]>();
  const add = (x: number, y: number, spot: JobSpot) => {
    const key = tileKey({ x, y });
    if (!walkable.has(key)) return;
    spots.set(key, [...(spots.get(key) ?? []), spot]);
  };
  const sides = (kind: JobKind, { x, y, width, height }: Footprint) => {
    for (let row = 0; row < height; row++) {
      add(x - 1, y - row, { kind, faceLeft: false });
      add(x + width, y - row, { kind, faceLeft: true });
    }
  };

  nodes(state.trees, "Tree").forEach((node) => sides("tree", node));
  [
    ...nodes(state.crops, "Crop Plot"),
    ...nodes(state.fruitPatches, "Fruit Patch"),
    ...nodes(state.flowers?.flowerBeds, "Flower Bed"),
  ].forEach((node) => sides("soil", node));
  [
    ...nodes(state.stones, "Stone Rock"),
    ...nodes(state.iron, "Iron Rock"),
    ...nodes(state.gold, "Gold Rock"),
    ...nodes(state.crimstones, "Crimstone Rock"),
  ].forEach((node) => sides("rock", node));

  Object.entries(state.buildings ?? {}).forEach(([name, placed]) => {
    const dimensions = BUILDINGS_DIMENSIONS[name as BuildingName];
    if (!dimensions) return;
    const column = NPC_COLUMN[name as BuildingName];
    (placed ?? []).forEach((building) => {
      if (!building.coordinates) return;
      const { x, y } = building.coordinates;
      sides("building", { x, y, ...dimensions });
      if (column !== undefined) {
        add(x + column, y - dimensions.height, { kind: "visit" });
      }
    });
  });

  return spots;
}

/** A building NPC a passing farm hand can wave at. */
export type NpcSpot = { building: BuildingName; id: string; tile: Tile };

/** Where each placed building's NPC stands: its column, on the bottom row. */
export function buildNpcSpots(state: GameState): NpcSpot[] {
  return Object.entries(state.buildings ?? {}).flatMap(([name, placed]) => {
    const building = name as BuildingName;
    const column = NPC_COLUMN[building];
    const dimensions = BUILDINGS_DIMENSIONS[building];
    if (column === undefined || !dimensions) return [];
    return (placed ?? []).flatMap((item) =>
      item.coordinates
        ? [
            {
              building,
              id: item.id,
              tile: {
                x: item.coordinates.x + column,
                y: item.coordinates.y - dimensions.height + 1,
              },
            },
          ]
        : [],
    );
  });
}

const pick = <T>(list: T[], random: () => number) =>
  list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * What a farm hand does where it stands. One that walked to a job always
 * does it; one that just happens to be beside a job usually does, except
 * hammering: on a busy farm nearly every tile is beside a building, so it
 * only hammers when it went there to. Otherwise it mostly stands, now and
 * then doing a task that needs nothing nearby.
 */
export function chooseActivity({
  spots,
  atJob,
  random,
  last,
}: {
  spots: readonly JobSpot[] | undefined;
  atJob: boolean;
  random: () => number;
  /** The task it did last: never the same one twice running. */
  last?: string;
}): { task: Animation | "visit" | "idle"; faceLeft?: boolean } {
  const options = atJob
    ? (spots ?? [])
    : (spots ?? []).filter((spot) => spot.kind !== "building");
  const jobs = options
    .flatMap((spot): { task: Animation | "visit"; faceLeft?: boolean }[] =>
      spot.kind === "visit"
        ? [{ task: "visit" }]
        : JOB_TASKS[spot.kind].map((task) => ({
            task,
            faceLeft: spot.faceLeft,
          })),
    )
    .filter((job) => job.task !== last);
  if (jobs.length && (atJob || random() < JOB_TASK_CHANCE)) {
    return pick(jobs, random);
  }
  // Came for a job it has just done: stand instead of repeating it.
  if (atJob) return { task: "idle" };
  const free = FREE_TASKS.filter((task) => task !== last);
  const roll = random();
  if (!free.length || roll >= FREE_TASK_CHANCE) return { task: "idle" };
  return { task: pick(free, () => roll / FREE_TASK_CHANCE) };
}
