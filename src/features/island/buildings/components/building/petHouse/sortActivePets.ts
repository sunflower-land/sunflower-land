import {
  getPetLevel,
  getPetType,
  isPetNapping,
  isPetNeglected,
  PET_CATEGORIES,
  type Pet,
  type PetName,
  type PetNFT,
} from "features/game/types/pets";
import { getKeys } from "lib/object";

export type ActivePet = [PetName | number, Pet | PetNFT | undefined];
export type PetSort = "default" | "level" | "energy";

const petTypes = getKeys(PET_CATEGORIES);

export function sortActivePets(
  pets: ActivePet[],
  sort: PetSort,
  now: number,
): ActivePet[] {
  return [...pets].sort(([, a], [, b]) => {
    if (!a || !b) return 0;

    const careOrder =
      Number(isPetNapping(b, now)) - Number(isPetNapping(a, now)) ||
      Number(isPetNeglected(b, now)) - Number(isPetNeglected(a, now));
    if (careOrder !== 0) return careOrder;

    if (sort === "energy") return b.energy - a.energy;
    if (sort === "level") {
      return getPetLevel(b.experience).level - getPetLevel(a.experience).level;
    }

    const typeA = getPetType(a);
    const typeB = getPetType(b);
    if (!typeA || !typeB) return 0;

    return (
      petTypes.indexOf(typeA) - petTypes.indexOf(typeB) ||
      b.experience - a.experience
    );
  });
}
