/**
 * Paint-brush placement: paths, fences and coloured tiles are laid in runs,
 * so with one selected a tap or drag over the farm paints every free tile it
 * touches, and a stroke that starts on one already placed erases instead.
 */

import Decimal from "decimal.js-light";
import type { Coordinates } from "../../components/MapPlacement";
import type {
  GameState,
  Inventory,
  InventoryItemName,
} from "features/game/types/game";
import { getChestItems } from "features/island/hud/components/inventory/utils/inventory";
import { EXPIRY_COOLDOWNS } from "features/game/lib/collectibleBuilt";
import { getKeys } from "lib/object";
import type { LandscapingPlaceableType } from "./placementEvents";
import type { ChipMaterial } from "features/farmEngine/core/juice";

const PAINTABLE_PLACEABLES = new Set<string>([
  "Dirt Path",
  "Fence",
  "Stone Fence",
  "Golden Fence",
  "Golden Stone Fence",
  "Black Tile",
  "Blue Tile",
  "Green Tile",
  "Purple Tile",
  "Red Tile",
  "Yellow Tile",
]);

export const isPaintable = (name?: string) =>
  !!name && PAINTABLE_PLACEABLES.has(name);

/**
 * The cells a paint stroke covers going from `from` to `to`, excluding
 * `from` (already painted) and including `to`. Steps one axis at a time, so a
 * fast or diagonal drag still leaves an unbroken, edge-joined run.
 */
export const paintCellsBetween = (
  from: Coordinates,
  to: Coordinates,
): Coordinates[] => {
  const cells: Coordinates[] = [];
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.abs(dx) + Math.abs(dy);
  let { x, y } = from;
  for (let i = 1; i <= steps; i++) {
    // Advance whichever axis lags furthest behind the straight line.
    const t = i / steps;
    const behindX = Math.abs(from.x + dx * t - x);
    const behindY = Math.abs(from.y + dy * t - y);
    if (x !== to.x && (behindX >= behindY || y === to.y)) {
      x += Math.sign(dx);
    } else {
      y += Math.sign(dy);
    }
    cells.push({ x, y });
  }
  return cells;
};

const OWNED_INSTANCES = ["Bud", "Pet", "FarmHand", "Bumpkin"];

/**
 * After placing this one, is there another to place? From the chest that
 * needs more than one left; when buying, enough to pay for this one and the
 * next. A selection with no cost is placed from the chest.
 */
export const canPlaceAnother = ({
  state,
  placeable,
  requirements,
  maximum,
}: {
  state: GameState;
  placeable: LandscapingPlaceableType;
  requirements?: { coins: number; ingredients: Inventory };
  maximum?: number;
}): boolean => {
  if (OWNED_INSTANCES.includes(placeable.name)) return false;
  const name = placeable.name as InventoryItemName;
  // Prevents accidental multiple placements
  if (name in EXPIRY_COOLDOWNS) return false;

  const isPurchase =
    !!requirements &&
    (requirements.coins > 0 || getKeys(requirements.ingredients).length > 0);

  let placeMore: boolean;
  if (isPurchase) {
    const hasCoins = state.coins > requirements.coins * 2;
    const hasIngredients = getKeys(requirements.ingredients).every((item) =>
      state.inventory[item]?.gte(requirements.ingredients[item]?.mul(2) ?? 0),
    );
    placeMore = hasCoins && hasIngredients;
  } else {
    const available = getChestItems(state)[name] ?? new Decimal(0);
    placeMore = available.gt(1);
  }

  const previous = state.inventory[name] ?? new Decimal(0);
  if (maximum && previous.gte(maximum - 1)) return false;

  return placeMore;
};

/**
 * Where the next brush piece comes from: the chest when it holds one (an
 * erased piece goes back there, so repainting never charges again), else a
 * purchase the player can pay for, else nothing.
 */
export const paintSource = ({
  state,
  placeable,
  requirements,
  maximum,
}: {
  state: GameState;
  placeable: LandscapingPlaceableType;
  requirements?: { coins: number; ingredients: Inventory };
  maximum?: number;
}): "chest" | "buy" | undefined => {
  if (OWNED_INSTANCES.includes(placeable.name)) return undefined;
  const name = placeable.name as InventoryItemName;

  if ((getChestItems(state)[name] ?? new Decimal(0)).gte(1)) return "chest";

  const isPurchase =
    !!requirements &&
    (requirements.coins > 0 || getKeys(requirements.ingredients).length > 0);
  if (!isPurchase) return undefined;

  const owned = state.inventory[name] ?? new Decimal(0);
  if (maximum && owned.gte(maximum)) return undefined;

  const canPay =
    state.coins >= requirements.coins &&
    getKeys(requirements.ingredients).every((item) =>
      state.inventory[item]?.gte(requirements.ingredients[item] ?? 0),
    );
  return canPay ? "buy" : undefined;
};

const TILE_MATERIALS: Record<string, ChipMaterial> = {
  "Black Tile": "stone",
  "Blue Tile": "crystal",
  "Green Tile": "leaf",
  "Purple Tile": "crimstone",
  "Red Tile": "crimstone",
  "Yellow Tile": "gold",
};

/** The chips a brush stroke throws for an item, in its own colours. */
export const paintMaterial = (name: string): ChipMaterial => {
  if (name in TILE_MATERIALS) return TILE_MATERIALS[name];
  if (name.startsWith("Golden")) return "gold";
  if (name === "Stone Fence") return "stone";
  if (name === "Fence") return "wood";
  return "soil";
};
