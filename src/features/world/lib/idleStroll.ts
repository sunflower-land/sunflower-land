import {
  type PlazaGrid,
  type PlazaPoint,
  getPathLength,
  getPlazaRoute,
  getPlazaRouteToNPC,
  getPointAlongPath,
} from "./plazaGuide";
import type { Sample } from "./snapshotInterpolation";

/**
 * Other players left standing where they arrived (round the Plaza statue)
 * do the rounds on this client while they are away: they walk from NPC to
 * NPC and stop in front of each, as if delivering, so the Plaza looks lived
 * in rather than a crowd parked on the spawn.
 *
 * Client only and cosmetic: the room still has them where they stand, and
 * each client walks them somewhere different. Players who walked off to
 * somewhere (a mini-game, the auction) are left where they chose to stand.
 * When the player moves again their drawing walks back to them (or, from
 * across the Plaza, is put there), and the room's walker [remoteWalker.ts]
 * takes over.
 *
 * Pure: the scene passes the time since its last frame.
 */

/** Standing still this long counts as away. */
export const AFK_AFTER_MS = 60_000;

/** At most this many players stroll at once: the rest stay standing. */
export const MAX_STROLLERS = 12;

/** Walking back to the player, as a share of walking speed. */
export const RETURN_PACE = 1.5;

/**
 * Further than this from the player they don't walk back: they would be
 * drawn away from where the player really is for too long.
 */
export const MAX_RETURN_PX = 240;

/** How long a stroller stands with each NPC. */
const PAUSE_MIN_MS = 2_000;
const PAUSE_MAX_MS = 7_000;

/** NPCs tried when picking who to visit next. */
const PICK_TRIES = 4;

/** Two strollers don't stop closer together than this, in world px. */
const STOP_SPACING_PX = 12;

/** An NPC this much to one side is turned to. */
const FACING_PX = 2;

type Area = { left: number; top: number; right: number; bottom: number };

type Stroller = {
  /** Where the room has them. */
  home: PlazaPoint;
  stillMs: number;
  mode: "standing" | "strolling" | "returning";
  /** Where they are drawn while strolling or returning. */
  x: number;
  y: number;
  path?: PlazaPoint[];
  length: number;
  walked: number;
  pauseMs: number;
  facing?: "left" | "right";
  /** The NPC they are walking to, or standing with. */
  visiting?: PlazaPoint;
  /** Where they stop, or stand, for that visit. */
  stop?: PlazaPoint;
};

export type IdleStrollOptions = {
  /** The walkable grid, built when first needed. */
  grid: () => PlazaGrid;
  /** Players standing in here when they go away start strolling. */
  homeArea: Area;
  /** Where the NPCs to visit stand. */
  npcs: () => PlazaPoint[];
  /** Places a stroller may stop (e.g. not in the club house). */
  canStrollTo?: (point: PlazaPoint) => boolean;
  random?: () => number;
};

const inArea = ({ x, y }: PlazaPoint, area: Area) =>
  x >= area.left && x <= area.right && y >= area.top && y <= area.bottom;

export class IdleStrolls {
  private strollers = new Map<string, Stroller>();
  private gridCache?: PlazaGrid;
  private random: () => number;

  constructor(private options: IdleStrollOptions) {
    this.random = options.random ?? Math.random;
  }

  private get grid() {
    this.gridCache ??= this.options.grid();
    return this.gridCache;
  }

  /** How many are strolling or walking back right now. */
  private active = 0;

  get activeCount() {
    return this.active;
  }

  /** Away and strolling on this client: shown as AFK when tapped. */
  isAway(id: string) {
    return this.strollers.get(id)?.mode === "strolling";
  }

  /** Strolling or walking back: drawn somewhere other than the room says. */
  drawnAt(id: string) {
    const s = this.strollers.get(id);
    if (!s || s.mode === "standing") return undefined;
    return s;
  }

  forget(id: string) {
    const s = this.strollers.get(id);
    if (s && s.mode !== "standing") this.active--;
    this.strollers.delete(id);
  }

  clear() {
    this.strollers.clear();
    this.active = 0;
  }

  /**
   * Advance one player by `dtMs`, given where the room last had them
   * (`latest`) and where they are drawn now (`drawn`). Fills `out` and
   * returns it while this player is strolling or walking back; undefined
   * when the room's walker should draw them as usual.
   */
  step(
    id: string,
    latest: PlazaPoint,
    drawn: PlazaPoint,
    dtMs: number,
    walkSpeed: number,
    out: Sample,
  ): Sample | undefined {
    let s = this.strollers.get(id);
    if (!s) {
      s = {
        home: { x: latest.x, y: latest.y },
        stillMs: 0,
        mode: "standing",
        x: drawn.x,
        y: drawn.y,
        length: 0,
        walked: 0,
        pauseMs: 0,
      };
      this.strollers.set(id, s);
    }

    if (latest.x !== s.home.x || latest.y !== s.home.y) {
      s.home = { x: latest.x, y: latest.y };
      s.stillMs = 0;
      // Back at the keyboard: walk back to them
      if (s.mode === "strolling" && !this.walkBack(s)) {
        this.handBack(s);
        return undefined;
      }
    } else {
      s.stillMs += dtMs;
    }

    if (s.mode === "standing") {
      if (
        s.stillMs < AFK_AFTER_MS ||
        !inArea(s.home, this.options.homeArea) ||
        this.active >= MAX_STROLLERS
      ) {
        return undefined;
      }

      s.mode = "strolling";
      this.active++;
      s.x = drawn.x;
      s.y = drawn.y;
      s.path = undefined;
      s.facing = undefined;
      // Don't have everyone set off on the same frame
      s.pauseMs = this.random() * PAUSE_MAX_MS;
    }

    if (s.mode === "returning") {
      const done = this.advance(s, dtMs, walkSpeed * RETURN_PACE);
      this.fill(s, out, true);
      if (done) this.handBack(s);
      return out;
    }

    // Strolling
    if (s.path) {
      const done = this.advance(s, dtMs, walkSpeed);
      this.fill(s, out, true);
      if (done) {
        s.path = undefined;
        this.faceNPC(s);
        s.pauseMs =
          PAUSE_MIN_MS + this.random() * (PAUSE_MAX_MS - PAUSE_MIN_MS);
      }
      return out;
    }

    s.pauseMs -= dtMs;
    if (s.pauseMs <= 0) this.pickStroll(s);
    this.fill(s, out, false);
    return out;
  }

  /** The room's walker draws them again. */
  private handBack(s: Stroller) {
    s.mode = "standing";
    s.path = undefined;
    s.visiting = undefined;
    s.stop = undefined;
    this.active--;
  }

  private faceNPC(s: Stroller) {
    const dx = (s.visiting?.x ?? s.x) - s.x;
    if (dx > FACING_PX) s.facing = "right";
    else if (dx < -FACING_PX) s.facing = "left";
  }

  /** Set off back to the player; false when that is too far to walk. */
  private walkBack(s: Stroller) {
    const path = getPlazaRoute({
      grid: this.grid,
      from: { x: s.x, y: s.y },
      to: s.home,
    }) ?? [{ x: s.x, y: s.y }, s.home];
    if (getPathLength(path) > MAX_RETURN_PX) return false;

    s.mode = "returning";
    s.stop = undefined;
    this.setPath(s, path);
    return true;
  }

  /** Someone else to visit, and a way to a free spot in front of them. */
  private pickStroll(s: Stroller) {
    const from = { x: s.x, y: s.y };
    const npcs = this.options
      .npcs()
      .filter(({ x, y }) => x !== s.visiting?.x || y !== s.visiting?.y);

    for (let i = 0; i < PICK_TRIES && npcs.length > 0; i++) {
      const [npc] = npcs.splice(Math.floor(this.random() * npcs.length), 1);
      const path = getPlazaRouteToNPC({
        grid: this.grid,
        from,
        npc,
        isFree: (spot) => this.isFreeStop(s, spot),
        random: this.random,
      });
      if (!path || path.length < 2) continue;

      s.visiting = { x: npc.x, y: npc.y };
      s.stop = path[path.length - 1];
      this.setPath(s, path);
      return;
    }

    // Nobody to visit from here: try again after a rest
    s.pauseMs = PAUSE_MIN_MS;
  }

  /** Allowed there, and no other stroller stands there or is on their way. */
  private isFreeStop(s: Stroller, spot: PlazaPoint) {
    if (this.options.canStrollTo && !this.options.canStrollTo(spot)) {
      return false;
    }

    for (const other of this.strollers.values()) {
      if (other === s || !other.stop) continue;
      const { x, y } = other.stop;
      if (Math.hypot(x - spot.x, y - spot.y) < STOP_SPACING_PX) return false;
    }

    return true;
  }

  private setPath(s: Stroller, path: PlazaPoint[]) {
    s.path = path;
    s.length = getPathLength(path);
    s.walked = 0;
  }

  /** Walk along the path; true once at its end. */
  private advance(s: Stroller, dtMs: number, speed: number) {
    const path = s.path;
    if (!path) return true;

    s.walked = Math.min(s.length, s.walked + (speed * dtMs) / 1000);
    const point = getPointAlongPath(path, s.walked);
    const dx = point.x - s.x;
    if (dx > 0.01) s.facing = "right";
    else if (dx < -0.01) s.facing = "left";
    s.x = point.x;
    s.y = point.y;

    return s.walked >= s.length;
  }

  private fill(s: Stroller, out: Sample, moving: boolean) {
    out.x = s.x;
    out.y = s.y;
    out.moving = moving;
    out.facing = s.facing;
  }
}
