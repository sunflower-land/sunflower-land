/**
 * Routes for the Mayor's plaza tour: he walks the player over to any NPC in
 * the plaza, and the player's Bumpkin follows a little way behind.
 *
 * Routes run over a grid of the plaza's 16px tiles. A tile is walkable when no
 * `Collision` rectangle of the map, and no NPC, overlaps it. Routes are
 * shortest paths over that grid (diagonal steps allowed, but never cutting a
 * blocked corner), pulled straight wherever the Bumpkin's feet have a clear
 * line, so nobody walks through a fence, a building or the water.
 *
 * Positions are Bumpkin container positions (what `x`/`y` are on a
 * `BumpkinContainer`). The feet - the part of the body that collides - sit a
 * little below that, so the grid works on the feet.
 */

export type PlazaPoint = { x: number; y: number };

export type PlazaRect = { x: number; y: number; width: number; height: number };

type Tile = { x: number; y: number };

export type PlazaGrid = {
  width: number;
  height: number;
  /** One byte per tile, row-major: 1 when blocked. */
  blocked: Uint8Array;
  /** Per tile, the collision rectangles that touch it (exact, no slack). */
  rects: PlazaRect[][];
};

export const PLAZA_TILE_PX = 16;

/**
 * The Mayor's post: below the right-hand chapter banner, across the path from
 * Pumpkin' Pete (who stands below the left-hand one).
 */
export const MAYOR_POST: PlazaPoint = { x: 458, y: 420 };

/** How close the player must be to talk to an NPC (see `BaseScene`). */
export const NPC_TALK_DISTANCE = 50;

/** The Mayor stops at most this far from the NPC. */
const GOAL_REACH = 40;

/**
 * The Mayor doesn't stop closer to the NPC than this, so he doesn't stand on
 * top of them (a Bumpkin is 16px wide, and the sprites overlap any closer).
 */
const NPC_SPACING = 20;

/** The player keeps this far behind the Mayor along his route, in px. */
export const TOUR_FOLLOW_GAP = 26;

/**
 * How close they may stop behind him when a full gap back would be out of
 * talking distance - side by side, sprites touch at 16px.
 */
const TOUR_CLOSEST_STOP = 16;

/**
 * The player's feet box, from the container position: 10px wide, centred,
 * from 2px to 10px below it (`BaseScene` sets the body to offset 3,10 and
 * size 10x8 on a 16x16 container).
 */
const FEET_OFFSET_Y = 6;
const FEET_HALF_WIDTH = 5;
const FEET_HALF_HEIGHT = 4;

/**
 * How far a rectangle may poke into a tile and still leave it walkable. Feet
 * stood in the middle of a tile are 3px from its sides (and 4px from its top
 * and bottom), so a sliver this thin can't touch them - and rounding every
 * rectangle out to whole tiles would wall off corridors an NPC half-blocks.
 */
const TILE_SLACK = 3;

/**
 * An NPC's body, from its container position (`initialiseNPCs` sets 16x20 at
 * offset 0 on a 16x16 container).
 */
export const getNPCBodyRect = ({ x, y }: PlazaPoint): PlazaRect => ({
  x: x - 8,
  y: y - 8,
  width: 16,
  height: 20,
});

const tileIndex = (grid: PlazaGrid, { x, y }: Tile) => y * grid.width + x;

const isInside = (grid: PlazaGrid, { x, y }: Tile) =>
  x >= 0 && y >= 0 && x < grid.width && y < grid.height;

export const isPlazaTileWalkable = (grid: PlazaGrid, tile: Tile) =>
  isInside(grid, tile) && grid.blocked[tileIndex(grid, tile)] === 0;

/** The tile a Bumpkin standing here has its feet on. */
export const toPlazaTile = ({ x, y }: PlazaPoint): Tile => ({
  x: Math.floor(x / PLAZA_TILE_PX),
  y: Math.floor((y + FEET_OFFSET_Y) / PLAZA_TILE_PX),
});

/** Where a Bumpkin stands to have its feet in the middle of this tile. */
export const fromPlazaTile = ({ x, y }: Tile): PlazaPoint => ({
  x: x * PLAZA_TILE_PX + PLAZA_TILE_PX / 2,
  y: y * PLAZA_TILE_PX + PLAZA_TILE_PX / 2 - FEET_OFFSET_Y,
});

const tilesUnder = (
  grid: Pick<PlazaGrid, "width" | "height">,
  rect: PlazaRect,
): Tile[] => {
  const minX = Math.max(0, Math.floor(rect.x / PLAZA_TILE_PX));
  const minY = Math.max(0, Math.floor(rect.y / PLAZA_TILE_PX));
  const maxX = Math.min(
    grid.width - 1,
    Math.ceil((rect.x + rect.width) / PLAZA_TILE_PX) - 1,
  );
  const maxY = Math.min(
    grid.height - 1,
    Math.ceil((rect.y + rect.height) / PLAZA_TILE_PX) - 1,
  );

  const tiles: Tile[] = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      tiles.push({ x, y });
    }
  }

  return tiles;
};

/**
 * The plaza's walkable grid: a tile is blocked when a collision rectangle
 * (the map's `Collision` layer, plus any `extra` such as NPC bodies) covers
 * more than a sliver of it.
 */
export function createPlazaGrid({
  width,
  height,
  collisions,
  extra = [],
}: {
  width: number;
  height: number;
  collisions: PlazaRect[];
  extra?: PlazaRect[];
}): PlazaGrid {
  const grid: PlazaGrid = {
    width,
    height,
    blocked: new Uint8Array(width * height),
    rects: Array.from({ length: width * height }, () => []),
  };

  [...collisions, ...extra].forEach((rect) => {
    tilesUnder(grid, rect).forEach((tile) =>
      grid.rects[tileIndex(grid, tile)].push(rect),
    );

    const core = {
      x: rect.x + TILE_SLACK,
      y: rect.y + TILE_SLACK,
      width: rect.width - TILE_SLACK * 2,
      height: rect.height - TILE_SLACK * 2,
    };
    if (core.width <= 0 || core.height <= 0) return;

    tilesUnder(grid, core).forEach((tile) => {
      grid.blocked[tileIndex(grid, tile)] = 1;
    });
  });

  return grid;
}

/** Can a Bumpkin's feet stand here without touching any collision? */
const feetFit = (grid: PlazaGrid, { x, y }: PlazaPoint) => {
  const feet = {
    x: x - FEET_HALF_WIDTH,
    y: y + FEET_OFFSET_Y - FEET_HALF_HEIGHT,
    width: FEET_HALF_WIDTH * 2,
    height: FEET_HALF_HEIGHT * 2,
  };

  for (const tile of tilesUnder(grid, feet)) {
    if (!isInside(grid, tile)) return false;

    const touches = grid.rects[tileIndex(grid, tile)].some(
      (rect) =>
        feet.x < rect.x + rect.width &&
        feet.x + feet.width > rect.x &&
        feet.y < rect.y + rect.height &&
        feet.y + feet.height > rect.y,
    );
    if (touches) return false;
  }

  return true;
};

/** Do the feet stay clear of every blocked tile all the way from a to b? */
const hasClearLine = (grid: PlazaGrid, a: PlazaPoint, b: PlazaPoint) => {
  const steps = Math.ceil(distance(a, b) / 2);

  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    if (!feetFit(grid, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }))
      return false;
  }

  return true;
};

const distance = (a: PlazaPoint, b: PlazaPoint) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** The walkable tile nearest this spot, within a few tiles. */
const nearestWalkableTile = (
  grid: PlazaGrid,
  point: PlazaPoint,
): Tile | undefined => {
  const centre = toPlazaTile(point);
  if (isPlazaTileWalkable(grid, centre)) return centre;

  let best: { tile: Tile; distance: number } | undefined;

  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const tile = { x: centre.x + dx, y: centre.y + dy };
      if (!isPlazaTileWalkable(grid, tile)) continue;

      const d = distance(fromPlazaTile(tile), point);
      if (!best || d < best.distance) best = { tile, distance: d };
    }
  }

  return best?.tile;
};

const STEPS: { x: number; y: number; cost: number }[] = [
  { x: 1, y: 0, cost: 1 },
  { x: -1, y: 0, cost: 1 },
  { x: 0, y: 1, cost: 1 },
  { x: 0, y: -1, cost: 1 },
  { x: 1, y: 1, cost: Math.SQRT2 },
  { x: 1, y: -1, cost: Math.SQRT2 },
  { x: -1, y: 1, cost: Math.SQRT2 },
  { x: -1, y: -1, cost: Math.SQRT2 },
];

/** A diagonal step may not squeeze past a blocked corner. */
const canStep = (grid: PlazaGrid, from: Tile, step: Tile) => {
  const to = { x: from.x + step.x, y: from.y + step.y };
  if (!isPlazaTileWalkable(grid, to)) return false;
  if (step.x === 0 || step.y === 0) return true;

  return (
    isPlazaTileWalkable(grid, { x: from.x + step.x, y: from.y }) &&
    isPlazaTileWalkable(grid, { x: from.x, y: from.y + step.y })
  );
};

/**
 * Shortest-path costs from `start` to every tile it can reach (Dijkstra over
 * the grid), and the tile each was reached from.
 */
const searchFrom = (grid: PlazaGrid, start: Tile) => {
  const size = grid.width * grid.height;
  const cost = new Float64Array(size).fill(Infinity);
  const cameFrom = new Int32Array(size).fill(-1);
  const done = new Uint8Array(size);

  // A binary heap of [cost, index]
  const heap: [number, number][] = [];
  const push = (entry: [number, number]) => {
    heap.push(entry);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop() as [number, number];
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heap.length && heap[left][0] < heap[smallest][0])
          smallest = left;
        if (right < heap.length && heap[right][0] < heap[smallest][0])
          smallest = right;
        if (smallest === i) break;
        [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
        i = smallest;
      }
    }
    return top;
  };

  const startIndex = tileIndex(grid, start);
  cost[startIndex] = 0;
  push([0, startIndex]);

  while (heap.length > 0) {
    const [, index] = pop();
    if (done[index]) continue;
    done[index] = 1;

    const tile = { x: index % grid.width, y: Math.floor(index / grid.width) };

    for (const step of STEPS) {
      if (!canStep(grid, tile, step)) continue;

      const next = tileIndex(grid, { x: tile.x + step.x, y: tile.y + step.y });
      const nextCost = cost[index] + step.cost;

      if (nextCost < cost[next]) {
        cost[next] = nextCost;
        cameFrom[next] = index;
        push([nextCost, next]);
      }
    }
  }

  return { cost, cameFrom };
};

const tilesTo = (grid: PlazaGrid, cameFrom: Int32Array, goal: Tile): Tile[] => {
  const tiles: Tile[] = [];
  let index = tileIndex(grid, goal);

  while (index !== -1) {
    tiles.unshift({ x: index % grid.width, y: Math.floor(index / grid.width) });
    index = cameFrom[index];
  }

  return tiles;
};

/**
 * Pulls a route straight: from each point, jump to the furthest later point
 * the feet have a clear line to.
 */
const straighten = (grid: PlazaGrid, points: PlazaPoint[]): PlazaPoint[] => {
  if (points.length <= 2) return points;

  const result = [points[0]];
  let anchor = 0;

  while (anchor < points.length - 1) {
    let next = anchor + 1;

    for (let i = points.length - 1; i > anchor + 1; i--) {
      if (hasClearLine(grid, points[anchor], points[i])) {
        next = i;
        break;
      }
    }

    result.push(points[next]);
    anchor = next;
  }

  return result;
};

/** Where a Bumpkin standing at `from` can walk to, and how. */
const searchFromPoint = (grid: PlazaGrid, from: PlazaPoint) => {
  const start = nearestWalkableTile(grid, from);
  if (!start) return undefined;

  return searchFrom(grid, start);
};

type Search = ReturnType<typeof searchFrom>;

const canReach = (grid: PlazaGrid, search: Search, tile: Tile) =>
  search.cost[tileIndex(grid, tile)] !== Infinity;

/** The walk from `from` to the middle of `target`, pulled straight. */
const walkTo = (
  grid: PlazaGrid,
  from: PlazaPoint,
  search: Search,
  target: Tile,
): PlazaPoint[] =>
  straighten(grid, [
    from,
    ...tilesTo(grid, search.cameFrom, target).map(fromPlazaTile),
  ]);

/**
 * A walk from `from` to exactly `to`, as positions to pass through (starting
 * with `from`). Undefined when there is no way there.
 */
export function getPlazaRoute({
  grid,
  from,
  to,
}: {
  grid: PlazaGrid;
  from: PlazaPoint;
  to: PlazaPoint;
}): PlazaPoint[] | undefined {
  const search = searchFromPoint(grid, from);
  const target = nearestWalkableTile(grid, to);
  if (!search || !target || !canReach(grid, search, target)) return undefined;

  return straighten(grid, [
    from,
    ...tilesTo(grid, search.cameFrom, target).map(fromPlazaTile),
    to,
  ]);
}

/**
 * Spots the Mayor could stop at in front of an NPC, best first: reachable
 * tiles within reach, clear of the NPC, nearest them and level with them
 * where there is room. Only when nowhere is clear does it settle for nearer.
 */
const spotsNear = (
  grid: PlazaGrid,
  search: Search,
  npc: PlazaPoint,
): Tile[] => {
  const spots: {
    tile: Tile;
    tooClose: boolean;
    score: number;
    cost: number;
  }[] = [];
  const radius = Math.ceil(GOAL_REACH / PLAZA_TILE_PX) + 1;
  const centre = toPlazaTile(npc);

  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const tile = { x: centre.x + dx, y: centre.y + dy };
      if (!isPlazaTileWalkable(grid, tile) || !canReach(grid, search, tile))
        continue;

      const point = fromPlazaTile(tile);
      const d = distance(point, npc);
      if (d > GOAL_REACH) continue;

      spots.push({
        tile,
        tooClose: d < NPC_SPACING,
        // Too close, the furthest is least bad
        score: d < NPC_SPACING ? -d : d + Math.abs(point.y - npc.y) * 0.5,
        cost: search.cost[tileIndex(grid, tile)],
      });
    }
  }

  return spots
    .sort(
      (a, b) =>
        Number(a.tooClose) - Number(b.tooClose) ||
        a.score - b.score ||
        a.cost - b.cost,
    )
    .map(({ tile }) => tile);
};

/** Spots to choose between when walking up to an NPC, so people spread out. */
const NPC_SPOT_CHOICES = 5;

/**
 * A walk from `from` to one of the best spots in front of an NPC, clear of
 * the NPC itself. `isFree` rules out spots (someone stands there, they are
 * out of bounds). Undefined when there is nowhere to stand or no way there.
 */
export function getPlazaRouteToNPC({
  grid,
  from,
  npc,
  isFree = () => true,
  random = Math.random,
}: {
  grid: PlazaGrid;
  from: PlazaPoint;
  npc: PlazaPoint;
  isFree?: (spot: PlazaPoint) => boolean;
  random?: () => number;
}): PlazaPoint[] | undefined {
  const search = searchFromPoint(grid, from);
  if (!search) return undefined;

  const spots = spotsNear(grid, search, npc)
    .filter((tile) => {
      const spot = fromPlazaTile(tile);
      return distance(spot, npc) >= NPC_SPACING && isFree(spot);
    })
    .slice(0, NPC_SPOT_CHOICES);
  if (spots.length === 0) return undefined;

  return walkTo(grid, from, search, spots[Math.floor(random() * spots.length)]);
}

/** The first `length` of a walk. */
const trimPath = (path: PlazaPoint[], length: number): PlazaPoint[] => {
  const trimmed = [path[0]];
  let left = length;

  for (let i = 1; i < path.length && left > 0; i++) {
    const leg = distance(path[i - 1], path[i]);
    if (leg <= left) {
      trimmed.push(path[i]);
    } else {
      trimmed.push(getPointAlongPath([path[i - 1], path[i]], left));
    }
    left -= leg;
  }

  return trimmed;
};

export type PlazaTour = {
  /** The Mayor's walk, stopping in front of the NPC. */
  mayor: PlazaPoint[];
  /**
   * The player's walk: over to where the Mayor set off from, then along his
   * route, stopping a step behind him - so they are always behind him.
   */
  player: PlazaPoint[];
  /** How far the player walks before they are on the Mayor's route. */
  leadIn: number;
};

/**
 * The Mayor's tour to an NPC. He walks up to the NPC and stops in front of
 * them; the player follows his route and stops a step behind him, still
 * close enough to talk to the NPC. Undefined when either can't get there.
 */
export function getPlazaTour({
  grid,
  mayor,
  player,
  npc,
}: {
  grid: PlazaGrid;
  mayor: PlazaPoint;
  player: PlazaPoint;
  npc: PlazaPoint;
}): PlazaTour | undefined {
  const mayorSearch = searchFromPoint(grid, mayor);
  const leadIn = getPlazaRoute({ grid, from: player, to: mayor });
  if (!mayorSearch || !leadIn) return undefined;

  const tourTo = (goal: Tile) => {
    const route = walkTo(grid, mayor, mayorSearch, goal);
    const full = [...leadIn, ...route.slice(1)];
    const length = getPathLength(full);

    // A gap behind him - or, if that's out of talking distance, just as far
    // closer as gets them in range
    const inRange = (walked: number) =>
      distance(getPointAlongPath(full, walked), npc) <= NPC_TALK_DISTANCE - 4;
    let stop = length - TOUR_FOLLOW_GAP;
    while (stop < length - TOUR_CLOSEST_STOP && !inRange(stop)) stop += 1;

    // Not stood on top of the NPC either, which they would be if his route
    // runs past the NPC to a spot on the far side
    const clear =
      inRange(stop) &&
      distance(getPointAlongPath(full, stop), npc) >= NPC_SPACING;

    return {
      tour: {
        mayor: route,
        player: trimPath(full, stop),
        leadIn: getPathLength(leadIn),
      },
      fullGap: clear && stop === length - TOUR_FOLLOW_GAP,
      clear,
    };
  };

  // The best spot that leaves the player a full step behind him, in talking
  // distance and clear of the NPC - or, failing that, one that at least
  // gets them there. Spots come best first, so stop at the first that fits.
  let first: ReturnType<typeof tourTo> | undefined;
  let firstClear: ReturnType<typeof tourTo> | undefined;

  for (const spot of spotsNear(grid, mayorSearch, npc)) {
    const option = tourTo(spot);
    if (option.fullGap) return option.tour;

    first ??= option;
    if (option.clear) firstClear ??= option;
  }

  return (firstClear ?? first)?.tour;
}

/** How long a walk is, end to end. */
export const getPathLength = (path: PlazaPoint[]) =>
  path.reduce(
    (total, point, i) => (i === 0 ? 0 : total + distance(path[i - 1], point)),
    0,
  );

/** Where a walker is, having gone `walked` along the path. */
export function getPointAlongPath(
  path: PlazaPoint[],
  walked: number,
): PlazaPoint {
  let left = Math.max(0, walked);

  for (let i = 1; i < path.length; i++) {
    const leg = distance(path[i - 1], path[i]);

    if (left <= leg) {
      const t = leg === 0 ? 0 : left / leg;
      return {
        x: path[i - 1].x + (path[i].x - path[i - 1].x) * t,
        y: path[i - 1].y + (path[i].y - path[i - 1].y) * t,
      };
    }

    left -= leg;
  }

  return path[path.length - 1];
}
