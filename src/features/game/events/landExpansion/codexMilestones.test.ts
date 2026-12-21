import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import {
  getCodexSectionProgress,
  registerCodexItems,
} from "features/game/lib/codexRegistration";
import { processEvent } from "features/game/lib/processEvent";
import { CHAPTERS } from "features/game/types/chapters";
import {
  COLLECTION_SECTIONS,
  DISCOVERY_SECTIONS,
  getCodexSectionItems,
  type CodexSection,
} from "features/game/types/codexSections";
import {
  CRUSTACEANS,
  type CrustaceanName,
} from "features/game/types/crustaceans";
import { FISH } from "features/game/types/fishing";
import { FLOWERS, type FlowerName } from "features/game/types/flowers";
import type { GameState } from "features/game/types/game";
import {
  COLLECTION_MILESTONES,
  FLOWER_MILESTONES,
  MILESTONES,
  type MilestoneName,
} from "features/game/types/milestones";
import { CONFIG } from "lib/config";
import { getKeys } from "lib/object";

// Cave Dwellers is running, and every earlier chapter has ended
const now = new Date("2026-12-15T10:00:00Z").getTime();

const FARM: GameState = {
  ...INITIAL_FARM,
  inventory: {},
  wardrobe: {},
  farmActivity: {},
  milestones: {},
  flowers: { ...INITIAL_FARM.flowers, discovered: {} },
};

const harvested = (names: FlowerName[], amount = 1): GameState => ({
  ...FARM,
  farmActivity: Object.fromEntries(
    names.map((name) => [`${name} Harvested`, amount]),
  ),
});

const registered = (sections: CodexSection[]): GameState => ({
  ...FARM,
  codex: {
    registered: Object.fromEntries(
      sections
        .filter((section) => COLLECTION_SECTIONS.includes(section as never))
        .flatMap((section) => {
          const items = getCodexSectionItems(section as never);
          return [...items.collectibles, ...items.wearables];
        })
        .map((name) => [name, now]),
    ),
  },
});

const claim = (state: GameState, milestone: MilestoneName, createdAt = now) =>
  processEvent({
    state,
    action: { type: "milestone.claimed", milestone },
    createdAt,
    farmId: 1,
  }) as GameState;

const claimSection = (state: GameState, section: CodexSection) =>
  processEvent({
    state,
    action: { type: "codexSection.claimed", section },
    createdAt: now,
    farmId: 1,
  }) as GameState;

const ALL_FLOWERS = getKeys(FLOWERS);

describe("flower milestones", () => {
  it.each(getKeys(FLOWER_MILESTONES))("%s can be completed", (name) => {
    expect(() => claim(harvested(ALL_FLOWERS, 100), name)).not.toThrow();
    expect(() => claim(FARM, name)).toThrow("You do not meet the requirements");
  });

  it("gives every flower milestone a reward", () => {
    getKeys(FLOWER_MILESTONES).forEach((name) => {
      expect(getKeys(FLOWER_MILESTONES[name].reward)).toHaveLength(1);
    });
  });

  it("adds an item reward to the inventory", () => {
    const state = claim(
      {
        ...harvested(ALL_FLOWERS),
        inventory: { "Treasure Key": new Decimal(2) },
      },
      "Sunpetal Savant",
    );

    expect(state.inventory["Treasure Key"]).toEqual(new Decimal(3));
  });

  it("gives the Blossom Dumbo for discovering every flower", () => {
    const state = claim(harvested(ALL_FLOWERS), "Master Botanist");

    expect(state.wardrobe["Blossom Dumbo"]).toBe(1);
  });

  it("needs every single flower for the Blossom Dumbo", () => {
    expect(() =>
      claim(harvested(ALL_FLOWERS.slice(1)), "Master Botanist"),
    ).toThrow("You do not meet the requirements");
  });

  // The Codex shows a flower as found from its recorded crossbreeds too
  it("counts a flower found before harvests were tracked", () => {
    const [first, ...rest] = ALL_FLOWERS;
    const state = harvested(rest);
    state.flowers = {
      ...state.flowers,
      discovered: { [first]: ["Sunflower"] },
    };

    expect(() => claim(state, "Master Botanist")).not.toThrow();
  });
});

describe("collection milestones", () => {
  it.each(getKeys(COLLECTION_MILESTONES))("%s can be completed", (name) => {
    expect(() => claim(registered(COLLECTION_SECTIONS), name)).not.toThrow();
    expect(() => claim(FARM, name)).toThrow("You do not meet the requirements");
  });

  it("starts the farm buff when everything is collected", () => {
    const before = registered(COLLECTION_SECTIONS);
    const state = claim(before, "Codex Legend");

    expect(state.codex?.buffWindows).toEqual([{ from: now }]);
    expect(state.codex?.registered).toEqual(before.codex?.registered);
  });

  it.each(COLLECTION_SECTIONS)("needs %s for the farm buff", (missing) => {
    const state = registered(
      COLLECTION_SECTIONS.filter((section) => section !== missing),
    );

    expect(() => claim(state, "Codex Legend")).toThrow(
      "You do not meet the requirements",
    );
  });

  it("keeps the farm buff when a section reward is claimed later", () => {
    const state = claimSection(
      claim(registered(COLLECTION_SECTIONS), "Codex Legend"),
      "Great Bloom",
    );

    expect(state.codex?.buffWindows).toEqual([{ from: now }]);
  });

  it("doesn't start the farm buff before the milestone is claimed", () => {
    const state = claimSection(registered(COLLECTION_SECTIONS), "Great Bloom");

    expect(state.codex?.buffWindows).toBeUndefined();
  });

  it("can't be claimed twice", () => {
    const state = claim(registered(COLLECTION_SECTIONS), "Codex Legend");

    expect(() => claim(state, "Codex Legend", now + 1)).toThrow(
      "You already have this milestone",
    );
  });
});

describe("farm buff and new content", () => {
  const START = CHAPTERS["Cave Dwellers"].startDate.getTime();
  const DAY = 24 * 60 * 60 * 1000;

  const claimedBefore = () =>
    claim(
      registered(
        COLLECTION_SECTIONS.filter((section) => section !== "Cave Dwellers"),
      ),
      "Codex Legend",
      START - DAY,
    );

  it("ends the moment a new chapter starts, even if the player is away", () => {
    expect(claimedBefore().codex?.buffWindows).toEqual([
      { from: START - DAY, to: START },
    ]);
  });

  it("stays off while the new chapter is incomplete", () => {
    const state = registerCodexItems(claimedBefore(), START + DAY);

    expect(state.codex?.buffWindows).toEqual([
      { from: START - DAY, to: START },
    ]);
  });

  it("comes back by itself once the new chapter is complete", () => {
    const before = claimedBefore();
    const { collectibles, wearables } = getCodexSectionItems("Cave Dwellers");
    const state = registerCodexItems(
      {
        ...before,
        inventory: Object.fromEntries(
          collectibles.map((name) => [name, new Decimal(1)]),
        ),
        wardrobe: Object.fromEntries(wearables.map((name) => [name, 1])),
      },
      START + 5 * DAY,
    );

    expect(state.codex?.buffWindows).toEqual([
      { from: START - DAY, to: START },
      { from: START + 5 * DAY },
    ]);
  });

  describe("auction items", () => {
    const END = CHAPTERS["Cave Dwellers"].endDate.getTime();
    // Auction items count 30 days after their chapter ends
    const GRACE_END = END + 30 * DAY;
    const AUCTION_ITEMS = [
      "Piggy Bank",
      "Big Bad Wolf",
      "Stick House",
      "Brick House",
      "Giant Truffle",
      "Hercules Beetle Hat",
      "Firefly Aura",
      "Antique Dress",
      "Harpoon",
    ] as const;

    const without = (names: readonly string[]): GameState => {
      const state = registered(COLLECTION_SECTIONS);
      return {
        ...state,
        codex: {
          registered: Object.fromEntries(
            Object.entries(state.codex?.registered ?? {}).filter(
              ([name]) => !names.includes(name),
            ),
          ),
        },
      };
    };

    it("aren't needed while their chapter is live", () => {
      const state = claim(without(AUCTION_ITEMS), "Codex Legend");

      expect(state.codex?.buffWindows).toEqual([{ from: now, to: GRACE_END }]);
    });

    it("are the only thing a live chapter leaves out", () => {
      expect(() =>
        claim(without([...AUCTION_ITEMS, "Straw House"]), "Codex Legend"),
      ).toThrow("You do not meet the requirements");
    });

    it("aren't needed until the grace period is over", () => {
      const state = without(AUCTION_ITEMS);

      expect(() => claim(state, "Codex Legend", GRACE_END - 1)).not.toThrow();
      expect(() => claim(state, "Codex Legend", GRACE_END)).toThrow(
        "You do not meet the requirements",
      );
    });

    it("keep the buff on when they are all found during the grace period", () => {
      const claimed = claim(without(AUCTION_ITEMS), "Codex Legend");
      const state = registerCodexItems(
        { ...claimed, codex: { ...claimed.codex, ...found(claimed) } },
        END + DAY,
      );

      expect(state.codex?.buffWindows).toEqual([{ from: now }]);
    });

    it("are still needed from chapters that ended long ago", () => {
      // Won in a Salt Awakening auction
      expect(() => claim(without(["Crab House"]), "Codex Legend")).toThrow(
        "You do not meet the requirements",
      );
    });

    it("are still needed for the section's own reward", () => {
      expect(() =>
        claimSection(without(AUCTION_ITEMS), "Cave Dwellers"),
      ).toThrow();
    });

    const found = (state: GameState) => ({
      registered: {
        ...state.codex?.registered,
        ...Object.fromEntries(AUCTION_ITEMS.map((name) => [name, now])),
      },
    });
  });

  // A new event year has no date in the code, so it counts once it's seen
  it("ends when a new entry appears in a complete Codex", () => {
    const claimed = claim(registered(COLLECTION_SECTIONS), "Codex Legend");
    const registeredNow = { ...claimed.codex?.registered };
    delete registeredNow["Easter Basket"];
    const state = registerCodexItems(
      { ...claimed, codex: { ...claimed.codex, registered: registeredNow } },
      now + DAY,
    );

    expect(state.codex?.buffWindows).toEqual([{ from: now, to: now + DAY }]);
  });

  it("returns the same state when nothing changed", () => {
    const state = claim(registered(COLLECTION_SECTIONS), "Codex Legend");

    expect(registerCodexItems(state, now + DAY)).toBe(state);
  });
});

describe("fish and flower sections", () => {
  const ALL_FOUND: GameState = {
    ...harvested(ALL_FLOWERS),
    farmActivity: {
      ...harvested(ALL_FLOWERS).farmActivity,
      ...Object.fromEntries(
        [...getKeys(FISH), ...CRUSTACEANS].map((name) => [`${name} Caught`, 1]),
      ),
    },
  };

  it("covers every fish, crustacean and flower once", () => {
    const total = DISCOVERY_SECTIONS.reduce(
      (sum, section) => sum + getCodexSectionProgress(FARM, section).total,
      0,
    );

    expect(total).toBe(
      getKeys(FISH).length + CRUSTACEANS.length + ALL_FLOWERS.length,
    );
  });

  it.each(DISCOVERY_SECTIONS)("pays for %s once, when complete", (section) => {
    expect(() => claimSection(FARM, section)).toThrow(
      "Codex section is not complete",
    );

    const state = claimSection(ALL_FOUND, section);

    expect(getKeys(state.inventory)).toHaveLength(1);
    expect(() => claimSection(state, section)).toThrow(
      "Codex section reward already claimed",
    );
  });

  it("doesn't count owning a fish that was never caught", () => {
    const state: GameState = {
      ...FARM,
      inventory: Object.fromEntries(
        CRUSTACEANS.map((name: CrustaceanName) => [name, new Decimal(1)]),
      ),
    };

    expect(() => claimSection(state, "Crustaceans")).toThrow(
      "Codex section is not complete",
    );
  });
});

describe("without Archive Island", () => {
  const { API_URL } = CONFIG;
  beforeEach(() => {
    CONFIG.API_URL = "https://api.example.com";
  });
  afterEach(() => {
    CONFIG.API_URL = API_URL;
  });

  it.each([...getKeys(FLOWER_MILESTONES), ...getKeys(COLLECTION_MILESTONES)])(
    "%s is unavailable",
    (name) => {
      expect(MILESTONES[name]).toBeDefined();
      expect(() => claim(harvested(ALL_FLOWERS, 100), name)).toThrow(
        "This milestone is not available",
      );
    },
  );
});
