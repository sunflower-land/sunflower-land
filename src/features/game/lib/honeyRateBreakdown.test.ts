import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import { TEST_FARM } from "./constants";
import type { GameState, PlacedItem } from "../types/game";
import type { ScheduledWeatherEvent } from "../types/weather";
import { getHoneyRateBreakdown } from "./honeyRateBreakdown";

const HOUR = 60 * 60 * 1000;

// A three-day Flood opening the spring week of 2026-11-16.
const FLOOD: ScheduledWeatherEvent = {
  name: "flood",
  startAt: Date.UTC(2026, 10, 16),
  endAt: Date.UTC(2026, 10, 19),
};
const MID_FLOOD = FLOOD.startAt + 24 * HOUR;

// A three-day Bee Migration opening the summer week of 2026-11-23, before
// the one-day events.
const BEES: ScheduledWeatherEvent = {
  name: "beeMigration",
  startAt: Date.UTC(2026, 10, 23),
  endAt: Date.UTC(2026, 10, 26),
};
const MID_BEES = BEES.startAt + 24 * HOUR;

// Between the two events: no weather on the honey.
const CLEAR = Date.UTC(2026, 10, 20);

const placed = (fields: Partial<PlacedItem> = {}): PlacedItem => ({
  id: "1",
  coordinates: { x: 0, y: 0 },
  createdAt: 0,
  readyAt: 0,
  placedAt: FLOOD.startAt - HOUR,
  ...fields,
});

const farm = (
  collectibles: GameState["collectibles"] = {},
  fields: Partial<GameState> = {},
): GameState => ({
  ...TEST_FARM,
  // Threats start on the desert island; the tutorial island has no weather.
  island: { type: "desert" },
  inventory: {
    ...TEST_FARM.inventory,
    "Queen Bee": new Decimal(1),
    "Wildflower Lure": new Decimal(1),
    "Summer Guardian": new Decimal(1),
    "Spring Guardian": new Decimal(1),
  },
  bumpkin: { ...TEST_FARM.bumpkin, skills: {} },
  collectibles,
  buildings: {},
  beehives: {},
  boostHistory: undefined,
  weather: { forecast: [FLOOD, BEES], overlays: [] },
  ...fields,
});

const hyperBees: GameState["bumpkin"] = {
  ...TEST_FARM.bumpkin,
  skills: { "Hyper Bees": 1 },
};

const QUEEN_BEE = {
  "Queen Bee": [placed({ id: "q", coordinates: { x: 8, y: 0 } })],
};
const LURE = { "Wildflower Lure": [placed()] };
const SUMMER_GUARDIAN = {
  "Summer Guardian": [placed({ id: "g", coordinates: { x: 4, y: 0 } })],
};
const SPRING_GUARDIAN = {
  "Spring Guardian": [placed({ id: "s", coordinates: { x: 4, y: 4 } })],
};

describe("getHoneyRateBreakdown", () => {
  it("has no rows for an unboosted hive in clear weather", () => {
    expect(
      getHoneyRateBreakdown({ game: farm(), now: CLEAR, speed: 1 }),
    ).toEqual({
      rows: [],
      boosted: false,
    });
  });

  it("lists a permanent boost", () => {
    expect(
      getHoneyRateBreakdown({ game: farm(QUEEN_BEE), now: CLEAR, speed: 2 }),
    ).toEqual({
      rows: [{ name: "Queen Bee", value: "+1" }],
      boosted: true,
    });
  });

  it("lists Bee Migration's own +0.2 as a weather row", () => {
    expect(
      getHoneyRateBreakdown({ game: farm(), now: MID_BEES, speed: 1.2 }),
    ).toEqual({
      rows: [{ weatherEvent: "beeMigration", value: "+0.2" }],
      boosted: true,
    });
  });

  it("lists the Guardian's and the Lure's shares after Bee Migration", () => {
    // 1 + 1 (Queen Bee) + 0.2 (event) + 0.1 (Guardian) + 1.875 (Lure, with
    // the Guardian) = 4.175, shown rounded down to 2 places as "4.17", so the
    // Lure's row reads +1.87 to add up to it.
    expect(
      getHoneyRateBreakdown({
        game: farm({ ...QUEEN_BEE, ...LURE, ...SUMMER_GUARDIAN }),
        now: MID_BEES,
        speed: 4.175,
      }),
    ).toEqual({
      rows: [
        { name: "Queen Bee", value: "+1" },
        { weatherEvent: "beeMigration", value: "+0.2" },
        { name: "Summer Guardian", value: "+0.1" },
        { name: "Wildflower Lure", value: "+1.87" },
      ],
      boosted: true,
    });
  });

  it("lists the Lure at +1.25 without the Guardian", () => {
    expect(
      getHoneyRateBreakdown({ game: farm(LURE), now: MID_BEES, speed: 2.45 })
        .rows,
    ).toEqual([
      { weatherEvent: "beeMigration", value: "+0.2" },
      { name: "Wildflower Lure", value: "+1.25" },
    ]);
  });

  it("lists the Lure at its flower's bonus", () => {
    // 1 + 0.2 (event) + 1.5 (Lure made with a Primula Enigma) = 2.7.
    expect(
      getHoneyRateBreakdown({
        game: farm(LURE, {
          weather: {
            forecast: [FLOOD, BEES],
            overlays: [],
            lureFlower: "Primula Enigma",
          },
        }),
        now: MID_BEES,
        speed: 2.7,
      }).rows,
    ).toEqual([
      { weatherEvent: "beeMigration", value: "+0.2" },
      { name: "Wildflower Lure", value: "+1.5" },
    ]);
  });

  it("lists a one-day Bee Migration's shares", () => {
    // The spring week of 2027-04-05: 1 + 0.5 (event) + 0.5 (Guardian) + 2.5
    // (Lure, with the Guardian) = 4.5.
    const DAY_BEES: ScheduledWeatherEvent = {
      name: "beeMigration",
      startAt: Date.UTC(2027, 3, 7),
      endAt: Date.UTC(2027, 3, 8),
    };

    expect(
      getHoneyRateBreakdown({
        game: farm(
          { ...LURE, ...SPRING_GUARDIAN },
          { weather: { forecast: [DAY_BEES], overlays: [] } },
        ),
        now: DAY_BEES.startAt + HOUR,
        speed: 4.5,
      }).rows,
    ).toEqual([
      { weatherEvent: "beeMigration", value: "+0.5" },
      { name: "Spring Guardian", value: "+0.5" },
      { name: "Wildflower Lure", value: "+2.5" },
    ]);
  });

  it("lists a Flood as a final x0.5 row that is no boost", () => {
    expect(
      getHoneyRateBreakdown({ game: farm(), now: MID_FLOOD, speed: 0.5 }),
    ).toEqual({
      rows: [{ weatherEvent: "flood", value: "x0.5" }],
      boosted: false,
    });
  });

  it("puts the Flood after the boosts it halves", () => {
    // (1 + 1) x 0.5 = 1: the Flood cancels the Queen Bee out, so no boost.
    expect(
      getHoneyRateBreakdown({
        game: farm(QUEEN_BEE),
        now: MID_FLOOD,
        speed: 1,
      }),
    ).toEqual({
      rows: [
        { name: "Queen Bee", value: "+1" },
        { weatherEvent: "flood", value: "x0.5" },
      ],
      boosted: false,
    });
  });

  it("is no boost when the Flood takes the speed below the base", () => {
    // (1 + 0.1) x 0.5 = 0.55.
    expect(
      getHoneyRateBreakdown({
        game: farm({}, { bumpkin: hyperBees }),
        now: MID_FLOOD,
        speed: 0.55,
      }),
    ).toEqual({
      rows: [
        { name: "Hyper Bees", value: "+0.1" },
        { weatherEvent: "flood", value: "x0.5" },
      ],
      boosted: false,
    });
  });

  it("is a boost when the speed beats the base despite the Flood", () => {
    // (1 + 1 + 0.1) x 0.5 = 1.05.
    expect(
      getHoneyRateBreakdown({
        game: farm(QUEEN_BEE, { bumpkin: hyperBees }),
        now: MID_FLOOD,
        speed: 1.05,
      }).boosted,
    ).toBe(true);
  });

  it("has no Flood row while the season's Guardian protects the farm", () => {
    expect(
      getHoneyRateBreakdown({
        game: farm(SPRING_GUARDIAN),
        now: MID_FLOOD,
        speed: 1,
      }).rows,
    ).toEqual([]);
  });

  it("has no rows when they wouldn't add up to the speed shown", () => {
    // The hive's speed was set when its flower was attached, e.g. while a
    // Bear Shrine (+0.5) that has since expired was still active: 1 + 1 + 0.5.
    expect(
      getHoneyRateBreakdown({ game: farm(QUEEN_BEE), now: CLEAR, speed: 2.5 }),
    ).toEqual({ rows: [], boosted: false });
  });

  describe("without the Weather flag", () => {
    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    it("has no weather rows", () => {
      expect(
        getHoneyRateBreakdown({ game: farm(LURE), now: MID_BEES, speed: 1 })
          .rows,
      ).toEqual([]);
      expect(
        getHoneyRateBreakdown({ game: farm(), now: MID_FLOOD, speed: 1 }).rows,
      ).toEqual([]);
    });
  });
});
