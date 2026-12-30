import type { GameState } from "features/game/types/game";
import { detectCollision } from "features/game/expansion/placeable/lib/collisionDetection";
import { EXPANSION_ORIGINS } from "features/game/expansion/lib/constants";
import {
  buildJobSpots,
  buildNpcSpots,
  type JobSpot,
  type NpcSpot,
} from "./jobs";

export type Tile = { x: number; y: number };

export const tileKey = (tile: Tile) => `${tile.x},${tile.y}`;

export const tileFromKey = (key: string): Tile => {
  const [x, y] = key.split(",").map(Number);
  return { x, y };
};

/**
 * The tile just below a building (top-left tile `at`), under the column
 * nearest world x `worldX`: where a figure standing in the row in front of
 * the home building steps off from.
 */
export function tileInFrontOf(
  at: Tile,
  dimensions: { width: number; height: number },
  worldX: number,
): Tile {
  const column = Math.round(worldX / 16);
  return {
    x: Math.min(Math.max(column, at.x), at.x + dimensions.width - 1),
    y: at.y - dimensions.height,
  };
}

/**
 * The tile a figure at a rest spot off the grid (`rest`, a world point)
 * first steps onto: `home` when it's free, or else the free walkable tile
 * beside it nearest the rest spot. Undefined when all of them are blocked or `taken`.
 */
export function setOutTile({
  home,
  rest,
  walkable,
  taken,
}: {
  home: Tile;
  rest: { x: number; y: number };
  walkable: ReadonlySet<string>;
  taken: ReadonlySet<string>;
}): Tile | undefined {
  const distance = (tile: Tile) =>
    (tile.x * 16 - rest.x) ** 2 + (-tile.y * 16 - rest.y) ** 2;
  const around: Tile[] = [];
  // Not the row below `home`: a step there would cross the tiles in front.
  for (let dy = 0; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      around.push({ x: home.x + dx, y: home.y + dy });
    }
  }
  const free = (tile: Tile) =>
    walkable.has(tileKey(tile)) && !taken.has(tileKey(tile));
  // Straight down from the slot where it can: a side tile can be nearer a
  // slot at the house's edge, but it would slide out past the house.
  if (free(home)) return home;
  return around.filter(free).sort((a, b) => distance(a) - distance(b))[0];
}

export type WalkGrid = {
  walkable: ReadonlySet<string>;
  /** Dirt Path tiles: walkable, and cheaper to route along. */
  paths: ReadonlySet<string>;
  /** Walkable tiles beside something to work on, and what. */
  jobs: ReadonlyMap<string, JobSpot[]>;
  /** Building NPCs a passing farm hand waves at. */
  npcs: readonly NpcSpot[];
};

/** Every tile of the first `expansionCount` expansions. */
export function landTiles(expansionCount: number): Tile[] {
  const seen = new Set<string>();
  const tiles: Tile[] = [];
  for (let i = 0; i < expansionCount; i++) {
    const origin = EXPANSION_ORIGINS[i];
    if (!origin) continue;
    for (let x = origin.x - 3; x <= origin.x + 2; x++) {
      for (let y = origin.y - 2; y <= origin.y + 3; y++) {
        const tile = { x, y };
        const key = tileKey(tile);
        if (seen.has(key)) continue;
        seen.add(key);
        tiles.push(tile);
      }
    }
  }
  return tiles;
}

/**
 * Which land tiles a farm hand may stand on: anywhere a 1x1 farm hand could
 * be placed, except that Dirt Paths and other farm hands don't block, and
 * the player's Bumpkin always does.
 */
export type WalkGridOptions = {
  /** The main Bumpkin wanders too, so its placed tile is open like a farm hand's. */
  bumpkinWanders?: boolean;
};

export function buildWalkGrid(
  state: GameState,
  options: WalkGridOptions = {},
): WalkGrid {
  const builder = walkGridBuilder(state, options);
  let result = builder.next();
  while (!result.done) result = builder.next();
  return result.value;
}

/**
 * `buildWalkGrid`, one land tile at a time: it pauses after each tile so a
 * caller can spread a big farm over several frames.
 */
export function* walkGridBuilder(
  state: GameState,
  { bumpkinWanders = false }: WalkGridOptions = {},
): Generator<void, WalkGrid, void> {
  const { "Dirt Path": dirtPaths = [], ...collectibles } = state.collectibles;
  const cleared: GameState = {
    ...state,
    collectibles,
    farmHands: { ...state.farmHands, bumpkins: {} },
    ...(bumpkinWanders
      ? { bumpkin: { ...state.bumpkin, coordinates: undefined } }
      : {}),
  };

  const expansions = state.inventory["Basic Land"]?.toNumber() ?? 3;
  const walkable = new Set<string>();
  for (const tile of landTiles(expansions)) {
    const blocked = detectCollision({
      state: cleared,
      position: { ...tile, width: 1, height: 1 },
      location: "farm",
      name: "FarmHand",
    });
    if (!blocked) walkable.add(tileKey(tile));
    yield;
  }

  const { coordinates, location } = state.bumpkin;
  if (!bumpkinWanders && coordinates && (location ?? "farm") === "farm") {
    walkable.delete(tileKey(coordinates));
  }

  const paths = new Set<string>();
  for (const path of dirtPaths) {
    if (!path.coordinates) continue;
    const key = tileKey(path.coordinates);
    if (walkable.has(key)) paths.add(key);
  }

  return {
    walkable,
    paths,
    jobs: buildJobSpots(state, walkable),
    npcs: buildNpcSpots(state),
  };
}

/**
 * What can change the walkable tiles outside landscaping: wild mushrooms
 * and airdrops appearing, and new land. Rebuild the grid when this changes.
 */
export function walkGridKey(state: GameState): string {
  const land = state.inventory["Basic Land"]?.toNumber() ?? 3;
  const mushrooms = Object.values(state.mushrooms?.mushrooms ?? {})
    .map((mushroom) => `${mushroom.x},${mushroom.y}`)
    .sort();
  const airdrops = (state.airdrops ?? [])
    .filter((airdrop) => airdrop.coordinates)
    .map((airdrop) => tileKey(airdrop.coordinates!))
    .sort();
  return `${land}|${mushrooms.join(";")}|${airdrops.join(";")}`;
}

/**
 * Whether a game event moved, placed or removed something on the farm, so
 * the walk grid is out of date. Hold-to-move does this outside landscaping,
 * and so does re-applying a saved layout after ascending.
 */
export function movesPlacement(type: string): boolean {
  return type === "LAYOUT_APPLIED" || /\.(moved|placed|removed)$/.test(type);
}
