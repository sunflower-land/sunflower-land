import type { Sample } from "./snapshotInterpolation";

/**
 * Other players (and their pets) walked on this client.
 *
 * The room only says where a player last was. Instead of replaying those
 * positions on their timeline [snapshotInterpolation], each drawing walks
 * towards the newest one at walking pace, the way the local player moves.
 * A late, missing or bunched update then only changes how far there is to
 * walk: the drawing never stops and jumps, it eases a little faster or
 * slower. The Plaza shows who is about and what they wear, so being a
 * fraction of a second behind (and cutting a corner) costs nothing.
 *
 * Pure: the scene passes the time since its last frame.
 */

/** Where to draw a walker this frame. */
export type WalkSample = Sample & {
  /** Put on its position this frame instead of walking there. */
  snapped: boolean;
};

export type Walker = {
  x: number;
  y: number;
  /** Current pace in world px per second, eased towards the wanted pace. */
  speed: number;
  /** Milliseconds since it last took a step. */
  restedMs: number;
};

/**
 * How far behind the newest position a steady walker trails, as time. The
 * pace is the distance left over this, so at walking speed the gap settles
 * at LEAD_MS of walking (15 px at 50 px/s): enough that updates arriving
 * 100-200 ms apart, or one going missing, never let the drawing catch up
 * and stand still mid-walk.
 */
export const LEAD_MS = 300;

/** Slowest pace, as a share of walking speed: the last steps don't crawl. */
export const MIN_PACE = 0.6;

/** Fastest pace when catching up after a stall, as a share of walking speed. */
export const MAX_PACE = 2;

/**
 * Further than this from the newest position is not a walk (a portal, a
 * respawn, several seconds without updates): the drawing is put there.
 */
export const TELEPORT_PX = 120;

/** How quickly the pace follows the wanted pace: no lurch per update. */
const SPEED_TAU_MS = 120;

/** Still drawn walking this long after the last step. */
export const WALK_HOLD_MS = 150;

/** Sideways distance under this doesn't turn the player around. */
const FACING_PX = 0.5;

export const newWalker = (x: number, y: number): Walker => ({
  x,
  y,
  speed: 0,
  restedMs: Infinity,
});

/** Put a walker somewhere, standing: it has not walked there. */
export function placeWalker(walker: Walker, x: number, y: number) {
  walker.x = x;
  walker.y = y;
  walker.speed = 0;
  walker.restedMs = Infinity;
}

/** Standing on `goal` with the walk hold over: nothing to do until it moves. */
export const isResting = (walker: Walker, goal: { x: number; y: number }) =>
  walker.x === goal.x && walker.y === goal.y && walker.restedMs >= WALK_HOLD_MS;

/**
 * Advance a walker by `dtMs` towards `goal` (the newest known position) and
 * fill `out` with where to draw it. `walkSpeed` is the local player's, in
 * world px per second. `snap` puts it on the goal without walking.
 */
export function stepWalker(
  walker: Walker,
  goal: { x: number; y: number },
  dtMs: number,
  walkSpeed: number,
  out: WalkSample = { x: 0, y: 0, moving: false, snapped: false },
  snap = false,
): WalkSample {
  const dx = goal.x - walker.x;
  const dy = goal.y - walker.y;
  const distance = Math.hypot(dx, dy);

  out.snapped = snap || distance > TELEPORT_PX;
  if (out.snapped) {
    walker.x = goal.x;
    walker.y = goal.y;
    walker.speed = 0;
    walker.restedMs = Infinity;
  } else if (distance > 0) {
    const slowest = walkSpeed * MIN_PACE;
    const wanted = Math.min(
      Math.max((distance / LEAD_MS) * 1000, slowest),
      walkSpeed * MAX_PACE,
    );
    walker.speed +=
      (wanted - walker.speed) * (1 - Math.exp(-dtMs / SPEED_TAU_MS));

    const step = (Math.max(walker.speed, slowest) * dtMs) / 1000;
    if (step >= distance) {
      walker.x = goal.x;
      walker.y = goal.y;
      walker.speed = 0;
    } else {
      walker.x += (dx / distance) * step;
      walker.y += (dy / distance) * step;
    }
    walker.restedMs = 0;
  } else {
    walker.restedMs += dtMs;
  }

  out.x = walker.x;
  out.y = walker.y;
  out.moving = walker.restedMs < WALK_HOLD_MS;
  out.facing =
    walker.restedMs === 0 && dx > FACING_PX
      ? "right"
      : walker.restedMs === 0 && dx < -FACING_PX
        ? "left"
        : undefined;
  return out;
}
