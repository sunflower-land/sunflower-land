import type Phaser from "phaser";
import type { Tile } from "./walkGrid";

/** A wandering farm hand's tile right now, by farm hand id. */
export type DrawnTileLookup = (id: string) => Tile | undefined;

const LOOKUPS = new WeakMap<Phaser.Scene, DrawnTileLookup>();

/**
 * Wandering draws farm hands away from their saved tile. Hold-to-move asks
 * here so a press finds a farm hand where it's standing, not at its home.
 */
export const registerFarmHandTiles = (
  scene: Phaser.Scene,
  lookup: DrawnTileLookup,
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
): Tile | undefined => LOOKUPS.get(scene)?.(id);
