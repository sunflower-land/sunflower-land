import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import { getCodexSectionProgress } from "features/game/lib/codexRegistration";
import { processEvent } from "features/game/lib/processEvent";
import {
  COLLECTION_SECTIONS,
  getCodexSectionItems,
  getCodexSectionReward,
  type CollectionSection,
  type CodexSectionReward,
} from "features/game/types/codexSections";
import type { GameState } from "features/game/types/game";
import { CONFIG } from "lib/config";
import { getKeys } from "lib/object";

const now = new Date("2026-12-15T10:00:00Z").getTime();

const CHAPTER: CollectionSection = "Great Bloom";
const EVENT: CollectionSection = "Easter 2025";

const withEntries = (
  section: CollectionSection,
  { missing = 0 }: { missing?: number } = {},
): GameState => {
  const { collectibles, wearables } = getCodexSectionItems(section);
  const entries = [...collectibles, ...wearables].slice(missing);

  return {
    ...INITIAL_FARM,
    inventory: {},
    wardrobe: {},
    codex: {
      registered: Object.fromEntries(entries.map((name) => [name, now])),
    },
  };
};

const claim = (state: GameState, section: CollectionSection, createdAt = now) =>
  processEvent({
    state,
    action: { type: "codexSection.claimed", section },
    createdAt,
    farmId: 1,
  }) as GameState;

describe("codexSection.claimed", () => {
  it("rejects a section that doesn't exist", () => {
    expect(() =>
      claim(INITIAL_FARM, "Nowhere" as unknown as CollectionSection),
    ).toThrow("Codex section does not exist");
  });

  it("rejects a section with nothing found", () => {
    expect(() =>
      claim({ ...INITIAL_FARM, inventory: {}, wardrobe: {} }, CHAPTER),
    ).toThrow("Codex section is not complete");
  });

  it("rejects a section missing a single entry", () => {
    expect(() => claim(withEntries(CHAPTER, { missing: 1 }), CHAPTER)).toThrow(
      "Codex section is not complete",
    );
  });

  it("doesn't count one section's entries towards another", () => {
    expect(() => claim(withEntries(CHAPTER), EVENT)).toThrow(
      "Codex section is not complete",
    );
  });

  it.each([CHAPTER, EVENT])("gives the %s reward", (section) => {
    const reward = getCodexSectionReward(section);
    const state = claim(
      { ...withEntries(section), inventory: { "Rare Key": new Decimal(7) } },
      section,
    );

    expect(getKeys(reward).length).toBeGreaterThan(0);
    getKeys(reward).forEach((name) => {
      const held = name === "Rare Key" ? 7 : 0;
      expect(state.inventory[name]).toEqual(
        new Decimal(held + (reward[name] ?? 0)),
      );
    });
    expect(state.codex?.claimed).toEqual({ [section]: now });
  });

  it("only pays once", () => {
    const state = claim(withEntries(CHAPTER), CHAPTER);

    expect(() => claim(state, CHAPTER, now + 1)).toThrow(
      "Codex section reward already claimed",
    );
  });

  it("claims each section separately", () => {
    const both: GameState = {
      ...withEntries(CHAPTER),
      codex: {
        registered: {
          ...withEntries(CHAPTER).codex?.registered,
          ...withEntries(EVENT).codex?.registered,
        },
      },
    };
    const state = claim(claim(both, CHAPTER), EVENT, now + 1);

    expect(state.codex?.claimed).toEqual({ [CHAPTER]: now, [EVENT]: now + 1 });
  });

  it("remembers the claim when a later item is registered", () => {
    const claimed = claim(withEntries(CHAPTER), CHAPTER);
    const state = claim(
      {
        ...claimed,
        inventory: { ...claimed.inventory, "Easter Basket": new Decimal(1) },
        codex: {
          ...claimed.codex,
          registered: {
            ...claimed.codex?.registered,
            ...withEntries(EVENT, { missing: 0 }).codex?.registered,
            "Easter Basket": undefined,
          },
        },
      },
      EVENT,
      now + 1,
    );

    expect(state.codex?.registered["Easter Basket"]).toEqual(now + 1);
    expect(state.codex?.claimed?.[CHAPTER]).toEqual(now);
  });

  it("still pays if an item was sold after it was registered", () => {
    const state = withEntries(CHAPTER);
    expect(state.inventory).toEqual({});
    expect(() => claim(state, CHAPTER)).not.toThrow();
  });

  it("has entries and a reward for every section", () => {
    COLLECTION_SECTIONS.forEach((section) => {
      expect(
        getCodexSectionProgress(INITIAL_FARM, section).total,
      ).toBeGreaterThan(0);
      expect(getKeys(getCodexSectionReward(section)).length).toBeGreaterThan(0);
    });
  });

  // Entries in each section, Dec 2026: the more there are, the rarer the key
  it.each<[CollectionSection, number, CodexSectionReward]>([
    ["Easter 2025", 11, { "Treasure Key": 1 }],
    ["Festival of Colors 2025", 14, { "Treasure Key": 1 }],
    ["April Fools 2026", 21, { "Treasure Key": 1 }],
    ["Halloween 2025", 22, { "Treasure Key": 1 }],
    ["Holiday 2025", 22, { "Treasure Key": 1 }],
    ["Colors 2026", 28, { "Rare Key": 1 }],
    ["Halloween 2026", 29, { "Rare Key": 1 }],
    ["Paw Prints", 30, { "Rare Key": 1 }],
    ["Crabs and Traps", 31, { "Rare Key": 1 }],
    ["Salt Awakening", 31, { "Rare Key": 1 }],
    ["Bull Run", 32, { "Rare Key": 1 }],
    ["Better Together", 32, { "Rare Key": 1 }],
    ["Winds of Change", 33, { "Luxury Key": 1 }],
    ["Great Bloom", 33, { "Luxury Key": 1 }],
    ["Ascension Age", 33, { "Luxury Key": 1 }],
    ["Cave Dwellers", 39, { "Luxury Key": 1 }],
    ["Pharaoh's Treasure", 49, { "Luxury Key": 1 }],
  ])("%s has %s entries and gives %o", (section, total, reward) => {
    expect(getCodexSectionProgress(INITIAL_FARM, section).total).toBe(total);
    expect(getCodexSectionReward(section)).toEqual(reward);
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
      expect(() => claim(withEntries(CHAPTER), CHAPTER)).toThrow(
        "Codex section rewards are not available",
      );
    });
  });
});
