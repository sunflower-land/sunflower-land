import type Phaser from "phaser";
import type { Tile } from "./walkGrid";

/**
 * Where a held figure stands: its placed tile with the saved pixel offset,
 * or, away from home, a tile with none (it's drawn without one there).
 */
export type HeldAt = Tile & { oX?: number; oY?: number };

/** What wandering tells hold-to-move about the farm hands it draws. */
export type DrawnFarmHands = {
  /**
   * Where a farm hand is drawn right now, in tiles: part-way between two
   * mid-step, so a hit test can follow the figure exactly.
   */
  tileOf(id: string): Tile | undefined;
  /**
   * Stop a farm hand on the tile it's drawn nearest to, for a while, and
   * say which tile that is: a lift has to start from where it stands.
   */
  holdStill(id: string): HeldAt | undefined;
  /**
   * Hold-to-move let go of it, leaving it saved `at` there: it can wander
   * on. Dropped back on its placed tile, it goes back onto it.
   */
  release(id: string, at?: HeldAt): void;
};

/**
 * Which wandering figure a landscaping placement is, if any. Wandering
 * tracks each figure by its placement key (`FarmHand#<id>`, `Bumpkin#main`),
 * so a farm hand's id can never stand in for the main Bumpkin.
 */
export const wanderIdOf = (placement: {
  name: string;
  id: string;
}): string | undefined =>
  placement.name === "FarmHand" || placement.name === "Bumpkin"
    ? `${placement.name}#${placement.id}`
    : undefined;

/** The wander id of the Bumpkin in the row in front of the house. */
export const HOME_BUMPKIN_WANDER_ID = "home-bumpkin";

const LOOKUPS = new WeakMap<Phaser.Scene, DrawnFarmHands>();

/**
 * Wandering draws farm hands away from their saved tile. Hold-to-move asks
 * here so a press finds a farm hand where it's standing, not at its home.
 */
export const registerFarmHandTiles = (
  scene: Phaser.Scene,
  lookup: DrawnFarmHands,
): (() => void) => {
  LOOKUPS.set(scene, lookup);
  return () => {
    if (LOOKUPS.get(scene) === lookup) LOOKUPS.delete(scene);
  };
};

/** Where this farm hand is drawn, or undefined when it isn't wandering. */
export const farmHandDrawnTile = (
  scene: Phaser.Scene,
  id: string,
): Tile | undefined => LOOKUPS.get(scene)?.tileOf(id);

/** Stop a wandering farm hand where it is; undefined when it isn't wandering. */
export const holdFarmHandStill = (
  scene: Phaser.Scene,
  id: string,
): HeldAt | undefined => LOOKUPS.get(scene)?.holdStill(id);

/** Hold-to-move let go of a figure it held still, now saved `at` there. */
export const releaseFarmHand = (scene: Phaser.Scene, id: string, at?: HeldAt) =>
  LOOKUPS.get(scene)?.release(id, at);

/** The Bumpkin from the row in front of the house is out on the farm. */
export const homeBumpkinIsAway = (scene: Phaser.Scene) =>
  farmHandDrawnTile(scene, HOME_BUMPKIN_WANDER_ID) !== undefined;
