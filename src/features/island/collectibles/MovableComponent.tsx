import {
  COLLECTIBLES_DIMENSIONS,
  type CollectibleName,
} from "features/game/types/craftables";

import type { LandscapingPlaceable } from "features/game/expansion/placeable/landscapingMachine";
import { BUILDINGS_DIMENSIONS } from "features/game/types/buildings";
import type { GameEventName, PlacementEvent } from "features/game/events";
import { RESOURCES, type ResourceName } from "features/game/types/resources";
import type { PlacedItem } from "features/game/types/game";
import type { PlaceableLocation } from "features/game/types/collectibles";
import type { NFTName } from "features/game/events/landExpansion/placeNFT";
import { LIMITED_ITEMS } from "features/game/events/landExpansion/burnCollectible";
import { PET_SHRINES } from "features/game/types/pets";
import {
  EXPIRY_COOLDOWNS,
  type TemporaryCollectibleName,
} from "features/game/lib/collectibleBuilt";
import type { MachineState as GameMachineState } from "features/game/lib/gameMachine";
import { isPetCollectible } from "features/game/events/landExpansion/placeCollectible";
export const RESOURCE_MOVE_EVENTS: Record<
  ResourceName,
  GameEventName<PlacementEvent> | null
> = {
  Tree: "tree.moved",
  "Crop Plot": "crop.moved",
  "Fruit Patch": "fruitPatch.moved",
  "Gold Rock": "gold.moved",
  "Iron Rock": "iron.moved",
  "Stone Rock": "stone.moved",
  "Fused Stone Rock": "stone.moved",
  "Reinforced Stone Rock": "stone.moved",
  "Crimstone Rock": "crimstone.moved",
  Boulder: null,
  Beehive: "beehive.moved",
  "Flower Bed": "flowerBed.moved",
  "Sunstone Rock": "sunstone.moved",
  "Oil Reserve": "oilReserve.moved",
  "Lava Pit": "lavaPit.moved",
  "Ancient Tree": "tree.moved",
  "Sacred Tree": "tree.moved",
  "Refined Iron Rock": "iron.moved",
  "Tempered Iron Rock": "iron.moved",
  "Pure Gold Rock": "gold.moved",
  "Prime Gold Rock": "gold.moved",
  "Ascension Crystal": "ascensionCrystal.moved",
};

export function getMoveAction(
  name: LandscapingPlaceable,
  location?: PlaceableLocation,
): GameEventName<PlacementEvent> {
  if (name in BUILDINGS_DIMENSIONS) {
    return "building.moved";
  }

  if (name in RESOURCES) {
    const event = RESOURCE_MOVE_EVENTS[name as ResourceName];
    if (!event) {
      throw new Error("No matching move event");
    }
    return event;
  }

  if (name in COLLECTIBLES_DIMENSIONS) {
    return "collectible.moved";
  }

  if (name === "Bud" || name === "Pet") {
    return "nft.moved";
  }

  if (name === "FarmHand") {
    return "farmHand.moved";
  }

  if (name === "Bumpkin") {
    return "bumpkin.moved";
  }

  throw new Error("No matching move event");
}

export const RESOURCES_REMOVE_ACTIONS: Record<
  Exclude<ResourceName, "Boulder">,
  GameEventName<PlacementEvent>
> = {
  Tree: "tree.removed",
  "Crop Plot": "plot.removed",
  "Fruit Patch": "fruitPatch.removed",
  "Gold Rock": "gold.removed",
  "Iron Rock": "iron.removed",
  "Stone Rock": "stone.removed",
  "Fused Stone Rock": "stone.removed",
  "Reinforced Stone Rock": "stone.removed",
  "Crimstone Rock": "crimstone.removed",
  Beehive: "beehive.removed",
  "Flower Bed": "flowerBed.removed",
  "Sunstone Rock": "sunstone.removed",
  "Oil Reserve": "oilReserve.removed",
  "Lava Pit": "lavaPit.removed",
  "Ancient Tree": "tree.removed",
  "Sacred Tree": "tree.removed",
  "Refined Iron Rock": "iron.removed",
  "Tempered Iron Rock": "iron.removed",
  "Pure Gold Rock": "gold.removed",
  "Prime Gold Rock": "gold.removed",
  "Ascension Crystal": "ascensionCrystal.removed",
};

export function getRemoveAction(
  name: LandscapingPlaceable | undefined,
  now: number,
  collectible?: PlacedItem,
  location?: PlaceableLocation,
): GameEventName<PlacementEvent> | null {
  if (!name) {
    return null;
  }

  if (
    name in BUILDINGS_DIMENSIONS &&
    name !== "Manor" &&
    name !== "Town Center" &&
    name !== "House" &&
    name !== "Mansion"
  ) {
    return "building.removed";
  }

  if (LIMITED_ITEMS.includes(name as CollectibleName)) {
    const isShrine = name in PET_SHRINES || name === "Obsidian Shrine";
    if (isShrine && collectible) {
      const cooldown = EXPIRY_COOLDOWNS[name as TemporaryCollectibleName];
      // Mirrors the server's removal gate: a shrine kept alive by a paid
      // extension is still active, so it stays non-removable until that runs out.
      const expiresAt =
        (collectible.createdAt ?? 0) + cooldown + (collectible.extendedMs ?? 0);
      if (!cooldown || expiresAt > now) {
        return null;
      }
      return "collectible.removed";
    }
    return null;
  }

  if (name in COLLECTIBLES_DIMENSIONS) {
    return "collectible.removed";
  }

  if (name === "Bud" || name === "Pet") {
    return "nft.removed";
  }

  if (name === "FarmHand") {
    return "farmHand.removed";
  }

  if (name === "Bumpkin") {
    return "bumpkin.removedPlacement";
  }

  if (name in RESOURCES_REMOVE_ACTIONS) {
    return RESOURCES_REMOVE_ACTIONS[name as Exclude<ResourceName, "Boulder">];
  }

  return null;
}

export const isCollectible = (
  name: LandscapingPlaceable,
): name is CollectibleName => name in COLLECTIBLES_DIMENSIONS;

/** Placeables with a flip event: collectibles, people and Buds/Pet NFTs. */
export const isFlippable = (
  name: LandscapingPlaceable,
): name is CollectibleName | "FarmHand" | "Bumpkin" | NFTName =>
  isCollectible(name) ||
  name === "FarmHand" ||
  name === "Bumpkin" ||
  name === "Bud" ||
  name === "Pet";

export interface MovableProps {
  name: LandscapingPlaceable;
  id: string;
  index: number;
  x: number;
  y: number;
  location?: PlaceableLocation;
}

// Keep track of the only one overlap menu open across all MoveableComponent instances
export const getSelectedCollectible =
  (
    name: LandscapingPlaceable | undefined,
    id: string | undefined,
    location: PlaceableLocation,
  ) =>
  (state: GameMachineState) => {
    if (!name || !isCollectible(name)) return undefined;
    return (
      location === "home"
        ? state.context.state.home.collectibles[name]
        : location === "petHouse" && isPetCollectible(name)
          ? state.context.state.petHouse.pets[name]
          : location === "interior"
            ? state.context.state.interior.ground.collectibles[name]
            : location === "level_one"
              ? state.context.state.interior.level_one?.collectibles[name]
              : state.context.state.collectibles[name]
    )?.find((collectible) => collectible.id === id);
  };
