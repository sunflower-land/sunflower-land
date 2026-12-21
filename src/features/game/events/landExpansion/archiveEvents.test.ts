import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import { hasCodexEntry } from "features/game/lib/codexRegistration";
import { processEvent } from "features/game/lib/processEvent";
import type { GameState, InventoryItemName } from "features/game/types/game";
import { FISH } from "features/game/types/fishing";
import {
  ARCHIVE_MARVELS,
  getArchiveEventItems,
  REPLICAS,
  getArchiveMapTriggers,
  getMarvelReward,
  isReplica,
} from "features/game/types/archive";
import {
  ARCHIVE_EVENTS,
  getActiveArchiveEvents,
  type ArchiveEventName,
} from "features/game/types/archiveEvents";
import {
  EVENT_COLLECTIONS,
  getEventCollectionForDisplay,
  type EventCollectionName,
} from "features/game/types/eventCollections";
import { INVENTORY_RELEASES } from "features/game/types/withdrawables";
import { CONFIG } from "lib/config";
import { getKeys, getObjectEntries } from "lib/object";

const now = new Date("2026-12-15T10:00:00Z").getTime();
const HOUR = 60 * 60 * 1000;
const EVENTS = getKeys(ARCHIVE_EVENTS);

const withEvent = (
  name: ArchiveEventName,
  endsAt = now + HOUR,
  startsAt = now,
): GameState => ({
  ...INITIAL_FARM,
  farmActivity: {},
  inventory: { "Archive Ticket": new Decimal(1000) },
  archive: {
    fishing: { wharf: {} },
    testEvents: [{ name, startsAt, endsAt }],
  },
});

const buy = (state: GameState, name: InventoryItemName, createdAt = now) =>
  processEvent({
    state,
    action: { type: "archiveItem.bought", name },
    createdAt,
    farmId: 1,
  }) as GameState;

describe("Archive events", () => {
  describe("what each event brings back", () => {
    // Still live: joins ARCHIVE_EVENTS (and its replica lists) once it ends.
    const LIVE_EVENTS: EventCollectionName[] = ["Holiday 2026"];
    const codex = new Set(
      getKeys(EVENT_COLLECTIONS)
        .filter((event) => !LIVE_EVENTS.includes(event))
        .flatMap((event) => getEventCollectionForDisplay(event).collectibles),
    );

    it.each(EVENTS)("%s items fill event Codex entries", (event) => {
      const items = getArchiveEventItems(event);
      expect(items.length).toBeGreaterThan(0);

      items.forEach((name) => {
        const original = isReplica(name) ? REPLICAS[name] : name;

        expect(codex).toContain(original);
        // Tradable items only come back as replicas
        expect(isReplica(name)).toBe(!!INVENTORY_RELEASES[original]?.tradeAt);
        expect(hasCodexEntry(buy(withEvent(event), name), original)).toBe(true);
      });
    });

    it("covers every collectible in the event Codex", () => {
      const originals = EVENTS.flatMap(getArchiveEventItems).map((name) =>
        isReplica(name) ? REPLICAS[name] : name,
      );

      expect(new Set(originals)).toEqual(codex);
    });

    it.each(EVENTS)("%s fish can be found in every season", (event) => {
      const fish = getObjectEntries(ARCHIVE_EVENTS[event].marvels);
      expect(fish.length).toBeGreaterThan(0);

      fish.forEach(([marvel, trigger]) => {
        expect(ARCHIVE_MARVELS).toContain(marvel);
        const { seasons, baits } = FISH[trigger!.foundWith];
        expect(seasons).toHaveLength(4);
        expect(baits).toContain("Fishing Lure");
      });
    });

    it("gives replicas of tradable event fish", () => {
      const state = withEvent("Christmas");
      state.archive!.mapsCompletedAt = { "Crimson Carp": now };

      expect(
        getMarvelReward({ marvel: "Crimson Carp", game: state, now }),
      ).toBe("Crimson Carp Replica");
    });
  });

  describe("shop", () => {
    it("sells an event item for tickets while the event runs", () => {
      const state = buy(withEvent("Easter"), "Carrot House Replica");

      // 1000 tickets - 10 placeholder price
      expect(state.inventory["Archive Ticket"]).toEqual(new Decimal(990));
      expect(state.inventory["Carrot House Replica"]).toEqual(new Decimal(1));
    });

    it("doesn't sell it when the event isn't running", () => {
      expect(() => buy(withEvent("Christmas"), "Carrot House Replica")).toThrow(
        "Item is not sold in the Archive Shop",
      );
    });

    it("stops selling it the moment the event ends", () => {
      const state = withEvent("Easter", now + HOUR);

      expect(() =>
        buy(state, "Carrot House Replica", now + HOUR - 1),
      ).not.toThrow();
      expect(() => buy(state, "Carrot House Replica", now + HOUR)).toThrow(
        "Item is not sold in the Archive Shop",
      );
    });

    it("keeps selling chapter items during an event", () => {
      expect(() => buy(withEvent("Easter"), "UFO Replica")).not.toThrow();
    });
  });

  describe("fishing", () => {
    // Crimson Carp isn't one of the three on this day
    const marvels = (game: GameState, time = now) =>
      Object.values(getArchiveMapTriggers({ game, now: time }))
        .flat()
        .map((trigger) => trigger?.marvel);

    it("adds event fish on top of the day's three", () => {
      const normal = marvels({ ...withEvent("Christmas"), archive: undefined });
      const event = marvels(withEvent("Christmas"));

      expect(normal).not.toContain("Crimson Carp");
      expect(new Set(event)).toEqual(new Set([...normal, "Crimson Carp"]));
    });

    it("takes them away when the event ends", () => {
      const game = withEvent("Christmas", now + HOUR);

      expect(marvels(game, now + HOUR - 1)).toContain("Crimson Carp");
      expect(marvels(game, now + HOUR)).not.toContain("Crimson Carp");
    });
  });

  describe("running events", () => {
    const originalUrl = CONFIG.API_URL;
    afterEach(() => {
      CONFIG.API_URL = originalUrl;
    });

    it("runs several events at once, soonest to end first", () => {
      const game = withEvent("Easter", now + 2 * HOUR);
      game.archive!.testEvents!.push({
        name: "Halloween",
        startsAt: now,
        endsAt: now + HOUR,
      });

      expect(
        getActiveArchiveEvents({ game, now }).map(({ name }) => name),
      ).toEqual(["Halloween", "Easter"]);
    });

    it("doesn't start an event early", () => {
      const game = withEvent("Easter", now + 2 * HOUR, now + HOUR);

      expect(getActiveArchiveEvents({ game, now })).toEqual([]);
      expect(getActiveArchiveEvents({ game, now: now + HOUR })).toHaveLength(1);
    });

    it("ignores test events against a real server", () => {
      CONFIG.API_URL = "https://api.example.test";

      expect(
        getActiveArchiveEvents({ game: withEvent("Easter"), now }),
      ).toEqual([]);
    });
  });
});
