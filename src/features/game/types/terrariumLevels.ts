// Both repos keep this file byte-identical.

type TerrariumLevel = {
  /** Spaces, shared by Dragonlings and incubating Eggs. */
  capacity: number;
  /** How many of those spaces can hold an incubating Egg at once. */
  incubatorSlots: number;
};

// TODO: placeholders until balancing, but for the top capacity of 6.
export const TERRARIUM_LEVELS: Record<number, TerrariumLevel> = {
  1: { capacity: 2, incubatorSlots: 1 },
  2: { capacity: 3, incubatorSlots: 1 },
  3: { capacity: 4, incubatorSlots: 2 },
  4: { capacity: 5, incubatorSlots: 2 },
  5: { capacity: 6, incubatorSlots: 2 },
};

export const getTerrariumCapacity = (level: number) =>
  TERRARIUM_LEVELS[level].capacity;

export const getTerrariumIncubatorSlots = (level: number) =>
  TERRARIUM_LEVELS[level].incubatorSlots;
