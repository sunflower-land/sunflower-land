import type { Dragonling } from "./dragonlings";

export type Terrarium = {
  level: number;
  /** By id: Legendary Eggs, incubating and hatched. */
  dragonlings: Record<string, Dragonling>;
};

export const createInitialTerrarium = (): Terrarium => ({
  level: 1,
  dragonlings: {},
});
