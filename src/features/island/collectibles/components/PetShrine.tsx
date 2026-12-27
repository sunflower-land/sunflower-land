import type { PetShrineName } from "features/game/types/pets";
export const PET_SHRINE_DIMENSIONS: Record<
  PetShrineName | "Obsidian Shrine",
  {
    left?: number;
    right?: number;
    top?: number;
    bottom?: number;
    width?: number;
    height?: number;
  }
> = {
  "Fox Shrine": { width: 18, left: -0.5 },
  "Hound Shrine": { width: 17, left: -0.25 },
  "Boar Shrine": { width: 17, left: -0.25 },
  "Sparrow Shrine": { width: 18, left: -0.5 },
  "Toucan Shrine": { width: 19, left: -0.5 },
  "Collie Shrine": { width: 19, left: -0.5 },
  "Badger Shrine": { width: 18, left: -0.5 },
  "Stag Shrine": { width: 27, left: -2.5 },
  "Mole Shrine": { width: 19, left: -0.5 },
  "Bear Shrine": { width: 18, left: -0.5 },
  "Tortoise Shrine": { width: 18, left: -0.5 },
  "Moth Shrine": { width: 21, left: -1.5 },
  "Bantam Shrine": { width: 18, left: -0.5 },

  // Sprites not out yet
  "Trading Shrine": { width: 22, left: -1.5 },
  "Legendary Shrine": { width: 32, left: 0 },
  "Obsidian Shrine": { width: 19, left: -1.25 },
};
