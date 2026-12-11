import {
  COLLECTIBLES_DIMENSIONS,
  type CollectibleName,
} from "../types/craftables";
import type { Collectibles, PetHouseBuilding, PlacedItem } from "../types/game";
import { isPet, PET_TYPES } from "../types/pets";

export const isPetHouseRug = (name: string): name is CollectibleName =>
  Object.hasOwn(COLLECTIBLES_DIMENSIONS, name) && /\brug\b/i.test(name);

export const canPlaceCollectibleInPetHouse = (name: string) =>
  Object.hasOwn(PET_TYPES, name) || isPetHouseRug(name);

export function getPetHouseCollectibleGroup(
  house: PetHouseBuilding | undefined,
  name: CollectibleName,
) {
  return isPet(name) ? house?.pets[name] : house?.collectibles?.[name];
}

export function setPetHouseCollectibleGroup(
  house: PetHouseBuilding,
  name: CollectibleName,
  items: PlacedItem[],
) {
  if (isPet(name)) {
    house.pets[name] = items;
    return;
  }

  (house.collectibles ??= {})[name] = items;
}

export function getPetHouseCollectibles(house: PetHouseBuilding): Collectibles {
  return { ...house.pets, ...house.collectibles };
}
