import type Phaser from "phaser";
import type { Tile } from "./walkGrid";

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
  holdStill(id: string): Tile | undefined;
};

/** The main Bumpkin wanders alongside the farm hands under this id. */
export const MAIN_BUMPKIN_WANDER_ID = "bumpkin";

/**
 * Which wandering figure a landscaping placement is, if any: a placed farm
 * hand by its id, the placed main Bumpkin by MAIN_BUMPKIN_WANDER_ID.
 */
export const wanderIdOf = (placement: {
  name: string;
  id: string;
}): string | undefined => {
  if (placement.name === "FarmHand") return placement.id;
  if (placement.name === "Bumpkin") return MAIN_BUMPKIN_WANDER_ID;
  return undefined;
};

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
): Tile | undefined => LOOKUPS.get(scene)?.holdStill(id);
