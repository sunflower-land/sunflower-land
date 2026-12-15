import { SUNNYSIDE } from "assets/sunnyside";
import type { LandBiomeName } from "features/island/biomes/biomes";
import type { HomeExpansionTier, IslandType } from "features/game/types/game";

import tent from "assets/buildings/tent.webp";
import home from "assets/buildings/home.webp";
import manor from "assets/buildings/manor.webp";
import mansion from "assets/buildings/mansion.webp";
import levelOneStart from "assets/buildings/level-one-start.webp";
import levelOne2 from "assets/buildings/level-one-2.webp";
import levelOne3 from "assets/buildings/level-one-3.webp";
import levelOne4 from "assets/buildings/level-one-4.webp";
import levelOne5 from "assets/buildings/level-one-5.webp";
import levelOne6 from "assets/buildings/level-one-6.webp";
import levelOneFull from "assets/buildings/level-one-full.webp";

/**
 * Interior background images, one per island type. All four are 380x320 native
 * pixels and are positioned bottom-left-anchored within the interior canvas
 * (see INTERIOR_CANVAS in interiorLayouts.ts).
 */
export const INTERIOR_BACKGROUNDS: Record<IslandType, string> = {
  basic: tent,
  spring: home,
  desert: manor,
  volcano: mansion,
  swamp: mansion,
  // Ascension islands (spooky onward) reuse the swamp value for now.
  spooky: mansion,
  crystal: mansion,
  galaxy: mansion,
  marble: mansion,
};

/**
 * Native pixel dimensions of the background images (before PIXEL_SCALE is
 * applied). Keep this in sync if the artwork is resized.
 */
export const INTERIOR_BACKGROUND_NATIVE = {
  width: 380,
  height: 320,
} as const;

/**
 * Backgrounds for each home-expansion tier. Currently all entries are
 * level-one assets; future expansion tiers (e.g. level-two-*) plug in here
 * alongside without changing the consumer code.
 *
 * These assets are 384x320 native px (24 tiles wide, 20 tall).
 */
export const HOME_EXPANSION_BACKGROUNDS: Record<HomeExpansionTier, string> = {
  "level-one-start": levelOneStart,
  "level-one-2": levelOne2,
  "level-one-3": levelOne3,
  "level-one-4": levelOne4,
  "level-one-5": levelOne5,
  "level-one-6": levelOne6,
  "level-one-full": levelOneFull,
};

export const HOME_EXPANSION_BACKGROUND_NATIVE = {
  width: 384,
  height: 320,
} as const;

/** The tiled ground outside a building's room, per biome. */
export const EXTERIOR_ISLAND_BG: Record<LandBiomeName, string> = {
  "Basic Biome": SUNNYSIDE.land.basic_building_bg,
  "Spring Biome": SUNNYSIDE.land.spring_building_bg,
  "Desert Biome": SUNNYSIDE.land.desert_building_bg,
  "Volcano Biome": SUNNYSIDE.land.volcano_building_bg,
  "Swamp Biome": SUNNYSIDE.land.basic_building_bg,
  // Ascension biomes (spooky onward) reuse the swamp art for now.
  "Spooky Biome": SUNNYSIDE.land.basic_building_bg,
  "Crystal Biome": SUNNYSIDE.land.basic_building_bg,
  "Galaxy Biome": SUNNYSIDE.land.basic_building_bg,
  "Marble Age Biome": SUNNYSIDE.land.basic_building_bg,
};

/** Barn / Hen House / Pigpen room art per building level. */
export const ANIMAL_HOUSE_IMAGES: Record<
  number,
  { src: string; height: number; width: number }
> = {
  1: { src: SUNNYSIDE.land.animal_house_inside_one, height: 224, width: 192 },
  2: { src: SUNNYSIDE.land.animal_house_inside_two, height: 256, width: 224 },
  3: { src: SUNNYSIDE.land.animal_house_inside_three, height: 288, width: 256 },
};

/** Pet House room art per building level. */
export const PET_HOUSE_IMAGES: Record<
  number,
  { src: string; height: number; width: number }
> = {
  1: { src: SUNNYSIDE.land.pet_house_inside_one, height: 128, width: 128 },
  2: { src: SUNNYSIDE.land.pet_house_inside_two, height: 160, width: 160 },
  3: { src: SUNNYSIDE.land.pet_house_inside_three, height: 192, width: 192 },
};
