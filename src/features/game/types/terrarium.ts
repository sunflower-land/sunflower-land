import type { Dragonling } from "./dragonlings";
import type { UpgradableBuilding } from "./game";

export type Terrarium = UpgradableBuilding & {
  /** By id: Legendary Eggs, incubating and hatched. */
  dragonlings: Record<string, Dragonling>;
};

export const createInitialTerrarium = (): Terrarium => ({
  level: 1,
  dragonlings: {},
});
