import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import {
  getCodexSectionProgress,
  hasCodexEntry,
} from "features/game/lib/codexRegistration";
import { processEvent } from "features/game/lib/processEvent";
import { ARCHIVE_PLACEHOLDERS } from "features/game/types/archive";
import type { ChapterName } from "features/game/types/chapters";
import type { GameState } from "features/game/types/game";
import { CONFIG } from "lib/config";

// Cave Dwellers is running; Ascension Age and older have ended
const now = new Date("2026-12-15T10:00:00Z").getTime();
const PRICE = ARCHIVE_PLACEHOLDERS.BANNER_TICKET_PRICE;

const farm = (tickets: number): GameState => ({
  ...INITIAL_FARM,
  inventory: { "Archive Ticket": new Decimal(tickets) },
  wardrobe: {},
});

const buy = (state: GameState, chapter: ChapterName) =>
  processEvent({
    state,
    action: { type: "bannerTicket.bought", chapter },
    createdAt: now,
    farmId: 1,
  }) as GameState;

describe("bannerTicket.bought", () => {
  it("rejects the running chapter", () => {
    expect(() => buy(farm(PRICE), "Cave Dwellers")).toThrow(
      "Banner is not in the archive",
    );
  });

  it("rejects a chapter whose banner has no Codex entry", () => {
    expect(() => buy(farm(PRICE), "Solar Flare")).toThrow(
      "Banner is not in the archive",
    );
  });

  it("rejects a chapter that doesn't exist", () => {
    expect(() => buy(farm(PRICE), "Nowhere" as ChapterName)).toThrow(
      "Banner is not in the archive",
    );
  });

  it("requires enough tickets", () => {
    expect(() => buy(farm(PRICE - 1), "Great Bloom")).toThrow(
      "Insufficient Archive Tickets",
    );
  });

  it("marks the banner as collected without giving it", () => {
    const before = farm(PRICE + 3);
    const state = buy(before, "Great Bloom");

    expect(hasCodexEntry(before, "Great Bloom Banner")).toBe(false);
    expect(hasCodexEntry(state, "Great Bloom Banner")).toBe(true);
    expect(state.codex?.registered).toEqual({ "Great Bloom Banner": now });
    // Only the tickets change: no banner and no ticket item to hold
    expect(state.inventory).toEqual({ "Archive Ticket": new Decimal(3) });
  });

  it("moves the section one entry closer to complete", () => {
    const before = farm(PRICE);
    const state = buy(before, "Great Bloom");

    expect(getCodexSectionProgress(state, "Great Bloom").found).toEqual(
      getCodexSectionProgress(before, "Great Bloom").found + 1,
    );
  });

  it("can't be bought twice", () => {
    const state = buy(farm(PRICE * 2), "Great Bloom");

    expect(() => buy(state, "Great Bloom")).toThrow(
      "Banner is already in the Codex",
    );
  });

  it("isn't sold to a player who has the real banner", () => {
    const state = farm(PRICE);
    state.inventory["Great Bloom Banner"] = new Decimal(1);

    expect(() => buy(state, "Great Bloom")).toThrow(
      "Banner is already in the Codex",
    );
  });

  it("keeps claimed section rewards", () => {
    const state = buy(
      {
        ...farm(PRICE),
        codex: { registered: {}, claimed: { "Easter 2025": 5 } },
      },
      "Great Bloom",
    );

    expect(state.codex?.claimed).toEqual({ "Easter 2025": 5 });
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
      expect(() => buy(farm(PRICE), "Great Bloom")).toThrow(
        "Archive Island is not available",
      );
    });
  });
});
