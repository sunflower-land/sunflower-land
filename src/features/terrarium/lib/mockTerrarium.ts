import mossDragonling from "assets/terrarium/dragonling_moss.png";
import tideDragonling from "assets/terrarium/dragonling_tide.png";
import frostDragonling from "assets/terrarium/dragonling_frost.png";
import emberDragonling from "assets/terrarium/dragonling_ember.png";
import type { HatchedDragonling } from "features/game/types/dragonlings";
import type { EggTier } from "features/game/types/expeditionItems";
import { type Dragged, MAX_TRAITS } from "./dropRefusal";

/**
 * Local mock data for the Terrarium popup. Every value and sum here is a
 * stand-in until the real data source exists; none of the numbers are balance.
 */
export type MockTerrarium = {
  dragonlings: HatchedDragonling[];
  eggs: Record<EggTier, number>;
};

const MOCK_LEVEL_XP = 100;
const MOCK_EGG_XP: Record<EggTier, number> = {
  "Common Dragon Egg": 10,
  "Rare Dragon Egg": 25,
  "Legendary Dragon Egg": 75,
};
/** For each level of the donor. Always less than a full level. */
const MOCK_MERGE_XP = 15;
const MOCK_MAX_XP = (MAX_TRAITS - 1) * MOCK_LEVEL_XP;

const HOUR = 60 * 60 * 1000;
const MOCK_START = new Date("2026-12-01T00:00:00Z").getTime();

/** One trait for each level. */
const mockTraits = (level: number) =>
  Array.from({ length: level }, (_, index) => ({
    id: `mock-trait-${index + 1}`,
    rank: 1,
  }));

const mockHatched = (
  index: number,
  name: string,
  eggTier: EggTier,
  colourway: string,
  experience: number,
): HatchedDragonling => {
  const level = 1 + Math.floor(experience / MOCK_LEVEL_XP);
  const hatchedAt = MOCK_START + index * 24 * HOUR;
  return {
    id: `mock-${index}`,
    farmId: 1,
    eggTier,
    status: "hatched",
    startedAt: MOCK_START,
    readyAt: hatchedAt,
    hatchedAt,
    name,
    traits: mockTraits(level),
    visual: { sprite: "whole", colourway },
    experience,
    level,
  };
};

/**
 * Only as many as the Terrarium's level has room for are shown, so the order
 * puts what is hardest to come across first: from three spaces up, every way
 * a drop can go is there to try.
 */
const MOCK_DRAGONLINGS = [
  mockHatched(1, "Cinder", "Legendary Dragon Egg", "ember", 130),
  mockHatched(2, "Glacier", "Legendary Dragon Egg", "frost", MOCK_MAX_XP),
  mockHatched(3, "Fern", "Common Dragon Egg", "moss", 40),
  mockHatched(4, "Ripple", "Rare Dragon Egg", "tide", 220),
  mockHatched(5, "Clover", "Common Dragon Egg", "moss", 390),
  mockHatched(6, "Brook", "Rare Dragon Egg", "tide", 470),
];

export const createMockTerrarium = (capacity: number): MockTerrarium => ({
  dragonlings: MOCK_DRAGONLINGS.slice(0, capacity),
  eggs: {
    "Common Dragon Egg": 12,
    "Rare Dragon Egg": 5,
    "Legendary Dragon Egg": 2,
  },
});

/** Progress through the current level. The top level reads as full. */
export const getMockProgress = ({ experience, level }: HatchedDragonling) => ({
  level,
  xp: experience - (Math.min(level, MAX_TRAITS - 1) - 1) * MOCK_LEVEL_XP,
  needed: MOCK_LEVEL_XP,
});

/** How many Eggs it takes to fill `receiver` up, or all of them if fewer. */
export const getMockMaxEggs = (
  { eggs }: MockTerrarium,
  tier: EggTier,
  receiver: HatchedDragonling,
) =>
  Math.min(
    eggs[tier],
    Math.ceil((MOCK_MAX_XP - receiver.experience) / MOCK_EGG_XP[tier]),
  );

/** `receiver` once it has taken `amount` of what was dropped on it. */
export const getMockResult = (
  dragged: Dragged,
  receiver: HatchedDragonling,
  amount: number,
): HatchedDragonling => {
  const gained =
    dragged.type === "egg"
      ? MOCK_EGG_XP[dragged.tier] * amount
      : MOCK_MERGE_XP * dragged.dragonling.level;
  const experience = Math.min(receiver.experience + gained, MOCK_MAX_XP);
  const level = 1 + Math.floor(experience / MOCK_LEVEL_XP);
  return { ...receiver, experience, level, traits: mockTraits(level) };
};

export const applyMockDrop = (
  { dragonlings, eggs }: MockTerrarium,
  dragged: Dragged,
  receiver: HatchedDragonling,
  amount: number,
): MockTerrarium => ({
  dragonlings: dragonlings
    .filter(({ id }) => dragged.type === "egg" || id !== dragged.dragonling.id)
    .map((dragonling) =>
      dragonling.id === receiver.id
        ? getMockResult(dragged, receiver, amount)
        : dragonling,
    ),
  eggs:
    dragged.type === "egg"
      ? { ...eggs, [dragged.tier]: eggs[dragged.tier] - amount }
      : eggs,
});

/** Placeholder art: sprite id, then colourway id. */
const MOCK_DRAGONLING_ART: Record<string, Record<string, string>> = {
  whole: {
    moss: mossDragonling,
    tide: tideDragonling,
    frost: frostDragonling,
    ember: emberDragonling,
  },
};

export const getDragonlingArt = ({ visual }: HatchedDragonling) =>
  MOCK_DRAGONLING_ART[visual.sprite][visual.colourway];
