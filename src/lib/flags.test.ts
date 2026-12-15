import Decimal from "decimal.js-light";
import { hasFeatureAccess, hasTimeBasedFeatureAccess } from "./flags";
import { TEST_FARM } from "features/game/lib/constants";
import { CONFIG } from "./config";
import type { GameState } from "features/game/types/game";

describe("hasFeatureAccess", () => {
  let previousNetwork: (typeof CONFIG)["NETWORK"];

  beforeEach(() => {
    previousNetwork = CONFIG.NETWORK;
    CONFIG.NETWORK = "mainnet";
  });

  afterEach(() => {
    CONFIG.NETWORK = previousNetwork;
  });

  it("returns true for a beta feature if the player has a beta pass", () => {
    expect(
      hasFeatureAccess(
        {
          ...TEST_FARM,
          inventory: { "Beta Pass": new Decimal(1) },
        },
        "JEST_TEST",
      ),
    ).toBe(true);
  });

  it("returns false for a beta feature if the player does not have a beta pass", () => {
    expect(hasFeatureAccess(TEST_FARM, "JEST_TEST")).toBe(false);
  });

  it("returns true if on amoy and does not have a beta pass", () => {
    CONFIG.NETWORK = "amoy";
    expect(hasFeatureAccess(TEST_FARM, "JEST_TEST")).toBe(true);
  });

  // Regression: buff-label/empty-state callers (e.g. the Pet Guide Shrines tab)
  // invoke feature-gated code with `{} as GameState` (no inventory). On mainnet
  // the beta flag must read inventory safely and return false, not crash.
  it("does not throw for a beta feature when the game has no inventory", () => {
    expect(() => hasFeatureAccess({} as GameState, "JEST_TEST")).not.toThrow();
    expect(hasFeatureAccess({} as GameState, "JEST_TEST")).toBe(false);
  });
});

describe("hasTimeBasedFeatureAccess", () => {
  let previousNetwork: (typeof CONFIG)["NETWORK"];

  beforeEach(() => {
    previousNetwork = CONFIG.NETWORK;
    CONFIG.NETWORK = "mainnet";
  });

  afterEach(() => {
    CONFIG.NETWORK = previousNetwork;
    jest.useRealTimers();
  });

  describe("TICKETS_FROM_COIN_NPC", () => {
    it("is false before the start date", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "TICKETS_FROM_COIN_NPC",
          now: new Date("2026-02-23T23:59:59Z").getTime(),
          game: TEST_FARM,
        }),
      ).toBe(false);
    });

    it("is true on the start date", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "TICKETS_FROM_COIN_NPC",
          now: new Date("2026-02-24T00:00:00Z").getTime(),
          game: TEST_FARM,
        }),
      ).toBe(true);
    });
  });

  describe("HALLOWEEN_2026_EVENT_FLAG", () => {
    it("is false for players without beta before the event start", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "HALLOWEEN_2026_EVENT_FLAG",
          now: new Date("2026-10-20T12:00:00Z").getTime(),
          game: TEST_FARM,
        }),
      ).toBe(false);
    });

    it("is true for players with beta before the event start", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "HALLOWEEN_2026_EVENT_FLAG",
          now: new Date("2026-10-20T12:00:00Z").getTime(),
          game: {
            ...TEST_FARM,
            inventory: {
              ...TEST_FARM.inventory,
              "Beta Pass": new Decimal(1),
            },
          },
        }),
      ).toBe(true);
    });

    it("is true at the exact public start instant without beta", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "HALLOWEEN_2026_EVENT_FLAG",
          now: new Date("2026-10-26T00:00:00Z").getTime(),
          game: TEST_FARM,
        }),
      ).toBe(true);
    });

    it("is true during the window after public start for players without beta", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "HALLOWEEN_2026_EVENT_FLAG",
          now: new Date("2026-10-29T12:00:00Z").getTime(),
          game: TEST_FARM,
        }),
      ).toBe(true);
    });

    it("is false from the end date onward", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "HALLOWEEN_2026_EVENT_FLAG",
          now: new Date("2026-11-02T00:00:00Z").getTime(),
          game: TEST_FARM,
        }),
      ).toBe(false);
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "HALLOWEEN_2026_EVENT_FLAG",
          now: new Date("2026-11-04T00:00:00Z").getTime(),
          game: TEST_FARM,
        }),
      ).toBe(false);
    });
  });

  describe("PET_FOOD_REBALANCE", () => {
    // Beta Pass holders from Wed 16 Dec 2026 00:00 UTC, everyone from
    // Fri 18 Dec 2026 00:00 UTC.
    const betaStart = new Date("2026-12-16T00:00:00Z").getTime();
    const publicStart = new Date("2026-12-18T00:00:00Z").getTime();
    const betaTester = {
      ...TEST_FARM,
      inventory: { "Beta Pass": new Decimal(1) },
    };

    const hasAccess = (game: GameState, now: number) =>
      hasTimeBasedFeatureAccess({
        featureName: "PET_FOOD_REBALANCE",
        game,
        now,
      });

    it("is off for a Beta Pass holder on mainnet before the beta start", () => {
      expect(hasAccess(betaTester, betaStart - 1)).toBe(false);
    });

    it("is on for a Beta Pass holder on mainnet from the beta start", () => {
      expect(hasAccess(betaTester, betaStart)).toBe(true);
    });

    it("is off on mainnet without a Beta Pass before the public start", () => {
      expect(hasAccess(TEST_FARM, publicStart - 1)).toBe(false);
    });

    it("is on for everyone on mainnet from the public start", () => {
      expect(hasAccess(TEST_FARM, publicStart)).toBe(true);
      expect(hasAccess(betaTester, publicStart)).toBe(true);
    });

    it("is on for everyone on testnet before either date", () => {
      CONFIG.NETWORK = "amoy";
      expect(hasAccess(TEST_FARM, betaStart - 1)).toBe(true);
    });
  });

  describe("WEATHER", () => {
    // Public go-live: Mon 7 Dec 2026 00:00 UTC.
    const goLive = new Date("2026-12-07T00:00:00Z").getTime();

    it("is on for a Beta Pass holder on mainnet before the go-live", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "WEATHER",
          now: goLive - 1,
          game: {
            ...TEST_FARM,
            username: "not-on-the-team",
            inventory: { "Beta Pass": new Decimal(1) },
          },
        }),
      ).toBe(true);
    });

    it("is off on mainnet without a Beta Pass before the go-live, even for a team username", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "WEATHER",
          now: goLive - 1,
          game: { ...TEST_FARM, username: "Elias" },
        }),
      ).toBe(false);
    });

    it("is on for everyone on mainnet from the go-live", () => {
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "WEATHER",
          now: goLive,
          game: TEST_FARM,
        }),
      ).toBe(true);
      expect(
        hasTimeBasedFeatureAccess({
          featureName: "WEATHER",
          now: goLive + 365 * 24 * 60 * 60 * 1000,
          game: TEST_FARM,
        }),
      ).toBe(true);
    });
  });

  it("HALLOWEEN_2026 is true at mocked wall clock during the window", () => {
    jest.useFakeTimers();
    const t = new Date("2026-10-29T12:00:00Z").getTime();
    jest.setSystemTime(t);
    expect(
      hasTimeBasedFeatureAccess({
        featureName: "HALLOWEEN_2026_EVENT_FLAG",
        now: t,
        game: TEST_FARM,
      }),
    ).toBe(true);
  });
});
