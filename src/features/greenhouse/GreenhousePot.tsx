export { default as GREENHOUSE_EMPTY_POT } from "assets/greenhouse/greenhouse_pot.webp";
import grapeSeedling from "assets/greenhouse/grape_seedling.webp";
import grapeGrowing from "assets/greenhouse/grape_growing.webp";
import grapeAlmost from "assets/greenhouse/grape_almost.webp";
import grapeReady from "assets/greenhouse/grape_ready.webp";
import oliveSeedling from "assets/greenhouse/olive_seedling.webp";
import oliveGrowing from "assets/greenhouse/olive_growing.webp";
import oliveAlmost from "assets/greenhouse/olive_almost.webp";
import oliveReady from "assets/greenhouse/olive_ready.webp";
import riceSeedling from "assets/greenhouse/rice_seedling.webp";
import riceGrowing from "assets/greenhouse/rice_growing.webp";
import riceAlmost from "assets/greenhouse/rice_almost.webp";
import riceReady from "assets/greenhouse/rice_ready.webp";
import type { GreenHouseCropName } from "features/game/types/crops";
import type { GreenHouseFruitName } from "features/game/types/fruits";
type Stage = "seedling" | "growing" | "almost" | "ready";
export const PLANT_STAGES: Record<
  GreenHouseCropName | GreenHouseFruitName,
  Record<Stage, string>
> = {
  Grape: {
    seedling: grapeSeedling,
    almost: grapeAlmost,
    growing: grapeGrowing,
    ready: grapeReady,
  },
  Olive: {
    almost: oliveAlmost,
    growing: oliveGrowing,
    ready: oliveReady,
    seedling: oliveSeedling,
  },
  Rice: {
    almost: riceAlmost,
    growing: riceGrowing,
    ready: riceReady,
    seedling: riceSeedling,
  },
};
