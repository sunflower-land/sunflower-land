import { hasNewTask, JOB_KINDS } from "./jobs";
import { tileFromKey, tileKey, type Tile, type WalkGrid } from "./walkGrid";

/** Cost of stepping onto a Dirt Path tile. */
export const PATH_STEP_COST = 1;
/** Cost of stepping onto any other walkable tile. */
export const GRASS_STEP_COST = 4;
/** Routes dearer than this aren't worth the walk. */
export const MAX_ROUTE_COST = 160;
/** How far from its placed tile a farm hand roams over grass. */
export const ROAM_RADIUS = 7;
/** How far from its placed tile a farm hand will go to reach a path. */
export const PATH_REACH = 14;
/** Chance a new destination is a path tile, when one is in reach. */
export const PATH_GOAL_CHANCE = 0.75;
/** A walk aims at least this many tiles away, when such a tile is free. */
export const MIN_WALK = 3;
/** Chance a new destination is a job spot (beside a crop, NPC...), when one is free. */
export const JOB_GOAL_CHANCE = 1 / 3;
/**
 * A walk ends at least this many tiles from every other farm hand, when
 * such a tile is free: out of greeting range, so they don't bunch up.
 */
export const PERSONAL_SPACE = 3;
/**
 * A farm hand that can reach fewer tiles than this stays put: pacing a
 * two-tile pocket back and forth looks stuck.
 */
export const MIN_ROAM_TILES = 6;

const STEPS: Tile[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * The cheapest 4-way route from `from` to `to`, excluding `from`. A step
 * costs whatever the tile stepped onto costs. Undefined when there is no
 * route, or none within `maxCost`.
 */
/**
 * Cheapest-first search from `from`, up to `maxCost`, stopping early at
 * `goal` if one is given. `done` holds every tile settled.
 */
function explore(grid: WalkGrid, from: Tile, maxCost: number, goal?: string) {
  const cost = new Map<string, number>([[tileKey(from), 0]]);
  const previous = new Map<string, Tile>();
  const done = new Set<string>();
  // Kept sorted by cost; equal costs stay in insertion order.
  const frontier: { tile: Tile; cost: number }[] = [{ tile: from, cost: 0 }];

  while (frontier.length) {
    const { tile, cost: here } = frontier.shift()!;
    const key = tileKey(tile);
    if (done.has(key)) continue;
    done.add(key);
    if (key === goal) break;

    for (const step of STEPS) {
      const next = { x: tile.x + step.x, y: tile.y + step.y };
      const nextKey = tileKey(next);
      if (!grid.walkable.has(nextKey) || done.has(nextKey)) continue;
      const total =
        here + (grid.paths.has(nextKey) ? PATH_STEP_COST : GRASS_STEP_COST);
      if (total > maxCost || total >= (cost.get(nextKey) ?? Infinity)) continue;
      cost.set(nextKey, total);
      previous.set(nextKey, tile);
      const at = frontier.findIndex((entry) => entry.cost > total);
      frontier.splice(at === -1 ? frontier.length : at, 0, {
        tile: next,
        cost: total,
      });
    }
  }

  return { done, previous };
}

export function findRoute(
  grid: WalkGrid,
  from: Tile,
  to: Tile,
  maxCost = MAX_ROUTE_COST,
): Tile[] | undefined {
  const goal = tileKey(to);
  if (!grid.walkable.has(goal)) return undefined;

  const start = tileKey(from);
  const { done, previous } = explore(grid, from, maxCost, goal);
  if (!done.has(goal)) return undefined;

  const route: Tile[] = [];
  let tile: Tile | undefined = to;
  while (tile && tileKey(tile) !== start) {
    route.unshift(tile);
    tile = previous.get(tileKey(tile));
  }
  return route;
}

/** Every tile `findRoute` could reach from `from` (including `from`). */
export function reachableFrom(
  grid: WalkGrid,
  from: Tile,
  maxCost = MAX_ROUTE_COST,
): Set<string> {
  return explore(grid, from, maxCost).done;
}

const within = (tile: Tile, centre: Tile, range: number) =>
  Math.max(Math.abs(tile.x - centre.x), Math.abs(tile.y - centre.y)) <= range;

/**
 * Where a farm hand heads next: sometimes a job spot within reach of home,
 * usually a path tile within reach, otherwise any walkable tile near home.
 * Never its own tile or one another farm hand holds or is heading to.
 * Keeps PERSONAL_SPACE from the `others`, or at least a tile between, and
 * gives up a job or a path for the grass rather than stand beside one.
 * Prefers tiles at least MIN_WALK away, so a walk goes somewhere; settles
 * for nearer ones when nothing far is free.
 */
export function chooseDestination({
  grid,
  home,
  current,
  taken,
  others = [],
  random,
  lastJob,
  lastTask,
}: {
  grid: WalkGrid;
  home: Tile;
  current: Tile;
  taken: ReadonlySet<string>;
  /** Where each other farm hand stands, or is walking to. */
  others?: readonly Tile[];
  random: () => number;
  /** The job spot it last walked to, so it doesn't go straight back. */
  lastJob?: string;
  /** The task it did last: it won't repeat it, so it doesn't walk to one. */
  lastTask?: string;
}): Tile | undefined {
  const currentKey = tileKey(current);
  // Only tiles it can actually walk to.
  const reachable = reachableFrom(grid, current);
  if (reachable.size < MIN_ROAM_TILES) return undefined;
  const eligible = (keys: Iterable<string>, range: number) =>
    [...keys]
      .filter(
        (key) =>
          key !== currentKey &&
          key !== lastJob &&
          !taken.has(key) &&
          reachable.has(key),
      )
      .map(tileFromKey)
      .filter((tile) => within(tile, home, range));

  const clearOf = (tile: Tile, range: number) =>
    !others.some((other) => within(tile, other, range));
  /** The tiles with room around them; none when all are beside someone. */
  const spaced = (tiles: Tile[]) => {
    const roomy = tiles.filter((tile) => clearOf(tile, PERSONAL_SPACE - 1));
    return roomy.length ? roomy : tiles.filter((tile) => clearOf(tile, 1));
  };

  const preferFar = (tiles: Tile[]) => {
    const far = tiles.filter((tile) => !within(tile, current, MIN_WALK - 1));
    return far.length ? far : tiles;
  };

  let list: Tile[] = [];
  if (grid.jobs.size && random() < JOB_GOAL_CHANCE) {
    // Pick a kind of job first, so a farm full of crops doesn't mean
    // nothing but watering.
    const free = eligible(grid.jobs.keys(), PATH_REACH);
    const hasKind = (tile: Tile, kind: string) =>
      grid.jobs.get(tileKey(tile))?.some((spot) => spot.kind === kind);
    const kinds = JOB_KINDS.filter(
      (kind) =>
        hasNewTask(kind, lastTask) && free.some((tile) => hasKind(tile, kind)),
    );
    if (kinds.length) {
      const kind = kinds[Math.floor(random() * kinds.length)];
      list = preferFar(spaced(free.filter((tile) => hasKind(tile, kind))));
    }
  }
  if (!list.length && random() < PATH_GOAL_CHANCE) {
    list = preferFar(spaced(eligible(grid.paths, PATH_REACH)));
  }
  if (!list.length) {
    const grass = eligible(grid.walkable, ROAM_RADIUS);
    const roomy = spaced(grass);
    // Nowhere with room: beside someone it is.
    list = preferFar(roomy.length ? roomy : grass);
  }
  if (!list.length) return undefined;
  return list[Math.floor(random() * list.length)];
}

/**
 * Whether a walking farm hand can step into `to` now: nobody stands there
 * and nobody else is stepping into it. Routes only reserve their end tile,
 * so two crossing routes would otherwise meet in the middle.
 */
export function stepIsFree(
  to: Tile,
  others: Iterable<{ tile: Tile; stepping?: string }>,
): boolean {
  const key = tileKey(to);
  for (const other of others) {
    if (tileKey(other.tile) === key || other.stepping === key) return false;
  }
  return true;
}
