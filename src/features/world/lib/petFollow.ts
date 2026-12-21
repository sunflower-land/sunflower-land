import { stepWalker, type Walker } from "./remoteWalker";
import type { Sample } from "./snapshotInterpolation";

/**
 * A pet following its owner, as if on a loose lead: it stands still until
 * the owner is a lead's length away, then walks straight after them. So it
 * only ever walks towards its owner, and when they turn round it waits for
 * them to pass instead of crossing over to their other side.
 *
 * It follows the owner as drawn on this client, wherever that comes from
 * (this player's input, the room, a stroll [idleStroll.ts]).
 *
 * Pure: the scene passes the time since its last frame.
 */

/** The owner gets this far before the pet follows, in world px. */
export const PET_LEAD_PX = 22;

/** An owner standing closer than this is on top of the pet. */
export const PET_CROWDED_PX = 17;

/** The owner has to stand this long before the pet steps out from under. */
export const PET_STEP_ASIDE_MS = 300;

/** The owner this far to one side is turned to: less doesn't flip the pet. */
const FACING_PX = 3;

export type PetFollow = {
  walker: Walker;
  owner?: { x: number; y: number };
  ownerStillMs: number;
};

export const newPetFollow = (walker: Walker): PetFollow => ({
  walker,
  ownerStillMs: 0,
});

/**
 * Advance a pet by `dtMs`, given where its owner is drawn, and fill `out`
 * with where to draw it.
 */
export function stepPetFollow(
  pet: PetFollow,
  owner: { x: number; y: number },
  dtMs: number,
  walkSpeed: number,
  out: Sample,
): Sample {
  const { walker } = pet;

  if (pet.owner && pet.owner.x === owner.x && pet.owner.y === owner.y) {
    pet.ownerStillMs += dtMs;
  } else {
    pet.owner = { x: owner.x, y: owner.y };
    pet.ownerStillMs = 0;
  }

  const dx = owner.x - walker.x;
  const dy = owner.y - walker.y;
  const distance = Math.hypot(dx, dy);

  // Where it is, unless the owner is off or on top of it
  let goalX = walker.x;
  let goalY = walker.y;
  let steppingAside = false;

  if (distance > PET_LEAD_PX) {
    goalX = owner.x - (dx / distance) * PET_LEAD_PX;
    goalY = owner.y - (dy / distance) * PET_LEAD_PX;
  } else if (
    distance < PET_CROWDED_PX &&
    pet.ownerStillMs >= PET_STEP_ASIDE_MS
  ) {
    steppingAside = true;
    goalX = owner.x + (dx > 0 ? -PET_LEAD_PX : PET_LEAD_PX);
    goalY = owner.y;
  }

  stepWalker(walker, { x: goalX, y: goalY }, dtMs, walkSpeed, out);

  // It looks where it steps aside to, and otherwise at its owner
  if (!steppingAside) {
    const side = owner.x - walker.x;
    out.facing =
      side > FACING_PX ? "right" : side < -FACING_PX ? "left" : undefined;
  }

  return out;
}
