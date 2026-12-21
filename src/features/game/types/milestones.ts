import {
  getEncyclopediaFish,
  getFishByType,
  getFlowerBySeed,
} from "features/island/hud/components/codex/lib/utils";
import { KNOWN_IDS } from ".";
import type { BumpkinItem } from "./bumpkin";
import { getKeys } from "lib/object";
import {
  type FishType,
  type FishName,
  FISH,
  type MarineMarvelName,
  CHAPTER_FISH,
} from "./fishing";
import type { InventoryItemName, GameState } from "./game";
import { FLOWERS, type FlowerName, type FlowerSeedName } from "./flowers";
import {
  getCodexSectionItems,
  getFarmBuffEntries,
  getVisibleSections,
} from "./codexSections";
import {
  getCodexSectionProgress,
  hasCodexEntry,
  hasDiscovered,
} from "../lib/codexRegistration";
import { hasFeatureAccess } from "lib/flags";
import { translate } from "lib/i18n/translate";

type FishMilestoneName =
  | "Novice Angler"
  | "Advanced Angler"
  | "Expert Angler"
  | "Fish Encyclopedia"
  | "Master Angler"
  | "Marine Marvel Master"
  | "Deep Sea Diver"
  | "Marine Biologist";

type FlowerMilestoneName =
  | "Sunpetal Savant"
  | "Bloom Big Shot"
  | "Lily Luminary"
  | "Seasonal Sprouter"
  | "Flower Fanatic"
  | "Master Florist"
  | "Petal Perfectionist"
  | "Master Botanist";

type CollectionMilestoneName =
  | "Keen Collector"
  | "Seasoned Collector"
  | "Codex Curator"
  | "Master Collector"
  | "Grand Curator"
  | "Codex Legend";

export type MilestoneName =
  | FishMilestoneName
  | FlowerMilestoneName
  | CollectionMilestoneName;

type MilestoneReward = InventoryItemName | BumpkinItem;

export const isInventoryItemReward = (
  reward: MilestoneReward,
): reward is InventoryItemName => {
  return reward in KNOWN_IDS;
};

export type Milestone = {
  task: string;
  percentageComplete: (args: { game: GameState; now: number }) => number;
  reward: Partial<Record<MilestoneReward, number>>;
  /** Turns on the farm buff instead of giving an item [syncCodexBuff]. */
  startsFarmBuff?: boolean;
};

const FISH_BY_TYPE: Record<FishType, (FishName | MarineMarvelName)[]> =
  getFishByType();

export const FISH_MILESTONES: Record<FishMilestoneName, Milestone> = {
  "Novice Angler": {
    task: translate("quest.basic.fish"),
    percentageComplete: ({ game: { farmActivity } }) => {
      const caughtFish = FISH_BY_TYPE.basic.filter(
        (name) => (farmActivity[`${name} Caught`] ?? 0) >= 1,
      );

      const required = FISH_BY_TYPE.basic.length;

      return Math.min((caughtFish.length / required) * 100, 100);
    },
    reward: {
      "Sunflower Rod": 1,
    },
  },
  "Advanced Angler": {
    task: translate("quest.advanced.fish"),
    percentageComplete: ({ game: { farmActivity } }) => {
      const caughtFish = FISH_BY_TYPE.advanced.filter(
        (name) => (farmActivity[`${name} Caught`] ?? 0) >= 1,
      );

      const required = FISH_BY_TYPE.advanced.length;

      return Math.min((caughtFish.length / required) * 100, 100);
    },
    reward: {
      "Fishing Hat": 1,
    },
  },
  "Expert Angler": {
    task: translate("quest.300.fish"),
    percentageComplete: ({ game: { farmActivity } }) => {
      const totalFishRequired = 300;

      const totalFishCaught = getKeys(FISH).reduce(
        (total, name) => total + (farmActivity[`${name} Caught`] ?? 0),
        0,
      );

      return Math.min((totalFishCaught / totalFishRequired) * 100, 100);
    },
    reward: {
      "Angler Waders": 1,
    },
  },
  "Fish Encyclopedia": {
    task: translate("quest.30.species"),
    percentageComplete: ({ game: { farmActivity } }) => {
      const encyclopediaFish = getEncyclopediaFish();
      const totalFishRequired = 30;

      const totalFishCaught = encyclopediaFish.reduce(
        (total, name) =>
          total + Math.min(farmActivity[`${name} Caught`] ?? 0, 1),
        0,
      );

      return Math.min((totalFishCaught / totalFishRequired) * 100, 100);
    },
    reward: {
      "Bucket O' Worms": 1,
    },
  },
  "Master Angler": {
    task: translate("quest.1500.fish"),
    percentageComplete: ({ game: { farmActivity } }) => {
      const totalFishRequired = 1500;

      const totalFishCaught = getKeys(FISH).reduce(
        (total, name) => total + (farmActivity[`${name} Caught`] ?? 0),
        0,
      );

      return Math.min((totalFishCaught / totalFishRequired) * 100, 100);
    },
    reward: {
      Trident: 1,
    },
  },
  "Marine Marvel Master": {
    task: translate("quest.marine.marvel"),
    percentageComplete: ({ game: { farmActivity } }) => {
      const nonSeasonalMarvels = FISH_BY_TYPE["marine marvel"].filter(
        (marvel) => !Object.keys(CHAPTER_FISH).includes(marvel),
      );

      const totalFishRequired = nonSeasonalMarvels.length;

      const totalFishCaught = nonSeasonalMarvels.reduce(
        (total, name) =>
          total + Math.min(farmActivity[`${name} Caught`] ?? 0, 1),
        0,
      );

      return Math.min((totalFishCaught / totalFishRequired) * 100, 100);
    },
    reward: {
      "Luminous Anglerfish Topper": 1,
    },
  },
  "Deep Sea Diver": {
    task: translate("quest.5.fish"),
    percentageComplete: ({ game: { farmActivity } }) => {
      const encyclopediaFish = getEncyclopediaFish();

      const fishComplete = encyclopediaFish.filter(
        (name) => (farmActivity[`${name} Caught`] ?? 0) >= 5,
        0,
      );

      return (fishComplete.length / encyclopediaFish.length) * 100;
    },
    reward: {
      "Deep Sea Helm": 1,
    },
  },
  "Marine Biologist": {
    task: translate("quest.all.fish"),
    percentageComplete: ({ game: { farmActivity } }) => {
      const encyclopediaFish = getEncyclopediaFish();
      const totalFishRequired = encyclopediaFish.length;

      const totalFishCaught = encyclopediaFish.reduce(
        (total, name) =>
          total + Math.min(farmActivity[`${name} Caught`] ?? 0, 1),
        0,
      );

      return Math.min((totalFishCaught / totalFishRequired) * 100, 100);
    },
    reward: {
      "Radiant Dumbo": 1,
    },
  },
};

const ALL_FLOWERS = getKeys(FLOWERS);
const FLOWERS_BY_SEED = getFlowerBySeed();
const FIRST_SEEDS: FlowerSeedName[] = [
  "Sunpetal Seed",
  "Bloom Seed",
  "Lily Seed",
];
const SEASONAL_FLOWERS = ALL_FLOWERS.filter(
  (name) => !FIRST_SEEDS.includes(FLOWERS[name].seed),
);

const getPercentage = (count: number, required: number) =>
  Math.min((count / required) * 100, 100);

const discoverEach =
  (flowers: FlowerName[]): Milestone["percentageComplete"] =>
  ({ game }) =>
    getPercentage(
      flowers.filter((name) => hasDiscovered(game, name)).length,
      flowers.length,
    );

const harvestFlowers =
  (required: number): Milestone["percentageComplete"] =>
  ({ game: { farmActivity } }) =>
    getPercentage(
      ALL_FLOWERS.reduce(
        (total, name) => total + (farmActivity[`${name} Harvested`] ?? 0),
        0,
      ),
      required,
    );

// PLACEHOLDER: the targets and rewards aren't agreed.
export const FLOWER_MILESTONES: Record<FlowerMilestoneName, Milestone> = {
  "Sunpetal Savant": {
    task: translate("quest.sunpetal.savant"),
    percentageComplete: discoverEach(FLOWERS_BY_SEED["Sunpetal Seed"]),
    reward: { "Treasure Key": 1 },
  },
  "Bloom Big Shot": {
    task: translate("quest.bloom.bigshot"),
    percentageComplete: discoverEach(FLOWERS_BY_SEED["Bloom Seed"]),
    reward: { "Treasure Key": 1 },
  },
  "Lily Luminary": {
    task: translate("quest.lily.luminary"),
    percentageComplete: discoverEach(FLOWERS_BY_SEED["Lily Seed"]),
    reward: { "Treasure Key": 1 },
  },
  "Seasonal Sprouter": {
    task: translate("quest.seasonal.flowers"),
    percentageComplete: discoverEach(SEASONAL_FLOWERS),
    reward: { "Rare Key": 1 },
  },
  "Flower Fanatic": {
    task: translate("quest.300.flowers"),
    percentageComplete: harvestFlowers(300),
    reward: { "Rare Key": 1 },
  },
  "Master Florist": {
    task: translate("quest.1500.flowers"),
    percentageComplete: harvestFlowers(1500),
    reward: { "Luxury Key": 1 },
  },
  "Petal Perfectionist": {
    task: translate("quest.5.flowers"),
    percentageComplete: ({ game: { farmActivity } }) =>
      getPercentage(
        ALL_FLOWERS.filter(
          (name) => (farmActivity[`${name} Harvested`] ?? 0) >= 5,
        ).length,
        ALL_FLOWERS.length,
      ),
    reward: { "Luxury Key": 1 },
  },
  "Master Botanist": {
    task: translate("quest.all.flowers"),
    percentageComplete: discoverEach(ALL_FLOWERS),
    reward: { "Blossom Dumbo": 1 },
  },
};

/** Some items are in two sections, but only count once. */
const getCollectionEntries = (now: number) => [
  ...new Set(
    getVisibleSections(now).flatMap((section) => {
      const { collectibles, wearables } = getCodexSectionItems(section);
      return [...collectibles, ...wearables];
    }),
  ),
];

const collectItems =
  (required: number): Milestone["percentageComplete"] =>
  ({ game, now }) =>
    getPercentage(
      getCollectionEntries(now).filter((name) => hasCodexEntry(game, name))
        .length,
      required,
    );

const completeSections =
  (required: number): Milestone["percentageComplete"] =>
  ({ game, now }) =>
    getPercentage(
      getVisibleSections(now).filter(
        (section) => getCodexSectionProgress(game, section).isComplete,
      ).length,
      required,
    );

// PLACEHOLDER: the targets and rewards aren't agreed.
export const COLLECTION_MILESTONES: Record<CollectionMilestoneName, Milestone> =
  {
    "Keen Collector": {
      task: translate("quest.collect.items", { count: 50 }),
      percentageComplete: collectItems(50),
      reward: { "Treasure Key": 1 },
    },
    "Seasoned Collector": {
      task: translate("quest.collect.items", { count: 150 }),
      percentageComplete: collectItems(150),
      reward: { "Rare Key": 1 },
    },
    "Codex Curator": {
      task: translate("quest.complete.sections", { count: 5 }),
      percentageComplete: completeSections(5),
      reward: { "Rare Key": 1 },
    },
    "Master Collector": {
      task: translate("quest.collect.items", { count: 300 }),
      percentageComplete: collectItems(300),
      reward: { "Luxury Key": 1 },
    },
    "Grand Curator": {
      task: translate("quest.complete.sections", { count: 10 }),
      percentageComplete: completeSections(10),
      reward: { "Luxury Key": 1 },
    },
    "Codex Legend": {
      task: translate("quest.complete.collections"),
      percentageComplete: ({ game, now }) => {
        const entries = getFarmBuffEntries(now);
        return getPercentage(
          entries.filter((name) => hasCodexEntry(game, name)).length,
          entries.length,
        );
      },
      reward: {},
      startsFarmBuff: true,
    },
  };

// All Milestones
export const MILESTONES: Record<MilestoneName, Milestone> = {
  ...FISH_MILESTONES,
  ...FLOWER_MILESTONES,
  ...COLLECTION_MILESTONES,
};

/** The flower and collection milestones arrive with the Archive Island. */
export const isMilestoneAvailable = (name: MilestoneName, game: GameState) =>
  name in FISH_MILESTONES || hasFeatureAccess(game, "ARCHIVE_ISLAND");

export type ExperienceLevel = "Novice" | "Experienced" | "Expert";

/**
 * Helper function to get the experience level of the player for a specific codex category eg. Fishing
 * @param claimed number of milestones claimed
 * @param totalMilestones total number of milestones
 * @returns ExperienceLevel
 */
export const getExperienceLevelForMilestones = (
  claimed: number,
  totalMilestones: number,
) => {
  // Calculate the thresholds as a fraction of the total milestones
  const noviceThreshold: number = totalMilestones * 0.4; // 40% of total milestones
  const experiencedThreshold: number = totalMilestones * 0.7; // 70% of total milestones

  // Check the number of milestones and assign the label accordingly
  if (claimed < noviceThreshold) return "Novice";

  if (claimed < experiencedThreshold) return "Experienced";

  return "Expert";
};

export const MILESTONE_MESSAGES: Record<MilestoneName, string> = {
  "Novice Angler": translate("milestone.noviceAngler"),
  "Advanced Angler": translate("milestone.advancedAngler"),
  "Expert Angler": translate("milestone.expertAngler"),
  "Fish Encyclopedia": translate("milestone.fishEncyclopedia"),
  "Master Angler": translate("milestone.masterAngler"),
  "Marine Marvel Master": translate("milestone.marineMarvelMaster"),
  "Deep Sea Diver": translate("milestone.deepSeaDiver"),
  "Sunpetal Savant": translate("milestone.sunpetalSavant"),
  "Bloom Big Shot": translate("milestone.bloomBigShot"),
  "Lily Luminary": translate("milestone.lilyLuminary"),
  "Marine Biologist": translate("milestone.marineBiologist"),
  "Seasonal Sprouter": translate("milestone.seasonalSprouter"),
  "Flower Fanatic": translate("milestone.flowerFanatic"),
  "Master Florist": translate("milestone.masterFlorist"),
  "Petal Perfectionist": translate("milestone.petalPerfectionist"),
  "Master Botanist": translate("milestone.masterBotanist"),
  "Keen Collector": translate("milestone.keenCollector"),
  "Seasoned Collector": translate("milestone.seasonedCollector"),
  "Codex Curator": translate("milestone.codexCurator"),
  "Master Collector": translate("milestone.masterCollector"),
  "Grand Curator": translate("milestone.grandCurator"),
  "Codex Legend": translate("milestone.codexLegend"),
};
