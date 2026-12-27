import type { CookableName } from "features/game/types/consumables";
import type { PetName } from "features/game/types/pets";
import { readLocalStorageJSON, writeLocalStorageJSON } from "lib/localStorage";

// Pet + food pairs the player unticked in bulk feed. They start unticked the
// next time bulk feed opens, until the player ticks them again. Kept on this
// device only, per farm.
const storageKey = (farmId: number) => `petBulkFeedDeselected.${farmId}`;

export const feedSelectionKey = (petId: PetName | number, food: CookableName) =>
  `${petId}::${food}`;

export const getBulkFeedDeselections = (farmId: number): Set<string> => {
  const stored = readLocalStorageJSON<unknown>(storageKey(farmId));
  return new Set(
    Array.isArray(stored)
      ? stored.filter((key): key is string => typeof key === "string")
      : [],
  );
};

export const setBulkFeedDeselected = (
  farmId: number,
  petId: PetName | number,
  food: CookableName,
  deselected: boolean,
) => {
  const keys = getBulkFeedDeselections(farmId);
  const key = feedSelectionKey(petId, food);

  if (deselected) {
    keys.add(key);
  } else {
    keys.delete(key);
  }

  writeLocalStorageJSON(storageKey(farmId), [...keys]);
};
