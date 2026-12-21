import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import {
  CHAPTER_FISH,
  FISH,
  getDailyFishingLimit,
} from "features/game/types/fishing";
import { getKeys } from "lib/object";
import { hasCodexEntry } from "features/game/lib/codexRegistration";
import { processEvent } from "features/game/lib/processEvent";
import type {
  GameState,
  InventoryItemName,
  TemperateSeasonName,
} from "features/game/types/game";
import { NON_COLLIDING_OBJECTS } from "features/game/expansion/placeable/lib/collisionDetection";
import type { GameEvent } from "features/game/events";
import {
  ARCHIVE_PLACEHOLDERS,
  getArchiveFish,
  getArchiveChoreProgress,
  getArchiveChores,
  getArchiveOrders,
  getArchiveTriggers,
  getArchivedMarvels,
  getAvailableMarvels,
  getArchiveSeasonEnd,
  getArchiveEventItems,
  getArchiveEventWearables,
  getArchivePrice,
  getArchiveWearablePrice,
  MAP_PIECES_REQUIRED,
  getArchiveShop,
  isFarmMarvel,
  isReplica,
  REPLICAS,
} from "features/game/types/archive";
import {
  CHAPTER_COLLECTIONS,
  getChapterCollectionForDisplay,
} from "features/game/types/collections";
import { CHAPTERS } from "features/game/types/chapters";
import { ARCHIVE_EVENTS } from "features/game/types/archiveEvents";
import {
  BED_FARMHAND_COUNT,
  getPlacedBedNames,
} from "features/game/types/beds";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import { CONFIG } from "lib/config";
import { reelRod } from "./reelRod";
import { INVENTORY_RELEASES } from "features/game/types/withdrawables";

// Every archived chapter in the prototype has ended by now
const now = new Date("2026-12-15T10:00:00Z").getTime();

const SEASONS: TemperateSeasonName[] = ["spring", "summer", "autumn", "winter"];

const GAME: GameState = {
  ...INITIAL_FARM,
  farmActivity: {},
  inventory: {
    Rod: new Decimal(20),
    "Fishing Lure": new Decimal(20),
    "Archive Ticket": new Decimal(100),
  },
};

const run = (state: GameState, action: GameEvent, createdAt = now) =>
  processEvent({ state, action, createdAt, farmId: 1 }) as GameState;

const CAST: GameEvent = {
  type: "rod.casted",
  bait: "Fishing Lure",
  location: "archive",
};

describe("Archive Island", () => {
  describe("availability", () => {
    const originalUrl = CONFIG.API_URL;
    afterEach(() => {
      CONFIG.API_URL = originalUrl;
    });

    it("is off whenever there is a real API", () => {
      CONFIG.API_URL = "https://api.example.test";

      expect(() => run(GAME, CAST)).toThrow("Archive Island is not available");
    });

    it("adds a marvel when its chapter ends", () => {
      const end = CHAPTERS["Salt Awakening"].endDate.getTime();

      expect(getArchivedMarvels(end - 1)).not.toContain("Deep Sea Pig");
      expect(getArchivedMarvels(end)).toContain("Deep Sea Pig");
    });
  });

  describe("triggers", () => {
    const getMarvels = (season: TemperateSeasonName) => [
      ...new Set(
        Object.values(getArchiveTriggers({ season, now }))
          .flat()
          .map((trigger) => trigger?.marvel),
      ),
    ];

    describe("available marvels", () => {
      const DAY = 24 * 60 * 60 * 1000;
      const midnight = new Date("2026-12-14T00:00:00Z").getTime();

      it.each(SEASONS)("has three of the marvels in %s at a time", (season) => {
        const available = getAvailableMarvels({ season, now });

        expect(available).toHaveLength(3);
        expect(new Set(available).size).toBe(3);
        expect(getMarvels(season)).toEqual(expect.arrayContaining(available));
      });

      it("changes at midnight UTC and not before", () => {
        const at = (time: number) =>
          getAvailableMarvels({ season: "spring", now: time });

        expect(at(midnight + DAY - 1)).toEqual(at(midnight));
        at(midnight + DAY).forEach((marvel) =>
          expect(at(midnight)).not.toContain(marvel),
        );
      });

      it.each(SEASONS)("has every marvel at least once in a %s", (season) => {
        // A season lasts 7 days
        const week = [0, 1, 2, 3, 4, 5, 6].flatMap((day) =>
          getAvailableMarvels({ season, now: midnight + day * DAY }),
        );

        expect(new Set(week)).toEqual(new Set(getMarvels(season)));
      });
    });

    it("uses at most half the lowest chapter odds", () => {
      const triggers = Object.values(
        getArchiveTriggers({ season: "summer", now }),
      ).flat();
      const odds = (marvel: string) =>
        triggers.find((trigger) => trigger?.marvel === marvel)?.odds;

      // Deep Sea Pig: 0.005 in its chapter. Nautilus: 0.002 at its lowest.
      expect(odds("Deep Sea Pig")).toBe(0.0025);
      expect(odds("Nautilus")).toBe(0.001);
    });

    it("has every fish from chapters that have ended", () => {
      const live = ["Manatee", "Betta", "Macropinna"];
      const past = getKeys(CHAPTER_FISH).filter((name) => !live.includes(name));
      const catchable = SEASONS.flatMap(getMarvels);

      expect(past).toHaveLength(17);
      expect(new Set(catchable)).toEqual(new Set(past));
      expect([...getArchivedMarvels(now)].sort()).toEqual([...past].sort());
    });

    it.each(SEASONS)(
      "offers the fish from before map pieces in %s",
      (season) => {
        expect(getMarvels(season)).toEqual(
          expect.arrayContaining([
            "Crimson Carp",
            "Battle Fish",
            "Lemon Shark",
            "Longhorn Cowfish",
            "Jellyfish",
            "Pink Dolphin",
            "Poseidon",
          ]),
        );
      },
    );

    it.each(SEASONS)("only has fish that belong to %s", (season) => {
      const fish = getArchiveFish(season);

      expect(fish.length).toBeGreaterThan(0);
      fish.forEach((name) => expect(FISH[name].seasons).toContain(season));
      // Every fish that can find a map piece is in the water
      expect(fish).toEqual(
        expect.arrayContaining(getKeys(getArchiveTriggers({ season, now }))),
      );
    });

    it("has more fish than the ones that find map pieces", () => {
      // Blue Marlin finds no past map: summer and winter
      expect(getArchiveFish("summer")).toContain("Blue Marlin");
      expect(getArchiveFish("winter")).toContain("Blue Marlin");
      expect(getArchiveFish("spring")).not.toContain("Blue Marlin");
      // Parrotfish: spring and summer
      expect(getArchiveFish("spring")).toContain("Parrotfish");
      expect(getArchiveFish("winter")).not.toContain("Parrotfish");
      // Basic fish don't take a Fishing Lure
      expect(getArchiveFish("spring")).not.toContain("Anchovy");
    });

    it("never hands out a tradable original from an archive map", () => {
      getArchivedMarvels(now).forEach((marvel) => {
        const state = run(
          run(
            { ...GAME, farmActivity: { [`${marvel} Map Piece Found`]: 8 } },
            { type: "mapShard.bought", marvel },
          ),
          { type: "marvel.caught", name: marvel },
        );
        const isTradable = !!INVENTORY_RELEASES[marvel]?.tradeAt;

        expect(!!state.inventory[marvel]).toBe(!isTradable);
        expect(state.farmActivity[`${marvel} Caught`]).toBe(1);
      });
    });
  });

  describe("fishing", () => {
    it("uses its own wharf and casts", () => {
      const state = run(GAME, CAST);

      expect(state.archive?.fishing.wharf.castedAt).toBe(now);
      expect(state.archive?.fishing.dailyAttempts).toEqual({ "2026-12-15": 1 });
      expect(state.fishing).toEqual(GAME.fishing);
      expect(state.farmActivity["Rod Casted"]).toBeUndefined();
      expect(state.inventory["Fishing Lure"]).toEqual(new Decimal(19));
      expect(state.inventory.Rod).toEqual(new Decimal(19));
    });

    it("only takes a Fishing Lure", () => {
      expect(() =>
        run(
          { ...GAME, inventory: { ...GAME.inventory, Grub: new Decimal(5) } },
          { type: "rod.casted", bait: "Grub", location: "archive" },
        ),
      ).toThrow("Only a Fishing Lure");
    });

    it("stops at the daily limit", () => {
      const state: GameState = {
        ...GAME,
        archive: {
          fishing: {
            wharf: {},
            dailyAttempts: { "2026-12-15": ARCHIVE_PLACEHOLDERS.DAILY_CASTS },
          },
        },
      };

      expect(() => run(state, CAST)).toThrow("Daily archive casts exhausted");
      expect(() => run(state, CAST, now + 24 * 60 * 60 * 1000)).not.toThrow();
    });

    it("pays a ticket per catch and shares map pieces with live fishing", () => {
      const state = run(
        {
          ...GAME,
          farmActivity: { "Deep Sea Pig Map Piece Found": 3 },
          archive: {
            fishing: {
              wharf: {
                castedAt: now,
                caught: { Sunfish: 1 },
                maps: { "Deep Sea Pig": 1 },
              },
            },
          },
        },
        { type: "rod.reeled", location: "archive" },
      );

      expect(state.inventory["Archive Ticket"]).toEqual(new Decimal(101));
      expect(state.inventory.Sunfish).toEqual(new Decimal(1));
      expect(state.farmActivity["Deep Sea Pig Map Piece Found"]).toBe(4);
      // The catch fills its Codex entry
      expect(state.farmActivity["Sunfish Caught"]).toBe(1);
      expect(state.archive?.fishing.wharf).toEqual({});
    });

    it("can't be reeled before the catch is known", () => {
      expect(() =>
        run(run(GAME, CAST), { type: "rod.reeled", location: "archive" }),
      ).toThrow("Nothing to reel in");
    });

    it("leaves the farm's wharf to normal reels", () => {
      expect(() =>
        reelRod({ state: run(GAME, CAST), action: { type: "rod.reeled" } }),
      ).toThrow("Nothing has been casted");
    });

    it("loses only the map when the puzzle is missed", () => {
      const state = run(
        {
          ...GAME,
          archive: {
            fishing: {
              wharf: {
                castedAt: now,
                caught: { Tuna: 1 },
                maps: { Nautilus: 1 },
              },
            },
          },
        },
        { type: "map.missed", location: "archive" },
      );

      expect(state.archive?.fishing.wharf).toEqual({
        castedAt: now,
        caught: { Tuna: 1 },
      });
    });
  });

  describe("marvels", () => {
    it("gives the original of an untradable marvel", () => {
      const state = run(
        { ...GAME, farmActivity: { "Deep Sea Pig Map Piece Found": 9 } },
        { type: "marvel.caught", name: "Deep Sea Pig" },
      );

      expect(state.inventory["Deep Sea Pig"]).toEqual(new Decimal(1));
      expect(state.farmActivity["Deep Sea Pig Caught"]).toBe(1);
    });

    const eightPieces: GameState = {
      ...GAME,
      farmActivity: { "Nautilus Map Piece Found": 8 },
    };

    it("gives a replica when the archive finished the map, with no boost", () => {
      const state = run(
        run(eightPieces, { type: "mapShard.bought", marvel: "Nautilus" }),
        { type: "marvel.caught", name: "Nautilus" },
      );

      expect(state.inventory.Nautilus).toBeUndefined();
      expect(state.inventory["Nautilus Replica"]).toEqual(new Decimal(1));
      expect(state.farmActivity["Nautilus Caught"]).toBe(1);
      expect(INVENTORY_RELEASES["Nautilus Replica"]).toBeUndefined();

      const placed = [
        { id: "1", coordinates: { x: 1, y: 1 }, createdAt: 0, readyAt: 0 },
      ];
      const limit = (name: "Nautilus" | "Nautilus Replica") =>
        getDailyFishingLimit(
          { ...state, collectibles: { [name]: placed } },
          now,
        ).limit;
      const base = getDailyFishingLimit(state, now).limit;

      expect(limit("Nautilus")).toBe(base + 5);
      expect(limit("Nautilus Replica")).toBe(base);
    });

    it("gives a replica when an archive catch finished the map", () => {
      const reeled = run(
        {
          ...eightPieces,
          archive: {
            fishing: {
              wharf: {
                castedAt: now,
                caught: { Tuna: 1 },
                maps: { Nautilus: 1 },
              },
            },
          },
        },
        { type: "rod.reeled", location: "archive" },
      );
      const state = run(reeled, { type: "marvel.caught", name: "Nautilus" });

      expect(state.inventory.Nautilus).toBeUndefined();
      expect(state.inventory["Nautilus Replica"]).toEqual(new Decimal(1));
    });

    it("keeps the original for a map finished during its chapter", () => {
      const finished: GameState = {
        ...GAME,
        farmActivity: { "Nautilus Map Piece Found": 9 },
      };
      const state = run(finished, { type: "marvel.caught", name: "Nautilus" });

      expect(state.inventory.Nautilus).toEqual(new Decimal(1));
      expect(state.inventory["Nautilus Replica"]).toBeUndefined();
    });

    it("claims chapter maps at the farm and archive maps on the island", () => {
      const finished: GameState = {
        ...GAME,
        farmActivity: { "Nautilus Map Piece Found": 9 },
      };
      const bought = run(eightPieces, {
        type: "mapShard.bought",
        marvel: "Nautilus",
      });

      expect(isFarmMarvel({ marvel: "Nautilus", game: finished, now })).toBe(
        true,
      );
      expect(isFarmMarvel({ marvel: "Nautilus", game: bought, now })).toBe(
        false,
      );
    });

    it("still gives the original during the marvel's own chapter", () => {
      const state = run(
        { ...GAME, farmActivity: { "Nautilus Map Piece Found": 9 } },
        { type: "marvel.caught", name: "Nautilus" },
        CHAPTERS["Crabs and Traps"].endDate.getTime() - 1,
      );

      expect(state.inventory.Nautilus).toEqual(new Decimal(1));
    });
  });

  describe("balance", () => {
    const { DAILY_CASTS, TICKETS_PER_CATCH } = ARCHIVE_PLACEHOLDERS;
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    // 10 casts + 10 for the delivery + 2 chores x 5
    const DAILY_MAX = 30;

    it("pays the same daily maximum every day", () => {
      const DAY = 24 * 60 * 60 * 1000;

      [0, 1, 2, 3, 4, 5, 6].forEach((day) => {
        const at = now + day * DAY;
        const tickets = [...getArchiveOrders(at), ...getArchiveChores(at)].map(
          (task) => task.tickets,
        );

        expect(DAILY_CASTS * TICKETS_PER_CATCH + sum(tickets)).toBe(DAILY_MAX);
      });
    });

    it("takes about 9 months of full days to buy everything", () => {
      const events = getKeys(ARCHIVE_EVENTS);
      const game: GameState = {
        ...GAME,
        archive: {
          fishing: { wharf: {} },
          testEvents: events.map((name) => ({
            name,
            startsAt: now,
            endsAt: now + 1,
          })),
        },
      };
      const shop = getArchiveShop(now);
      const items = new Set([
        ...shop.flatMap((group) => group.items),
        ...events.flatMap(getArchiveEventItems),
      ]);
      const wearables = new Set([
        ...shop.flatMap((group) => group.wearables),
        ...events.flatMap(getArchiveEventWearables),
      ]);
      const { MAP_SHARD_PRICE, BANNER_TICKET_PRICE } = ARCHIVE_PLACEHOLDERS;

      const total = sum([
        ...[...items].map(
          (name) => getArchivePrice({ name, game, now }) ?? NaN,
        ),
        ...[...wearables].map(
          (name) => getArchiveWearablePrice({ name, game, now }) ?? NaN,
        ),
        // Every map bought as 9 shards, as if none were ever found
        ...shop.flatMap(({ marvels }) =>
          marvels.map(() => MAP_PIECES_REQUIRED * MAP_SHARD_PRICE),
        ),
        ...shop.map(({ banner }) => (banner ? BANNER_TICKET_PRICE : 0)),
      ]);

      // 270 days, give or take two weeks
      expect(total / DAILY_MAX).toBeGreaterThanOrEqual(255);
      expect(total / DAILY_MAX).toBeLessThanOrEqual(285);
    });
  });

  describe("shop", () => {
    it("sells an item for tickets", () => {
      const state = run(GAME, {
        type: "archiveItem.bought",
        name: "Giant Acorn Replica",
      });

      // 100 tickets - 10 placeholder price
      expect(state.inventory["Archive Ticket"]).toEqual(new Decimal(90));
      expect(state.inventory["Giant Acorn Replica"]).toEqual(new Decimal(1));
    });

    it("groups items and shards by chapter, newest first", () => {
      const shop = getArchiveShop(now);

      expect(shop.map(({ chapter }) => chapter)).toEqual([
        "Ascension Age",
        "Salt Awakening",
        "Crabs and Traps",
        "Paw Prints",
        "Better Together",
        "Great Bloom",
        "Winds of Change",
        "Bull Run",
        "Pharaoh's Treasure",
        // No Codex pages, only fish
        "Clash of Factions",
        "Spring Blossom",
      ]);
      expect(shop[2]).toEqual({
        chapter: "Crabs and Traps",
        items: expect.arrayContaining([
          "Poseidon's Throne",
          "Diving Helmet Replica",
          "Pearl Bed Replica",
          "Meerkat Replica",
        ]),
        marvels: ["Giant Isopod", "Nautilus", "Dollocaris"],
        wearables: [
          "Fish Hook Waders Replica",
          "Fish Hook Vest Replica",
          "Corn Silk Hair Replica",
          "Fish Hook Hat Replica",
          "Walrus Onesie Replica",
          "Crimstone Spikes Hair Replica",
          "Paw Aura Replica",
          "Victoria's Apron Replica",
          "Beast Shoes Replica",
        ],
        banner: "Crabs and Traps Banner",
      });
      // No Codex page, so no banner entry to mark
      expect(shop[9].banner).toBeUndefined();
    });

    it("adds a chapter when it ends", () => {
      const end = CHAPTERS["Ascension Age"].endDate.getTime();
      const chapters = (at: number) =>
        getArchiveShop(at).map(({ chapter }) => chapter);

      expect(chapters(end - 1)).not.toContain("Ascension Age");
      expect(chapters(end)).toContain("Ascension Age");
    });

    // Fails when a chapter adds a tradable collectible without a replica: add
    // it to replicas.ts so its section can still be completed later.
    it.each(getKeys(CHAPTER_COLLECTIONS))(
      "brings back every Codex collectible of %s once it ends",
      (chapter) => {
        const end = CHAPTERS[chapter].endDate.getTime();
        const { items, marvels, banner } = getArchiveShop(end).find(
          (group) => group.chapter === chapter,
        )!;
        const { collectibles } = getChapterCollectionForDisplay(chapter);
        const originals = items.map((name) =>
          isReplica(name) ? REPLICAS[name] : name,
        );

        expect([...originals, ...marvels, banner]).toEqual(
          expect.arrayContaining(collectibles),
        );

        items.forEach((name, index) => {
          const original = originals[index];
          // Tradable items and beds only come back as replicas
          expect(isReplica(name)).toBe(
            !!INVENTORY_RELEASES[original]?.tradeAt ||
              original in BED_FARMHAND_COUNT,
          );

          const state = run(GAME, { type: "archiveItem.bought", name }, end);
          expect(hasCodexEntry(state, original)).toBe(true);
        });
      },
    );

    it("never sells a tradable original, or a running chapter's items", () => {
      expect(() =>
        run(GAME, { type: "archiveItem.bought", name: "Meerkat" }),
      ).toThrow("Item is not sold in the Archive Shop");
      expect(() =>
        run(GAME, { type: "archiveItem.bought", name: "Straw House Replica" }),
      ).toThrow("Item is not sold in the Archive Shop");
    });

    it("charges more for items that return as themselves", () => {
      const price = (name: InventoryItemName) =>
        getArchivePrice({ name, game: GAME, now });

      expect(price("Poseidon's Throne")).toBe(15);
      expect(price("Meerkat Replica")).toBe(10);
    });

    it("sells beds as replicas that give no farmhand", () => {
      const state = run(GAME, {
        type: "archiveItem.bought",
        name: "Pearl Bed Replica",
      });
      const placed = {
        "Pearl Bed Replica": [
          { id: "1", coordinates: { x: 0, y: 0 }, createdAt: 0, readyAt: 0 },
        ],
      };

      expect(hasCodexEntry(state, "Pearl Bed")).toBe(true);
      expect(COLLECTIBLE_BUFF_LABELS["Pearl Bed Replica"]).toBeUndefined();
      expect(
        getPlacedBedNames({
          collectibles: placed,
          home: { collectibles: {} },
        }).size,
      ).toBe(0);
      expect(() =>
        run(GAME, { type: "archiveItem.bought", name: "Pearl Bed" }),
      ).toThrow("Item is not sold in the Archive Shop");
    });

    it("lays replicas of rugs flat, like the originals", () => {
      expect(NON_COLLIDING_OBJECTS).toContain("Lake Rug Replica");
      expect(NON_COLLIDING_OBJECTS).not.toContain("Meerkat Replica");
    });

    it("sells each item once, even after it's gone", () => {
      const buyDoll: GameEvent = {
        type: "archiveItem.bought",
        name: "Salt Doll",
      };
      const bought = run(GAME, buyDoll);
      const handedIn: GameState = {
        ...bought,
        inventory: { ...bought.inventory, "Salt Doll": new Decimal(0) },
      };

      expect(() => run(bought, buyDoll)).toThrow("Already bought");
      expect(() => run(handedIn, buyDoll)).toThrow("Already bought");
    });

    it("doesn't sell an original the player already has", () => {
      const owner: GameState = {
        ...GAME,
        inventory: { ...GAME.inventory, Cornucopia: new Decimal(1) },
      };

      expect(() =>
        run(owner, { type: "archiveItem.bought", name: "Cornucopia" }),
      ).toThrow("Already owned");
    });

    it("sells a replica to a player who has the original", () => {
      const owner: GameState = {
        ...GAME,
        inventory: { ...GAME.inventory, "Pearl Bed": new Decimal(1) },
      };
      const state = run(owner, {
        type: "archiveItem.bought",
        name: "Pearl Bed Replica",
      });

      expect(state.inventory["Pearl Bed Replica"]).toEqual(new Decimal(1));
    });

    it("requires tickets", () => {
      expect(() =>
        run(
          { ...GAME, inventory: {} },
          { type: "archiveItem.bought", name: "Poseidon's Throne" },
        ),
      ).toThrow("Insufficient Archive Tickets");
    });

    it("sells a map shard as a map piece", () => {
      const state = run(GAME, { type: "mapShard.bought", marvel: "Nautilus" });

      expect(state.farmActivity["Nautilus Map Piece Found"]).toBe(1);
      // 100 tickets - 5 placeholder price
      expect(state.inventory["Archive Ticket"]).toEqual(new Decimal(95));
    });

    it("doesn't sell shards for a caught, complete or live marvel", () => {
      const buy = (
        farmActivity: GameState["farmActivity"],
        marvel: "Nautilus" | "Manatee" = "Nautilus",
      ) => run({ ...GAME, farmActivity }, { type: "mapShard.bought", marvel });

      expect(() => buy({ "Nautilus Caught": 1 })).toThrow("already caught");
      expect(() => buy({ "Nautilus Map Piece Found": 9 })).toThrow(
        "already has every map piece",
      );
      expect(() => buy({}, "Manatee")).toThrow("not in the archive");
    });
  });

  describe("orders and chores", () => {
    const [order] = getArchiveOrders(now);
    const stocked: GameState = {
      ...GAME,
      inventory: {
        ...GAME.inventory,
        ...Object.fromEntries(
          Object.entries(order.items).map(([name, amount]) => [
            name,
            new Decimal(amount ?? 0),
          ]),
        ),
      },
    };
    const deliver: GameEvent = { type: "archiveOrder.delivered", id: order.id };

    it("pays tickets once and leaves normal deliveries alone", () => {
      const state = run(stocked, deliver);

      expect(state.inventory["Archive Ticket"]).toEqual(new Decimal(110));
      expect(state.delivery).toEqual(GAME.delivery);
      expect(() => run(state, deliver)).toThrow("already completed");
    });

    it("requires the items", () => {
      expect(() => run(GAME, deliver)).toThrow("Insufficient ingredient");
    });

    it("rejects yesterday's order", () => {
      expect(() => run(stocked, deliver, now + 24 * 60 * 60 * 1000)).toThrow(
        "does not exist",
      );
    });

    it("brings a new delivery and unfinished chores every day", () => {
      const tomorrow = now + 24 * 60 * 60 * 1000;
      const [nextOrder] = getArchiveOrders(tomorrow);
      const supplies = {
        ...stocked,
        inventory: {
          ...stocked.inventory,
          ...Object.fromEntries(
            Object.entries(nextOrder.items).map(([name, amount]) => [
              name,
              new Decimal(amount ?? 0),
            ]),
          ),
        },
      };
      const done = run(run(stocked, deliver), {
        type: "archiveChore.completed",
        id: "ARCHIVE_DELIVER_1-2026-12-15",
      });

      expect(nextOrder.items).not.toEqual(order.items);

      const chore: GameEvent = {
        type: "archiveChore.completed",
        id: "ARCHIVE_DELIVER_1-2026-12-16",
      };
      const restocked = { ...done, inventory: supplies.inventory };
      expect(() => run(restocked, chore, tomorrow)).toThrow("not finished");

      const delivered = run(
        restocked,
        { type: "archiveOrder.delivered", id: nextOrder.id },
        tomorrow,
      );
      // 100 tickets + 10 for the delivery + 5 for the chore
      expect(
        run(delivered, chore, tomorrow).inventory["Archive Ticket"],
      ).toEqual(new Decimal(115));
    });

    it("rotates the chores over three days", () => {
      const DAY = 24 * 60 * 60 * 1000;
      const names = (day: number) =>
        getArchiveChores(now + day * DAY).map(({ name }) => name);

      expect(names(0)).toEqual(["ARCHIVE_CAST_3", "ARCHIVE_DELIVER_1"]);
      expect(names(1)).toEqual(["ARCHIVE_DELIVER_1", "ARCHIVE_CATCH_KINDS_2"]);
      expect(names(2)).toEqual(["ARCHIVE_CAST_5", "ARCHIVE_CATCH_KINDS_2"]);
      expect(names(3)).toEqual(names(0));
    });

    it("counts the different fish reeled in that day", () => {
      const DAY = 24 * 60 * 60 * 1000;
      const tomorrow = now + DAY;
      const [, chore] = getArchiveChores(tomorrow);
      const reel = (state: GameState, fish: "Tuna" | "Sunfish", at: number) =>
        run(
          {
            ...state,
            archive: {
              ...state.archive,
              fishing: {
                ...state.archive?.fishing,
                wharf: { castedAt: at, caught: { [fish]: 1 } },
              },
            },
          },
          { type: "rod.reeled", location: "archive" },
          at,
        );
      const progress = (state: GameState) =>
        getArchiveChoreProgress({ chore, game: state, now: tomorrow });

      // Yesterday's Sunfish doesn't count, and neither does a second Tuna
      const yesterday = reel(GAME, "Sunfish", now);
      const twoTuna = reel(reel(yesterday, "Tuna", tomorrow), "Tuna", tomorrow);
      expect(progress(yesterday)).toBe(0);
      expect(progress(twoTuna)).toBe(1);

      const done = reel(twoTuna, "Sunfish", tomorrow);
      expect(progress(done)).toBe(2);
      expect(
        run(done, { type: "archiveChore.completed", id: chore.id }, tomorrow)
          .inventory["Archive Ticket"],
        // 100 tickets + 4 catches + 5 for the chore
      ).toEqual(new Decimal(109));
    });

    it("pays a finished chore once and leaves weekly chores alone", () => {
      const chore: GameEvent = {
        type: "archiveChore.completed",
        id: "ARCHIVE_DELIVER_1-2026-12-15",
      };
      expect(() => run(stocked, chore)).toThrow("not finished");

      const state = run(run(stocked, deliver), chore);
      expect(state.inventory["Archive Ticket"]).toEqual(new Decimal(115));
      expect(state.choreBoard).toEqual(GAME.choreBoard);
      expect(() => run(state, chore)).toThrow("already completed");
    });
  });

  describe("season end", () => {
    const WEEK = 7 * 24 * 60 * 60 * 1000;
    const inSeason = (startedAt: number): GameState => ({
      ...GAME,
      season: { season: "spring", startedAt },
    });

    it("is a week after the season started", () => {
      const startedAt = now - 1000;

      expect(getArchiveSeasonEnd(inSeason(startedAt), now)).toBe(
        startedAt + WEEK,
      );
    });

    it("is never in the past", () => {
      // Started 2 weeks and 1s ago, so the third week is under way
      const startedAt = now - 2 * WEEK - 1000;

      expect(getArchiveSeasonEnd(inSeason(startedAt), now)).toBe(
        startedAt + 3 * WEEK,
      );
    });
  });

  describe("Codex registration", () => {
    it("registers everything owned on the first event", () => {
      const state = run(
        { ...GAME, inventory: { ...GAME.inventory, Nautilus: new Decimal(1) } },
        CAST,
      );

      expect(state.codex?.registered).toEqual({ Nautilus: now });
    });

    it("registers an item that the very first action uses up", () => {
      const owner: GameState = {
        ...GAME,
        inventory: { ...GAME.inventory, "Salt Doll": new Decimal(1) },
        bounties: {
          completed: [],
          requests: [{ id: "1", name: "Salt Doll", coins: 1 }],
        },
      };
      const state = run(owner, { type: "bounty.sold", requestId: "1" });

      expect(state.inventory["Salt Doll"]).toEqual(new Decimal(0));
      expect(state.codex?.registered).toEqual({ "Salt Doll": now });
    });

    it("keeps the entry after the item is gone", () => {
      const state = run(GAME, {
        type: "archiveItem.bought",
        name: "Poseidon's Throne",
      });
      const sold = run(
        {
          ...state,
          inventory: {
            ...state.inventory,
            "Poseidon's Throne": new Decimal(0),
          },
        },
        CAST,
      );

      expect(hasCodexEntry(sold, "Poseidon's Throne")).toBe(true);
      expect(hasCodexEntry(GAME, "Poseidon's Throne")).toBe(false);
    });

    it("fills the original's entry from a replica", () => {
      const state = run(GAME, {
        type: "archiveItem.bought",
        name: "Giant Acorn Replica",
      });

      expect(state.codex?.registered).toEqual({ "Giant Acorn": now });
      expect(hasCodexEntry(state, "Giant Acorn")).toBe(true);
    });
  });
});
