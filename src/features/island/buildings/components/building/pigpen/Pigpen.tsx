import { SUNNYSIDE } from "assets/sunnyside";
import { BARN_IMAGES } from "../barn/Barn";
import { getKeys } from "lib/object";
import type { TemperateSeasonName } from "features/game/types/game";
import type { LandBiomeName } from "features/island/biomes/biomes";

// Every biome shares the same seasonal Pigpen art.
const PIGPEN_SEASONS: Record<TemperateSeasonName, Record<number, string>> = {
  spring: {
    1: SUNNYSIDE.seasons.spring.pigpen_1,
    2: SUNNYSIDE.seasons.spring.pigpen_2,
    3: SUNNYSIDE.seasons.spring.pigpen_3,
  },
  summer: {
    1: SUNNYSIDE.building.pigpen,
    2: SUNNYSIDE.building.pigpenLevel2,
    3: SUNNYSIDE.building.pigpenLevel3,
  },
  autumn: {
    1: SUNNYSIDE.seasons.autumn.pigpen_1,
    2: SUNNYSIDE.seasons.autumn.pigpen_2,
    3: SUNNYSIDE.seasons.autumn.pigpen_3,
  },
  winter: {
    1: SUNNYSIDE.seasons.winter.pigpen_1,
    2: SUNNYSIDE.seasons.winter.pigpen_2,
    3: SUNNYSIDE.seasons.winter.pigpen_3,
  },
};

// Biomes are taken from BARN_IMAGES rather than listed, so a new land biome
// cannot leave the Pigpen with a missing entry.
export const PIGPEN_IMAGES: Record<
  LandBiomeName,
  Record<TemperateSeasonName, Record<number, string>>
> = getKeys(BARN_IMAGES).reduce(
  (images, biome) => ({ ...images, [biome]: PIGPEN_SEASONS }),
  {} as Record<
    LandBiomeName,
    Record<TemperateSeasonName, Record<number, string>>
  >,
);
