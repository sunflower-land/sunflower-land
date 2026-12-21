import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import { hasCodexEntry } from "features/game/lib/codexRegistration";
import { processEvent } from "features/game/lib/processEvent";
import { isWearableActive } from "features/game/lib/wearables";
import {
  ARCHIVE_PLACEHOLDERS,
  getArchiveWearablePrice,
} from "features/game/types/archive";
import type { ArchiveEventName } from "features/game/types/archiveEvents";
import {
  BUMPKIN_ITEM_PART,
  IDS,
  ITEM_IDS,
  type Equipped,
} from "features/game/types/bumpkin";
import { BUMPKIN_ITEM_BUFF_LABELS } from "features/game/types/bumpkinItemBuffs";
import {
  COLLECTION_SECTIONS,
  type CollectionSection,
  getCodexSectionItems,
} from "features/game/types/codexSections";
import type { GameState } from "features/game/types/game";
import {
  REPLICATED_WEARABLES,
  getWornReplicas,
  WEARABLE_REPLICAS,
  type WearableReplicaName,
} from "features/game/types/wearableReplicas";
import { WEARABLE_RELEASES } from "features/game/types/withdrawables";
import { CONFIG } from "lib/config";
import { getKeys } from "lib/object";
import { tokenUriBuilder } from "lib/utils/tokenUriBuilder";

// Cave Dwellers is running; Ascension Age and older have ended
const now = new Date("2026-12-15T10:00:00Z").getTime();
const HOUR = 60 * 60 * 1000;
const PRICES = ARCHIVE_PLACEHOLDERS.WEARABLE_PRICES;

const farm = (tickets: number, event?: ArchiveEventName): GameState => ({
  ...INITIAL_FARM,
  inventory: { "Archive Ticket": new Decimal(tickets) },
  wardrobe: {},
  ...(event && {
    archive: {
      fishing: { wharf: {} },
      testEvents: [{ name: event, startsAt: now, endsAt: now + HOUR }],
    },
  }),
});

const buy = (state: GameState, name: WearableReplicaName, createdAt = now) =>
  processEvent({
    state,
    action: { type: "archiveWearable.bought", name },
    createdAt,
    farmId: 1,
  }) as GameState;

const REPLICAS = getKeys(WEARABLE_REPLICAS);

describe("wearable replicas", () => {
  // Fails when a new chapter or event adds wearables: add them to
  // REPLICATED_WEARABLES so its section can still be completed later.
  it("covers every wearable in the Codex", () => {
    // Still live: joins the Archive once it ends
    const live: CollectionSection[] = ["Holiday 2026"];
    const wearables = COLLECTION_SECTIONS.filter(
      (section) => !live.includes(section),
    ).flatMap((section) => getCodexSectionItems(section).wearables);

    expect([...REPLICATED_WEARABLES].sort()).toEqual([...wearables].sort());
  });

  it("has its own id, out of reach of the real ones", () => {
    const ids = REPLICAS.map((name) => ITEM_IDS[name]);

    expect(new Set(ids).size).toBe(REPLICAS.length);
    ids.forEach((id) => expect(IDS).not.toContain(id));
  });

  it("goes in the same slot and looks the same as the original", () => {
    REPLICAS.forEach((name) => {
      const original = WEARABLE_REPLICAS[name];
      const part = BUMPKIN_ITEM_PART[original];

      expect(BUMPKIN_ITEM_PART[name]).toBe(part);
      expect(tokenUriBuilder({ [part]: name })).toBe(
        tokenUriBuilder({ [part]: original }),
      );
    });
  });

  it("has no boost and no trade date", () => {
    REPLICAS.forEach((name) => {
      expect(BUMPKIN_ITEM_BUFF_LABELS[name]).toBeUndefined();
      expect(WEARABLE_RELEASES[name]).toBeUndefined();
    });
  });
});

describe("getWornReplicas", () => {
  it("names the originals of the replicas, and nothing else", () => {
    expect(
      getWornReplicas({
        hat: "Cowboy Hat Replica",
        tool: "Sickle",
        aura: "Paw Aura Replica",
      }),
    ).toEqual(["Cowboy Hat", "Paw Aura"]);
    expect(getWornReplicas({ hat: "Cowboy Hat" })).toEqual([]);
  });
});

describe("archiveWearable.bought", () => {
  it.each<[string, WearableReplicaName, number]>([
    ["cosmetic", "Cowboy Hat Replica", 25],
    ["VIP gift", "Pharaoh Headdress Replica", 30],
    ["chapter track", "Fish Hook Hat Replica", 30],
    ["boosted original", "Sickle Replica", 30],
    ["auction item", "Fossil Head Replica", 40],
    ["boosted auction item", "Infernal Bullwhip Replica", 40],
  ])("prices a %s", (_, name, price) => {
    expect(getArchiveWearablePrice({ name, game: farm(0), now })).toBe(price);
  });

  it("costs more than any collectible", () => {
    const collectibles = Object.values(ARCHIVE_PLACEHOLDERS.SHOP_PRICES);

    expect(Math.min(...Object.values(PRICES))).toBeGreaterThan(
      Math.max(...collectibles),
    );
  });

  it("gives the replica, not the original", () => {
    const state = buy(farm(60), "Cowboy Hat Replica");

    expect(state.wardrobe).toEqual({ "Cowboy Hat Replica": 1 });
    expect(state.inventory["Archive Ticket"]).toEqual(new Decimal(35)); // 60 - 25
  });

  it("fills the original's Codex entry", () => {
    const before = farm(50);
    const state = buy(before, "Cowboy Hat Replica");

    expect(hasCodexEntry(before, "Cowboy Hat")).toBe(false);
    expect(hasCodexEntry(state, "Cowboy Hat")).toBe(true);
    expect(state.codex?.registered).toEqual({ "Cowboy Hat": now });
  });

  it("can be worn, without the original's boost", () => {
    const bought = buy(farm(75), "Sickle Replica");
    const equipment: Equipped = {
      ...(bought.bumpkin.equipped as Equipped),
      tool: "Sickle Replica",
    };
    const state = processEvent({
      state: bought,
      action: { type: "bumpkin.equipped", equipment },
      createdAt: now,
      farmId: 1,
    }) as GameState;

    expect(state.bumpkin.equipped.tool).toBe("Sickle Replica");
    expect(isWearableActive({ game: state, name: "Sickle" })).toBe(false);
  });

  it("can't be worn without owning it", () => {
    const state = farm(0);
    expect(() =>
      processEvent({
        state,
        action: {
          type: "bumpkin.equipped",
          equipment: {
            ...(state.bumpkin.equipped as Equipped),
            hat: "Cowboy Hat Replica",
          },
        },
        createdAt: now,
        farmId: 1,
      }),
    ).toThrow("Cowboy Hat Replica is not available for use");
  });

  it("sells each wearable once", () => {
    const bought = buy(farm(1000), "Cowboy Hat Replica");

    expect(() => buy(bought, "Cowboy Hat Replica")).toThrow("Already bought");
  });

  it("requires enough tickets", () => {
    expect(() => buy(farm(24), "Cowboy Hat Replica")).toThrow(
      "Insufficient Archive Tickets",
    );
  });

  it.each<[string, string]>([
    ["the running chapter", "Duende Hat Replica"],
    ["an event that isn't on", "Reindeer Mask Replica"],
    ["an original", "Cowboy Hat"],
    ["a collectible replica", "Nautilus Replica"],
  ])("doesn't sell %s", (_, name) => {
    expect(() => buy(farm(1000), name as WearableReplicaName)).toThrow(
      "Wearable is not sold in the Archive Shop",
    );
  });

  it("sells an event's wearables only while it runs", () => {
    const game = farm(100, "Christmas");
    const state = buy(game, "Reindeer Mask Replica");

    expect(state.wardrobe["Reindeer Mask Replica"]).toBe(1);
    expect(() => buy(game, "Reindeer Mask Replica", now + HOUR)).toThrow(
      "Wearable is not sold in the Archive Shop",
    );
  });

  it("brings back both years of a repeated event", () => {
    const game = farm(100, "Halloween");
    const price = (name: WearableReplicaName) =>
      getArchiveWearablePrice({ name, game, now });

    expect(price("Frank Onesie Replica")).toBe(20); // Halloween 2025
    expect(price("Bat Aura Replica")).toBe(20); // Halloween 2026
  });

  describe("without Archive Island", () => {
    const { API_URL } = CONFIG;
    beforeEach(() => {
      CONFIG.API_URL = "https://api.example.com";
    });
    afterEach(() => {
      CONFIG.API_URL = API_URL;
    });

    it("is unavailable", () => {
      expect(() => buy(farm(50), "Cowboy Hat Replica")).toThrow(
        "Archive Island is not available",
      );
    });
  });
});
