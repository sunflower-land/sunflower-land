import { describe, expect, it, vi } from "vite-plus/test";
import { INITIAL_FARM } from "../../lib/constants";
import { TEST_BUMPKIN } from "../../lib/bumpkinData";
import type { GameState, PlacedItem } from "../../types/game";
import type { ScheduledWeatherEvent } from "../../types/weather";
import { getCropYieldAmount } from "./harvest";
import { getFruitYield } from "./fruitHarvested";
import { getGreenhouseCropYieldAmount } from "./harvestGreenHouse";

const HOUR = 60 * 60 * 1000;

// The windfalls in the schedule: Bountiful Harvest on Sunday of the desert's
// summer week of 2027-03-15, Fish Frenzy on Friday of the spring island's
// autumn week of 2027-01-25. Catches are rolled on the server, so only
// Bountiful Harvest is tested here.
const HARVEST: ScheduledWeatherEvent = {
  name: "bountifulHarvest",
  startAt: Date.UTC(2027, 2, 21),
  endAt: Date.UTC(2027, 2, 22),
};
const FRENZY: ScheduledWeatherEvent = {
  name: "fishFrenzy",
  startAt: Date.UTC(2027, 0, 29),
  endAt: Date.UTC(2027, 0, 30),
};
const MID_HARVEST = HARVEST.startAt + 12 * HOUR;

const placed = (fields: Partial<PlacedItem> = {}): PlacedItem => ({
  id: "1",
  coordinates: { x: 0, y: 0 },
  createdAt: 0,
  readyAt: 0,
  ...fields,
});

const farm = (
  collectibles: GameState["collectibles"] = {},
  skills: GameState["bumpkin"]["skills"] = {},
): GameState => ({
  ...INITIAL_FARM,
  // Weather skips the tutorial island.
  island: { type: "spring" },
  bumpkin: { ...TEST_BUMPKIN, skills },
  collectibles,
  boostHistory: undefined,
  // The client reads the forecast; the server reads the whole schedule.
  weather: { forecast: [HARVEST, FRENZY] },
});

const sunflowers = (game: GameState, createdAt = MID_HARVEST) =>
  getCropYieldAmount({
    crop: "Sunflower",
    game,
    createdAt,
    prngArgs: { farmId: 1, counter: 0 },
  }).amount;

const apples = (game: GameState, createdAt = MID_HARVEST) =>
  getFruitYield({
    name: "Apple",
    game,
    now: createdAt,
    prngArgs: { farmId: 1, counter: 0 },
  }).amount;

describe("Bountiful Harvest (weather)", () => {
  it("leaves crops and fruit alone outside the event", () => {
    const game = farm();

    const outside = HARVEST.startAt - HOUR;

    expect(sunflowers(game, outside)).toBe(1);
    expect(apples(game, outside)).toBe(1);
  });

  it("adds 1 to each crop harvest", () => {
    expect(sunflowers(farm())).toBe(2);
  });

  it("adds 1 to each fruit harvest", () => {
    expect(apples(farm())).toBe(2);
  });

  it("adds 1 to fractional boosts", () => {
    // Lemon 1 + Camel Onesie 0.1 + Lemon Shark 0.2 + Lemon Shield 1
    // + Bountiful Harvest 1 = 3.3.
    const base = farm({ "Lemon Shark": [placed()] });
    const game: GameState = {
      ...base,
      bumpkin: {
        ...base.bumpkin,
        equipped: {
          ...base.bumpkin.equipped,
          onesie: "Camel Onesie",
          secondaryTool: "Lemon Shield",
        },
      },
    };

    const amount = getFruitYield({
      name: "Lemon",
      game,
      now: MID_HARVEST,
      prngArgs: { farmId: 1, counter: 0 },
    }).amount;

    expect(amount).toBe(3.3);
  });

  it("adds 1 to Greenhouse crops and fruit", () => {
    const greenhouse = (crop: "Rice" | "Grape") =>
      getGreenhouseCropYieldAmount({
        crop,
        game: farm(),
        createdAt: MID_HARVEST,
        prngArgs: { farmId: 1, counter: 0 },
      }).amount;

    expect(greenhouse("Rice")).toBe(2);
    expect(greenhouse("Grape")).toBe(2);
  });

  it("adds 2 when the summer Guardian was out when it started", () => {
    const game = farm({
      "Summer Guardian": [placed({ placedAt: HARVEST.startAt - HOUR })],
    });

    expect(sunflowers(game)).toBe(3);
    expect(apples(game)).toBe(3);
  });

  it("adds 1 when the Guardian came out after the start", () => {
    const game = farm({
      "Summer Guardian": [placed({ placedAt: HARVEST.startAt + HOUR })],
    });

    expect(sunflowers(game)).toBe(2);
    expect(apples(game)).toBe(2);
  });

  it("adds its bonus on top of the other boosts", () => {
    // Onion 1 + Giant Onion 3 + Bountiful Harvest 1 = 5.
    const amount = getCropYieldAmount({
      crop: "Onion",
      game: farm({ "Giant Onion": [placed()] }),
      createdAt: MID_HARVEST,
      prngArgs: { farmId: 1, counter: 0 },
    }).amount;

    expect(amount).toBe(5);
  });

  it("ignores a leftover calendar Bountiful Harvest", () => {
    // A calendar record from before the weather can still be active. The client
    // checks it against the clock, so pin it to the harvest.
    vi.useFakeTimers({ now: MID_HARVEST });
    try {
      const game: GameState = {
        ...farm(),
        calendar: {
          dates: [],
          bountifulHarvest: {
            startedAt: MID_HARVEST - HOUR,
            triggeredAt: MID_HARVEST - HOUR,
          },
        },
      };

      expect(sunflowers(game)).toBe(2);
      expect(apples(game)).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
