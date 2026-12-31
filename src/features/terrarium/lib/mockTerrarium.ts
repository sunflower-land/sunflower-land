import mossDragonling from "assets/terrarium/dragonling_moss.png";
import tideDragonling from "assets/terrarium/dragonling_tide.png";
import frostDragonling from "assets/terrarium/dragonling_frost.png";
import emberDragonling from "assets/terrarium/dragonling_ember.png";
import type {
  DragonlingTrait,
  HatchedDragonling,
} from "features/game/types/dragonlings";
import {
  type DragonlingTraitId,
  MAX_DRAGONLING_TRAITS,
} from "features/game/types/dragonlingTraits";
import { EGG_INCUBATION_TIMES } from "features/game/types/eggIncubation";
import type { EggTier } from "features/game/types/expeditionItems";
import type { Dragged } from "./dropRefusal";
import type { TerrariumContents } from "./terrariumContents";

/**
 * Local mock data for the Terrarium popup. Every value and sum here is a
 * stand-in until the real data source exists; none of the numbers are balance.
 */
export type MockTerrarium = TerrariumContents;

const MOCK_LEVEL_XP = 100;
const MOCK_EGG_XP: Record<EggTier, number> = {
  "Common Dragon Egg": 10,
  "Rare Dragon Egg": 25,
  "Legendary Dragon Egg": 75,
};
/** For each level of the donor. Always less than a full level. */
const MOCK_MERGE_XP = 15;
const MOCK_MAX_XP = (MAX_DRAGONLING_TRAITS - 1) * MOCK_LEVEL_XP;

const HOUR = 60 * 60 * 1000;
const MOCK_START = new Date("2026-12-01T00:00:00Z").getTime();

const MOCK_TRAITS: DragonlingTraitId[] = [
  "sandscale",
  "fanged",
  "leafy",
  "horned",
  "spiny",
  "speckled",
];

/** One trait for each level. */
const mockTraits = (level: number): DragonlingTrait[] =>
  MOCK_TRAITS.slice(0, level).map((id) => ({ id, rank: 1 }));

const mockHatched = (
  index: number,
  name: string,
  eggTier: EggTier,
  head: string,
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
    visual: {
      colours: { head, wings: "8b9bb4", horns: "e8b796", spikes: "f6757a" },
    },
    experience,
    level,
  };
};

/** The head colour that stands for each placeholder image. */
const MOCK_HEADS = {
  moss: "63c74d",
  tide: "0099db",
  frost: "2ce8f5",
  ember: "e43b44",
};

/** What is hardest to come across comes first, as only the first few show. */
const MOCK_DRAGONLINGS = [
  mockHatched(1, "Cinder", "Legendary Dragon Egg", MOCK_HEADS.ember, 130),
  mockHatched(
    2,
    "Glacier",
    "Legendary Dragon Egg",
    MOCK_HEADS.frost,
    MOCK_MAX_XP,
  ),
  mockHatched(3, "Fern", "Common Dragon Egg", MOCK_HEADS.moss, 40),
  mockHatched(4, "Ripple", "Rare Dragon Egg", MOCK_HEADS.tide, 220),
];

/**
 * How many there are at each level of the Terrarium. The room left over makes
 * every way of starting an Egg reachable: levels 3 and 5 take two at once,
 * level 4 is full after one, and at level 5 the dome fills up first.
 */
const MOCK_DRAGONLING_COUNT: Record<number, number> = {
  1: 1,
  2: 2,
  3: 2,
  4: 4,
  5: 3,
};

/** By farm, until the page reloads, so that Eggs go on incubating. */
const terrariums = new Map<number, MockTerrarium>();

export const getMockTerrarium = (
  farmId: number,
  level: number,
): MockTerrarium => {
  const saved = terrariums.get(farmId);
  if (saved) return saved;

  const terrarium: MockTerrarium = {
    dragonlings: MOCK_DRAGONLINGS.slice(0, MOCK_DRAGONLING_COUNT[level]),
    incubating: [],
    eggs: {
      "Common Dragon Egg": 12,
      "Rare Dragon Egg": 5,
      "Legendary Dragon Egg": 2,
    },
  };
  // From the first look, so that an upgrade never makes a Dragonling vanish.
  saveMockTerrarium(farmId, terrarium);
  return terrarium;
};

export const saveMockTerrarium = (farmId: number, terrarium: MockTerrarium) => {
  terrariums.set(farmId, terrarium);
};

/** Moves an Egg into the dome. Its cost is not taken. */
export const startMockIncubation = (
  terrarium: MockTerrarium,
  farmId: number,
  eggTier: EggTier,
): MockTerrarium => {
  const startedAt = Date.now();
  return {
    ...terrarium,
    eggs: { ...terrarium.eggs, [eggTier]: terrarium.eggs[eggTier] - 1 },
    incubating: [
      ...terrarium.incubating,
      {
        id: `mock-egg-${startedAt}`,
        farmId,
        eggTier,
        status: "incubating",
        startedAt,
        readyAt: startedAt + EGG_INCUBATION_TIMES[eggTier],
      },
    ],
  };
};

/** Progress through the current level. The top level reads as full. */
export const getMockProgress = ({ experience, level }: HatchedDragonling) => ({
  level,
  xp:
    experience -
    (Math.min(level, MAX_DRAGONLING_TRAITS - 1) - 1) * MOCK_LEVEL_XP,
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
  terrarium: MockTerrarium,
  dragged: Dragged,
  receiver: HatchedDragonling,
  amount: number,
): MockTerrarium => ({
  ...terrarium,
  dragonlings: terrarium.dragonlings
    .filter(({ id }) => dragged.type === "egg" || id !== dragged.dragonling.id)
    .map((dragonling) =>
      dragonling.id === receiver.id
        ? getMockResult(dragged, receiver, amount)
        : dragonling,
    ),
  eggs:
    dragged.type === "egg"
      ? {
          ...terrarium.eggs,
          [dragged.tier]: terrarium.eggs[dragged.tier] - amount,
        }
      : terrarium.eggs,
});

/** Placeholder art, by head colour. */
const MOCK_DRAGONLING_ART: Record<string, string> = {
  [MOCK_HEADS.moss]: mossDragonling,
  [MOCK_HEADS.tide]: tideDragonling,
  [MOCK_HEADS.frost]: frostDragonling,
  [MOCK_HEADS.ember]: emberDragonling,
};

/** A look with no placeholder image of its own shows the first one. */
export const getDragonlingArt = ({ visual }: HatchedDragonling): string =>
  MOCK_DRAGONLING_ART[visual?.colours?.head] ?? mossDragonling;
