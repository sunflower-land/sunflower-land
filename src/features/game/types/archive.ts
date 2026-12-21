import type { ChapterBanner } from "./chapters";
import {
  getChapterCollectionForDisplay,
  getChapterItemSource,
} from "./collections";
import { getEventCollectionForDisplay } from "./eventCollections";
import { BUMPKIN_ITEM_BUFF_LABELS } from "./bumpkinItemBuffs";
import {
  WEARABLE_REPLICAS,
  type WearableReplicaName,
} from "./wearableReplicas";
import type { ArchiveEventName } from "./archiveEvents";
import type { CodexSection } from "./codexSections";
import Decimal from "decimal.js-light";
import {
  CHAPTER_MAP_PIECE_TRIGGERS,
  FISH,
  MAP_PIECE_CHAPTERS,
  type FishName,
  type MapPieceFishTrigger,
  type MarineMarvelName,
} from "./fishing";
import { CHAPTERS, type ChapterName } from "./chapters";
import type { GameState, InventoryItemName, TemperateSeasonName } from "./game";
import type { BumpkinItem } from "./bumpkin";
import { trackFarmActivity } from "./farmActivity";
import { INVENTORY_RELEASES } from "./withdrawables";
import { REPLICAS, type ReplicaName } from "./replicas";
import {
  ARCHIVE_EVENTS,
  getActiveArchiveEvents,
  type ArchiveEventRun,
} from "./archiveEvents";
import { getKeys, getObjectEntries } from "lib/object";
import { hasFeatureAccess } from "lib/flags";
import {
  getAscensionLevel,
  meetsLevelRequirement,
  type LevelRequirement,
} from "../lib/level";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export { REPLICAS, type ReplicaName };

export const isReplica = (name: string): name is ReplicaName =>
  name in REPLICAS;

export const getReplica = (
  original: InventoryItemName,
): ReplicaName | undefined => {
  const replica = `${original} Replica`;
  return isReplica(replica) ? replica : undefined;
};

/**
 * PLACEHOLDER BALANCE - set real values before launch. Two targets are agreed:
 * - A full day earns 30 tickets: 10 from casts, 10 from the delivery and 10
 *   from the chores.
 * - Buying everything takes about 9 months of full days.
 */
export const ARCHIVE_PLACEHOLDERS = {
  DAILY_CASTS: 10,
  /** How many marvels can be found at a time. Changes every day. */
  MARVELS_AVAILABLE: 3,
  TICKETS_PER_CATCH: 1,
  /** Share of the marvel's lowest chapter odds (the spec's upper limit). */
  ODDS_MULTIPLIER: 0.5,
  /** The fish from before map pieces have no chapter odds to halve. */
  OLDER_FISH_ODDS: 0.0025,
  MAP_SHARD_PRICE: 5,
  BANNER_TICKET_PRICE: 10,
  /**
   * Replicas of wearables, by how the original was earned. They always cost
   * more than collectibles.
   */
  WEARABLE_PRICES: {
    /** Anything from an event. */
    event: 20,
    /** Cosmetics from a chapter's shop. */
    standard: 25,
    /** Chapter track, VIP gifts, and anything whose original has a boost. */
    special: 30,
    /** Won in a chapter auction. */
    auction: 40,
  },
  ORDER_TICKETS: 10,
  CHORE_TICKETS: 5,
  /** Collectibles. */
  SHOP_PRICES: {
    replica: 10,
    /** Untradable items that return as themselves, boost included. */
    original: 15,
  },
};

export const MAP_PIECES_REQUIRED = 9;

type OlderFish = { chapter: ChapterName; foundWith: FishName };

/**
 * These were caught straight from the water, before map pieces existed. The
 * Archive gives them map pieces too, from fish that are around in every season.
 * PLACEHOLDER: which fish finds which map isn't agreed.
 */
const OLDER_FISH: Partial<Record<MarineMarvelName, OlderFish>> = {
  "Crimson Carp": { chapter: "Spring Blossom", foundWith: "Red Snapper" },
  "Battle Fish": { chapter: "Clash of Factions", foundWith: "Tuna" },
  "Lemon Shark": { chapter: "Pharaoh's Treasure", foundWith: "Red Snapper" },
  "Longhorn Cowfish": { chapter: "Bull Run", foundWith: "Tuna" },
  Jellyfish: { chapter: "Winds of Change", foundWith: "Red Snapper" },
  "Pink Dolphin": { chapter: "Great Bloom", foundWith: "Tuna" },
  Poseidon: { chapter: "Better Together", foundWith: "Red Snapper" },
};

/**
 * Every chapter fish, oldest first. Each one joins the Archive by itself when
 * its chapter ends.
 */
export const ARCHIVE_MARVELS: MarineMarvelName[] = [
  ...getKeys(OLDER_FISH),
  "Super Star",
  "Giant Isopod",
  "Nautilus",
  "Dollocaris",
  "Deep Sea Pig",
  "Deep Sea Slug",
  "Crystal Shrimp",
  "Crocodile",
  "Dumbo Octopus",
  "Seahorse Dad",
  "Manatee",
  "Betta",
  "Macropinna",
];

/**
 * What fills Codex collectibles from the shop. Tradable items and beds only
 * return as replicas; other untradable ones, such as monuments, as themselves.
 * Marvels are fished and banners have their own ticket, so both are left out.
 */
const getShopItems = (collectibles: InventoryItemName[]): InventoryItemName[] =>
  collectibles.flatMap((name) => {
    if (ARCHIVE_MARVELS.includes(name as MarineMarvelName)) return [];
    if (name.endsWith(" Banner")) return [];

    const replica = getReplica(name);
    if (replica) return [replica];

    return INVENTORY_RELEASES[name]?.tradeAt ? [] : [name];
  });

/** The collectibles an event brings back, from every year it has run. */
export const getArchiveEventItems = (
  event: ArchiveEventName,
): InventoryItemName[] =>
  getShopItems(
    ARCHIVE_EVENTS[event].collections.flatMap(
      (collection) => getEventCollectionForDisplay(collection).collectibles,
    ),
  );

const hasChapterEnded = (chapter: ChapterName, now: number) =>
  now >= CHAPTERS[chapter].endDate.getTime();

const getMarvelChapter = (marvel: MarineMarvelName) =>
  OLDER_FISH[marvel]?.chapter ?? MAP_PIECE_CHAPTERS[marvel];

/** A marvel joins the archive by itself once its chapter has ended. */
export function isArchivedMarvel(marvel: MarineMarvelName, now: number) {
  const chapter = getMarvelChapter(marvel);
  return (
    ARCHIVE_MARVELS.includes(marvel) &&
    !!chapter &&
    hasChapterEnded(chapter, now)
  );
}

export const getArchivedMarvels = (now: number) =>
  ARCHIVE_MARVELS.filter((marvel) => isArchivedMarvel(marvel, now));

export type ArchiveShopChapter = {
  chapter: ChapterName;
  items: InventoryItemName[];
  /** The chapter's fish, whose map shards are sold. */
  marvels: MarineMarvelName[];
  wearables: WearableReplicaName[];
  /** The chapter's banner, if it has a Codex entry to mark as collected. */
  banner?: ChapterBanner;
};

const WEARABLE_REPLICA_NAMES = getKeys(WEARABLE_REPLICAS);

const getReplicasOf = (wearables: BumpkinItem[]) =>
  WEARABLE_REPLICA_NAMES.filter((replica) =>
    wearables.includes(WEARABLE_REPLICAS[replica]),
  );

/** The wearables an event brings back, from every year it has run. */
export const getArchiveEventWearables = (event: ArchiveEventName) =>
  getReplicasOf(
    ARCHIVE_EVENTS[event].collections.flatMap(
      (collection) => getEventCollectionForDisplay(collection).wearables,
    ),
  );

const getCodexBanner = (chapter: ChapterName): ChapterBanner | undefined => {
  const banner: ChapterBanner = `${chapter} Banner`;
  const { collectibles } = getChapterCollectionForDisplay(chapter);
  return collectibles.includes(banner) ? banner : undefined;
};

/** What the shop sells from each ended chapter, newest chapter first. */
export const getArchiveShop = (now: number): ArchiveShopChapter[] =>
  getKeys(CHAPTERS)
    .filter((chapter) => hasChapterEnded(chapter, now))
    .map((chapter) => ({
      chapter,
      items: getShopItems(getChapterCollectionForDisplay(chapter).collectibles),
      marvels: ARCHIVE_MARVELS.filter(
        (marvel) => getMarvelChapter(marvel) === chapter,
      ),
      wearables: getReplicasOf(
        getChapterCollectionForDisplay(chapter).wearables,
      ),
      banner: getCodexBanner(chapter),
    }))
    .filter(({ items, marvels }) => items.length + marvels.length > 0)
    .sort(
      (a, b) =>
        CHAPTERS[b.chapter].startDate.getTime() -
        CHAPTERS[a.chapter].startDate.getTime(),
    );

/** The item's price in tickets, or undefined when it isn't sold right now. */
export function getArchivePrice({
  name,
  game,
  now,
}: {
  name: InventoryItemName;
  game: GameState;
  now: number;
}): number | undefined {
  const isSold =
    getArchiveShop(now).some(({ items }) => items.includes(name)) ||
    getActiveArchiveEvents({ game, now }).some((event) =>
      getArchiveEventItems(event.name).includes(name),
    );
  if (!isSold) return undefined;

  const { replica, original } = ARCHIVE_PLACEHOLDERS.SHOP_PRICES;
  return isReplica(name) ? replica : original;
}

/**
 * Why a player can't buy an item again. Same rules as the Chapter Shop: each
 * item is sold once, and an original can't be bought by someone holding one.
 */
export function getArchivePurchaseLimit({
  name,
  game,
}: {
  name: InventoryItemName | WearableReplicaName;
  game: GameState;
}): "Already bought" | "Already owned" | undefined {
  if (game.archive?.boughtAt?.[name]) return "Already bought";

  const isHeld = !!game.inventory[name as InventoryItemName]?.gt(0);
  return isHeld && !isReplica(name) ? "Already owned" : undefined;
}

/** Remembers a purchase, so it can't be repeated. Call inside `produce`. */
export function trackArchivePurchase({
  name,
  game,
  now,
}: {
  name: InventoryItemName | WearableReplicaName;
  game: GameState;
  now: number;
}) {
  game.archive ??= makeArchive();
  game.archive.boughtAt = { ...game.archive.boughtAt, [name]: now };
}

/** A wearable replica's price, or undefined when it isn't sold right now. */
export function getArchiveWearablePrice({
  name,
  game,
  now,
}: {
  name: WearableReplicaName;
  game: GameState;
  now: number;
}): number | undefined {
  const { event, standard, special, auction } =
    ARCHIVE_PLACEHOLDERS.WEARABLE_PRICES;

  const chapter = getArchiveShop(now).find(({ wearables }) =>
    wearables.includes(name),
  )?.chapter;
  const isInEvent = getActiveArchiveEvents({ game, now }).some((run) =>
    getArchiveEventWearables(run.name).includes(name),
  );
  if (!chapter) return isInEvent ? event : undefined;

  const original = WEARABLE_REPLICAS[name];
  const { source } = getChapterItemSource(chapter, original, "wearable");
  if (source === "auctioneer") return auction;

  const isSpecial =
    source === "track" ||
    source === "vipGift" ||
    !!BUMPKIN_ITEM_BUFF_LABELS[original]?.length;
  return isSpecial ? special : standard;
}

type ArchiveTrigger = {
  fish: FishName;
  marvel: MarineMarvelName;
  odds: number;
};

function getAllTriggers(): ArchiveTrigger[] {
  const chapterTriggers = getKeys(CHAPTER_MAP_PIECE_TRIGGERS).flatMap(
    (chapter) =>
      getObjectEntries(
        (CHAPTER_MAP_PIECE_TRIGGERS[chapter] ?? {}) as Partial<
          Record<FishName, MapPieceFishTrigger>
        >,
      ).flatMap(([fish, trigger]) => (trigger ? [{ fish, ...trigger }] : [])),
  );

  const lowestOdds = (marvel: MarineMarvelName) =>
    Math.min(
      ...chapterTriggers
        .filter((trigger) => trigger.marvel === marvel)
        .map(({ odds }) => odds),
    );

  return [
    ...chapterTriggers.map(({ fish, marvel }) => ({
      fish,
      marvel,
      odds: lowestOdds(marvel) * ARCHIVE_PLACEHOLDERS.ODDS_MULTIPLIER,
    })),
    ...getObjectEntries(OLDER_FISH).flatMap(([marvel, older]) =>
      older
        ? [
            {
              fish: older.foundWith,
              marvel,
              odds: ARCHIVE_PLACEHOLDERS.OLDER_FISH_ODDS,
            },
          ]
        : [],
    ),
  ];
}

/**
 * The fish in the Marvel Archive's waters in a season: everything a Fishing
 * Lure catches then. Not all of them find map pieces.
 */
export const getArchiveFish = (season: TemperateSeasonName): FishName[] =>
  getKeys(FISH).filter((name): name is FishName => {
    const { type, seasons, baits } = FISH[name];
    return (
      type !== "chapter" &&
      type !== "marine marvel" &&
      seasons.includes(season) &&
      baits.includes("Fishing Lure")
    );
  });

/**
 * The fish that can find map pieces this season, and the marvels each one
 * leads to. A fish can lead to several marvels.
 */
export function getArchiveTriggers({
  season,
  now,
}: {
  season: TemperateSeasonName;
  now: number;
}): Partial<Record<FishName, MapPieceFishTrigger[]>> {
  const inWater = getArchiveFish(season);

  return getAllTriggers()
    .filter(
      ({ fish, marvel }) =>
        isArchivedMarvel(marvel, now) && inWater.includes(fish),
    )
    .reduce<Partial<Record<FishName, MapPieceFishTrigger[]>>>(
      (triggers, { fish, marvel, odds }) => ({
        ...triggers,
        [fish]: [...(triggers[fish] ?? []), { marvel, odds }],
      }),
      {},
    );
}

/** The archived marvels a season's fish lead to. */
export function getSeasonMarvels(args: {
  season: TemperateSeasonName;
  now: number;
}): MarineMarvelName[] {
  const triggers = Object.values(getArchiveTriggers(args)).flat();

  return ARCHIVE_MARVELS.filter((name) =>
    triggers.some((trigger) => trigger?.marvel === name),
  );
}

/**
 * The few marvels whose map pieces can be found today: the next ones in the
 * season's list each UTC day, the same for everyone.
 */
export function getAvailableMarvels(args: {
  season: TemperateSeasonName;
  now: number;
}): MarineMarvelName[] {
  const marvels = getSeasonMarvels(args);
  const { MARVELS_AVAILABLE } = ARCHIVE_PLACEHOLDERS;

  if (marvels.length <= MARVELS_AVAILABLE) return marvels;

  const start = Math.floor(args.now / DAY_MS) * MARVELS_AVAILABLE;

  return Array.from(
    { length: MARVELS_AVAILABLE },
    (_, index) => marvels[(start + index) % marvels.length],
  );
}

/**
 * Every map piece that can be found right now: the day's marvels, plus the
 * fish of any running events.
 */
export function getArchiveMapTriggers({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): Partial<Record<FishName, MapPieceFishTrigger[]>> {
  const { season } = game.season;
  const eventTriggers = getActiveArchiveEvents({ game, now }).flatMap(
    ({ name }) => getObjectEntries(ARCHIVE_EVENTS[name].marvels),
  );
  const eventMarvels = eventTriggers.map(([marvel]) => marvel);
  const available = getAvailableMarvels({ season, now }).filter(
    (marvel) => !eventMarvels.includes(marvel),
  );

  const triggers: Partial<Record<FishName, MapPieceFishTrigger[]>> = {};
  getObjectEntries(getArchiveTriggers({ season, now })).forEach(
    ([fish, options]) => {
      const today = options?.filter(({ marvel }) => available.includes(marvel));
      if (today?.length) triggers[fish] = today;
    },
  );
  eventTriggers.forEach(([marvel, trigger]) => {
    if (!trigger) return;
    const { foundWith, odds } = trigger;
    triggers[foundWith] = [...(triggers[foundWith] ?? []), { marvel, odds }];
  });

  return triggers;
}

/** When the season, and with it the fish in the Archive, next changes. */
export function getArchiveSeasonEnd(game: GameState, now: number) {
  const { startedAt } = game.season;
  const weeks = Math.floor((now - startedAt) / WEEK_MS) + 1;

  return startedAt + Math.max(1, weeks) * WEEK_MS;
}

/**
 * A map finished during the marvel's own chapter keeps its original reward,
 * however late it is claimed. Only the archive adds pieces after that, so any
 * full map it didn't finish was finished in time.
 */
const isArchiveMap = ({
  marvel,
  game,
  now,
}: {
  marvel: MarineMarvelName;
  game: GameState;
  now: number;
}) =>
  hasFeatureAccess(game, "ARCHIVE_ISLAND") &&
  isArchivedMarvel(marvel, now) &&
  !!game.archive?.mapsCompletedAt?.[marvel];

/** The level the chapter button starts pulsing at, so both open together. */
export const ARCHIVE_ISLAND_LEVEL: LevelRequirement = {
  ascension: 0,
  level: 3,
};

/** Whether the farm may travel to the Archive Island. */
export const hasArchiveIslandAccess = (game: GameState): boolean =>
  hasFeatureAccess(game, "ARCHIVE_ISLAND") &&
  meetsLevelRequirement(
    getAscensionLevel({
      experience: game.bumpkin.experience ?? 0,
      ascensionLevel: game.island.ascensionLevel ?? 0,
    }),
    ARCHIVE_ISLAND_LEVEL,
  );

/** Adds map pieces found or bought in the archive. Call inside `produce`. */
export function addArchiveMapPieces({
  marvel,
  amount,
  game,
  now,
}: {
  marvel: MarineMarvelName;
  amount: number;
  game: GameState;
  now: number;
}) {
  const before = game.farmActivity[`${marvel} Map Piece Found`] ?? 0;

  game.farmActivity = trackFarmActivity(
    `${marvel} Map Piece Found`,
    game.farmActivity,
    new Decimal(amount),
  );

  if (before < MAP_PIECES_REQUIRED && before + amount >= MAP_PIECES_REQUIRED) {
    game.archive ??= makeArchive();
    game.archive.mapsCompletedAt = {
      ...game.archive.mapsCompletedAt,
      [marvel]: now,
    };
  }
}

/** What catching a marvel pays: archived tradable marvels give a replica. */
export function getMarvelReward({
  marvel,
  game,
  now,
}: {
  marvel: MarineMarvelName;
  game: GameState;
  now: number;
}): InventoryItemName {
  if (
    !isArchiveMap({ marvel, game, now }) ||
    !INVENTORY_RELEASES[marvel]?.tradeAt
  ) {
    return marvel;
  }

  return getReplica(marvel) ?? marvel;
}

/** A marvel with a full map that hasn't been caught, from this wharf's list. */
export function getReadyMarvel({
  game,
  marvels,
}: {
  game: GameState;
  marvels: MarineMarvelName[];
}) {
  return marvels.find(
    (marvel) =>
      !game.farmActivity[`${marvel} Caught`] &&
      (game.farmActivity[`${marvel} Map Piece Found`] ?? 0) >=
        MAP_PIECES_REQUIRED,
  );
}

/** Maps finished in the archive are claimed there, all others at the farm. */
export const isFarmMarvel = (options: {
  marvel: MarineMarvelName;
  game: GameState;
  now: number;
}) => !isArchiveMap(options);

// --- Daily orders and chores -------------------------------------------------

export type ArchiveOrder = {
  id: string;
  items: Partial<Record<InventoryItemName, number>>;
  tickets: number;
};

export type ArchiveChoreName =
  | "ARCHIVE_CAST_3"
  | "ARCHIVE_CAST_5"
  | "ARCHIVE_DELIVER_1"
  | "ARCHIVE_CATCH_KINDS_2";

export type ArchiveChore = {
  id: string;
  name: ArchiveChoreName;
  requirement: number;
  tickets: number;
};

const ORDER_REQUESTS: ArchiveOrder["items"][] = [
  { Sunflower: 50, Potato: 20 },
  { Pumpkin: 30 },
  { Carrot: 20, Cabbage: 10 },
];

const getDateKey = (now: number) =>
  new Date(now).toISOString().substring(0, 10);

/**
 * Today's archive orders. The prototype derives them from the UTC date; the
 * real version is generated and saved by the API.
 */
export function getArchiveOrders(now: number): ArchiveOrder[] {
  const day = Math.floor(now / DAY_MS);

  return [
    {
      id: `archive-order-${getDateKey(now)}`,
      items: ORDER_REQUESTS[day % ORDER_REQUESTS.length],
      tickets: ARCHIVE_PLACEHOLDERS.ORDER_TICKETS,
    },
  ];
}

const CHORE_REQUIREMENTS: Record<ArchiveChoreName, number> = {
  ARCHIVE_CAST_3: 3,
  ARCHIVE_CAST_5: 5,
  ARCHIVE_DELIVER_1: 1,
  ARCHIVE_CATCH_KINDS_2: 2,
};

/** Each day's pair of chores. PLACEHOLDER: the chores aren't agreed yet. */
const DAILY_CHORES: ArchiveChoreName[][] = [
  ["ARCHIVE_CAST_3", "ARCHIVE_DELIVER_1"],
  ["ARCHIVE_DELIVER_1", "ARCHIVE_CATCH_KINDS_2"],
  ["ARCHIVE_CAST_5", "ARCHIVE_CATCH_KINDS_2"],
];

/** Today's archive chores, from the UTC date like the orders. */
export function getArchiveChores(now: number): ArchiveChore[] {
  const day = Math.floor(now / DAY_MS);

  return DAILY_CHORES[day % DAILY_CHORES.length].map((name) => ({
    id: `${name}-${getDateKey(now)}`,
    name,
    requirement: CHORE_REQUIREMENTS[name],
    tickets: ARCHIVE_PLACEHOLDERS.CHORE_TICKETS,
  }));
}

export function getArchiveChoreProgress({
  chore,
  game,
  now,
}: {
  chore: ArchiveChore;
  game: GameState;
  now: number;
}): number {
  const today = getDateKey(now);

  switch (chore.name) {
    case "ARCHIVE_CAST_3":
    case "ARCHIVE_CAST_5":
      return game.archive?.fishing.dailyAttempts?.[today] ?? 0;
    case "ARCHIVE_CATCH_KINDS_2":
      return game.archive?.fishing.dailyCaught?.[today]?.length ?? 0;
    case "ARCHIVE_DELIVER_1":
      return getArchiveOrders(now).filter(
        (order) => !!game.archive?.deliveredAt?.[order.id],
      ).length;
  }
}

export function getRemainingArchiveCasts(game: GameState, now: number) {
  const used = game.archive?.fishing.dailyAttempts?.[getDateKey(now)] ?? 0;
  return Math.max(0, ARCHIVE_PLACEHOLDERS.DAILY_CASTS - used);
}

// --- State -------------------------------------------------------------------

export type ArchiveState = {
  /** The island's own wharf and cast count, apart from the farm's. */
  fishing: {
    dailyAttempts?: Record<string, number>;
    /** The different fish reeled in today, by date. Only today is kept. */
    dailyCaught?: Record<string, InventoryItemName[]>;
    wharf: {
      castedAt?: number;
      caught?: Partial<Record<InventoryItemName, number>>;
      maps?: Partial<Record<MarineMarvelName, number>>;
    };
  };
  /** Marvels whose last map piece came from the archive, not their chapter. */
  mapsCompletedAt?: Partial<Record<MarineMarvelName, number>>;
  /** Shop items bought. Each one can be bought once. */
  boughtAt?: Partial<Record<InventoryItemName | BumpkinItem, number>>;
  deliveredAt?: Record<string, number>;
  choresCompletedAt?: Record<string, number>;
  /** Prototype only: events started from the Test tab [archiveEvents.ts]. */
  testEvents?: ArchiveEventRun[];
};

export const makeArchive = (): ArchiveState => ({ fishing: { wharf: {} } });

export type CodexRegistry = {
  /** Entry name -> when it was registered. Never removed. */
  registered: Partial<Record<InventoryItemName | BumpkinItem, number>>;
  /** Section -> when its completion reward was claimed. */
  claimed?: Partial<Record<CodexSection, number>>;
  /**
   * When the farm buff has been on, from the moment "Codex Legend" is claimed.
   * `to` is set ahead of time when its end is known. See `syncCodexBuff`.
   */
  buffWindows?: { from: number; to?: number }[];
};
