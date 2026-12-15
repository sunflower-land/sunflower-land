/**
 * "Hidden" map areas (the club house and similar): other players inside one
 * are not drawn unless the local player is inside one too.
 *
 * Remote players used to carry an Arcade body only so this could be an
 * Arcade overlap test, run for every player every frame. These are the same
 * axis-aligned box tests, run only when a player's drawn position changes.
 * Pure, for the tests.
 */

export type Area = { left: number; top: number; right: number; bottom: number };

/** Half the 16 px container a remote player stands in. */
const HALF_WIDTH = 8;
/** The old body was 20 px tall from the container's top edge. */
const BODY_HEIGHT = 20;

/** The box a remote player at (x, y) covers, as its old Arcade body did. */
export function remoteFootprint(x: number, y: number): Area {
  return {
    left: x - HALF_WIDTH,
    top: y - HALF_WIDTH,
    right: x + HALF_WIDTH,
    bottom: y - HALF_WIDTH + BODY_HEIGHT,
  };
}

/** Whether the box overlaps any area. Touching edges don't count (as Arcade). */
export function inAnyArea(box: Area, areas: readonly Area[]) {
  for (const area of areas) {
    if (
      !(
        box.right <= area.left ||
        box.bottom <= area.top ||
        box.left >= area.right ||
        box.top >= area.bottom
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * `inAnyArea(remoteFootprint(x, y), areas)` without building the box: it
 * runs for every player that moves, every frame.
 */
export function remoteInAnyArea(x: number, y: number, areas: readonly Area[]) {
  const left = x - HALF_WIDTH;
  const top = y - HALF_WIDTH;
  const right = x + HALF_WIDTH;
  const bottom = top + BODY_HEIGHT;
  for (const area of areas) {
    if (
      !(
        right <= area.left ||
        bottom <= area.top ||
        left >= area.right ||
        top >= area.bottom
      )
    ) {
      return true;
    }
  }
  return false;
}
