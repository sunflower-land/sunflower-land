import type Phaser from "phaser";
import type { Tile } from "./walkGrid";

/** What wandering tells hold-to-move about the farm hands it draws. */
export type DrawnFarmHands = {
  /** The tile a farm hand is drawn nearest to right now, mid-step too. */
  tileOf(id: string): Tile | undefined;
  /**
   * Stop a farm hand on the tile it's drawn nearest to, for a while, and
   * say which tile that is: a lift has to start from where it stands.
   */
  holdStill(id: string): Tile | undefined;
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
