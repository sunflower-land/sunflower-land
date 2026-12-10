import type { GameState } from "features/game/types/game";
import { getGameGrid } from "features/game/expansion/placeable/lib/makeGrid";
import { getDirtImage } from "features/game/expansion/components/DirtRenderer";
import {
  getSortedCollectiblePositions,
  getSortedResourcePositions,
} from "features/game/expansion/lib/utils";
import type { LandBiomeName } from "features/island/biomes/biomes";

/**
 * Pure derivation for the dirt autotiling layer — kept free of Phaser imports
 * so it's testable under jsdom. All the real logic is imported from the game
 * layer: the grid from getGameGrid, the per-tile edge art from getDirtImage.
 */

export type DirtSlice = {
  crops: GameState["crops"];
  collectibles: GameState["collectibles"];
  biome: LandBiomeName;
};

export type DirtTile = { x: number; y: number; texture: string };

/** Every dirt cell the slice implies, with its autotiled edge texture. */
export function getDirtTiles({
  crops,
  collectibles,
  biome,
}: DirtSlice): DirtTile[] {
  const grid = getGameGrid({
    cropPositions: getSortedResourcePositions(crops),
    collectiblePositions: getSortedCollectiblePositions(collectibles),
  });

  const tiles: DirtTile[] = [];
  for (const xKey of Object.keys(grid)) {
    const x = Number(xKey);
    for (const yKey of Object.keys(grid[x])) {
      const y = Number(yKey);
      if (grid[x][y] !== "Dirt Path") continue;
      tiles.push({ x, y, texture: getDirtImage(grid, x, y, biome) });
    }
  }
  return tiles;
}

const CROP_KEYS = new WeakMap<GameState["crops"], string>();
const COLLECTIBLE_KEYS = new WeakMap<GameState["collectibles"], string>();

/** Plot positions as one string, built once per crops object. */
function cropKey(crops: GameState["crops"]) {
  let key = CROP_KEYS.get(crops);
  if (key === undefined) {
    key = "";
    for (const id in crops) key += `${crops[id].x},${crops[id].y};`;
    CROP_KEYS.set(crops, key);
  }
  return key;
}

/** Placed collectible names and positions, built once per object. */
function collectibleKey(collectibles: GameState["collectibles"]) {
  let key = COLLECTIBLE_KEYS.get(collectibles);
  if (key === undefined) {
    key = "";
    for (const [name, items] of Object.entries(collectibles)) {
      for (const item of items ?? []) {
        if (!item.coordinates) continue;
        key += `${name}@${item.coordinates.x},${item.coordinates.y};`;
      }
    }
    COLLECTIBLE_KEYS.set(collectibles, key);
  }
  return key;
}

/**
 * Whether two slices give the same dirt. getDirtTiles only reads the biome,
 * plot positions and placed collectible names and positions, so a harvest
 * (a new crops object, same positions) or an equal copy of the state must
 * not rebuild the dirt RenderTexture.
 */
export const sameDirtInputs = (a: DirtSlice, b: DirtSlice) =>
  a.biome === b.biome &&
  (a.crops === b.crops || cropKey(a.crops) === cropKey(b.crops)) &&
  (a.collectibles === b.collectibles ||
    collectibleKey(a.collectibles) === collectibleKey(b.collectibles));
