import { CHAPTERS, hasChapterStarted, type ChapterName } from "./chapters";
import {
  CHAPTER_COLLECTIONS,
  getChapterCollectionForDisplay,
  getChapterItemSource,
} from "./collections";
import {
  EVENT_COLLECTIONS,
  getEventCollectionForDisplay,
  type EventCollectionName,
} from "./eventCollections";
import type { InventoryItemName } from "./game";
import { CRUSTACEANS, type CrustaceanName } from "./crustaceans";
import type { FISH, FishType } from "./fishing";
import type { FlowerName, FlowerSeedName } from "./flowers";
import {
  getFishByType,
  getFlowerBySeed,
} from "features/island/hud/components/codex/lib/utils";
import { getKeys } from "lib/object";

/** One panel of the Codex collections: a chapter or an event. */
export type CollectionSection = ChapterName | EventCollectionName;

const FISH_SECTIONS = {
  basic: "Basic Fish",
  advanced: "Advanced Fish",
  expert: "Expert Fish",
  "marine marvel": "Marine Marvels",
  chapter: "Chapter Fish",
} as const satisfies Record<FishType, string>;

/** One group on the Codex's Fish or Flowers page. */
export type DiscoverySection =
  | (typeof FISH_SECTIONS)[FishType]
  | "Crustaceans"
  | FlowerSeedName;

/** Every part of the Codex that pays when it is complete. */
export type CodexSection = CollectionSection | DiscoverySection;

export type CodexSectionReward = Partial<Record<InventoryItemName, number>>;

export const isEventSection = (
  section: CodexSection,
): section is EventCollectionName => section in EVENT_COLLECTIONS;

export const COLLECTION_SECTIONS: CollectionSection[] = [
  ...getKeys(CHAPTER_COLLECTIONS),
  ...getKeys(EVENT_COLLECTIONS),
];

/** The chapters and events the Codex shows: a chapter joins when it starts. */
export const getVisibleSections = (now: number) =>
  COLLECTION_SECTIONS.filter(
    (section) => isEventSection(section) || hasChapterStarted(section, now),
  );

export type Discovery = keyof typeof FISH | CrustaceanName | FlowerName;

const FISH_BY_TYPE = getFishByType();

export const getFishCodexSection = (type: FishType) => FISH_SECTIONS[type];

const DISCOVERIES: Record<DiscoverySection, Discovery[]> = {
  "Basic Fish": FISH_BY_TYPE.basic,
  "Advanced Fish": FISH_BY_TYPE.advanced,
  "Expert Fish": FISH_BY_TYPE.expert,
  "Marine Marvels": FISH_BY_TYPE["marine marvel"],
  "Chapter Fish": FISH_BY_TYPE.chapter,
  Crustaceans: [...CRUSTACEANS],
  ...getFlowerBySeed(),
};

export const DISCOVERY_SECTIONS = getKeys(DISCOVERIES);

export const CODEX_SECTIONS: CodexSection[] = [
  ...COLLECTION_SECTIONS,
  ...DISCOVERY_SECTIONS,
];

export const isDiscoverySection = (
  section: CodexSection,
): section is DiscoverySection => section in DISCOVERIES;

/** The fish, crustaceans or flowers shown in a group. */
export const getDiscoveries = (section: DiscoverySection) =>
  DISCOVERIES[section];

/** The entries shown in a chapter or event of the Codex. */
export const getCodexSectionItems = (section: CollectionSection) =>
  isEventSection(section)
    ? getEventCollectionForDisplay(section)
    : getChapterCollectionForDisplay(section);

/**
 * How long after a chapter ends the farm buff starts needing its auction items,
 * so players have time to earn their Archive Tickets. PLACEHOLDER length.
 */
export const AUCTION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

const getAuctionItemsDueAt = (chapter: ChapterName) =>
  CHAPTERS[chapter].endDate.getTime() + AUCTION_GRACE_MS;

/**
 * Every entry the farm buff needs. Auction items are few and can't be traded
 * until their chapter ends, so they are left out until the grace period is over.
 */
export const getFarmBuffEntries = (now: number) => [
  // Some items are in two sections, but only count once
  ...new Set(
    getVisibleSections(now).flatMap((section) => {
      const { collectibles, wearables } = getCodexSectionItems(section);
      if (isEventSection(section) || now >= getAuctionItemsDueAt(section)) {
        return [...collectibles, ...wearables];
      }

      return [
        ...collectibles.filter(
          (name) =>
            getChapterItemSource(section, name, "collectible").source !==
            "auctioneer",
        ),
        ...wearables.filter(
          (name) =>
            getChapterItemSource(section, name, "wearable").source !==
            "auctioneer",
        ),
      ];
    }),
  ),
];

/** The known times ahead when the farm buff will need more entries. */
export const getFarmBuffChanges = (now: number) =>
  getKeys(CHAPTER_COLLECTIONS)
    .flatMap((chapter) => [
      CHAPTERS[chapter].startDate.getTime(),
      getAuctionItemsDueAt(chapter),
    ])
    .filter((time) => time > now)
    .sort((a, b) => a - b);

/**
 * The more entries a section has, the rarer its key. PLACEHOLDER: the cut-offs
 * aren't agreed. Rarest first; the first one a section is big enough for wins.
 */
const KEY_TIERS: { entries: number; key: InventoryItemName }[] = [
  { entries: 33, key: "Luxury Key" },
  { entries: 25, key: "Rare Key" },
  { entries: 0, key: "Treasure Key" },
];

/**
 * For a section that is harder (or easier) than its size suggests: what is set
 * here replaces the reward from KEY_TIERS.
 */
const SECTION_REWARDS: Partial<Record<CollectionSection, CodexSectionReward>> =
  {};

/**
 * PLACEHOLDER: what each fish and flower group pays. Groups not listed pay
 * DISCOVERY_REWARD.
 */
const DISCOVERY_REWARDS: Partial<Record<DiscoverySection, CodexSectionReward>> =
  {
    "Expert Fish": { "Rare Key": 1 },
    "Marine Marvels": { "Rare Key": 1 },
    "Chapter Fish": { "Luxury Key": 1 },
  };
const DISCOVERY_REWARD: CodexSectionReward = { "Treasure Key": 1 };

export function getCodexSectionReward(
  section: CodexSection,
): CodexSectionReward {
  if (isDiscoverySection(section)) {
    return DISCOVERY_REWARDS[section] ?? DISCOVERY_REWARD;
  }

  const override = SECTION_REWARDS[section];
  if (override) return override;

  const { collectibles, wearables } = getCodexSectionItems(section);
  const total = collectibles.length + wearables.length;
  const tier = KEY_TIERS.find(({ entries }) => total >= entries);

  return tier ? { [tier.key]: 1 } : {};
}
