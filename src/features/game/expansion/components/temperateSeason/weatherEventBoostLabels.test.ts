import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState, PlacedItem } from "features/game/types/game";
import type { ScheduledWeatherEvent } from "features/game/types/weather";
import {
  getWeatherEventBoosts,
  getWeatherEventGain,
  getWeatherEventPayoff,
} from "./weatherEventBoostLabels";

const HOUR = 60 * 60 * 1000;

// The spring week of 2026-12-14: a Heavy Rains, then a Flood.
const RAINS: ScheduledWeatherEvent = {
  name: "heavyRains",
  startAt: Date.UTC(2026, 11, 14),
  endAt: Date.UTC(2026, 11, 16),
};
const FLOOD: ScheduledWeatherEvent = {
  name: "flood",
  startAt: Date.UTC(2026, 11, 17),
  endAt: Date.UTC(2026, 11, 19),
};
const EVENTS = [RAINS, FLOOD];

const placed = (id: string): PlacedItem[] => [
  {
    id,
    coordinates: { x: 0, y: 0 },
    createdAt: 0,
    readyAt: 0,
    placedAt: RAINS.startAt - HOUR,
  },
];

const farm = (collectibles: GameState["collectibles"] = {}): GameState => ({
  ...TEST_FARM,
  // Weather skips the tutorial island.
  island: { type: "spring" },
  inventory: {
    ...TEST_FARM.inventory,
    "Spring Guardian": new Decimal(1),
    "Merino Wool Insulation": new Decimal(1),
    Sandbag: new Decimal(1),
  },
  collectibles,
  boostHistory: undefined,
  weather: { forecast: EVENTS, overlays: [] },
});

const boosts = (game: GameState, event: ScheduledWeatherEvent) =>
  getWeatherEventBoosts({
    game,
    event,
    events: EVENTS,
    now: RAINS.startAt + HOUR,
  });

// A Flood covered by its Sandbag or the Guardian leaves the farm as it is.
const FLOOD_COVERED = {
  labels: [],
  description: "Your resource nodes and beehives keep their normal speed",
};

describe("getWeatherEventBoosts", () => {
  it("shows the Heavy Rains loss with nothing placed", () => {
    expect(boosts(farm(), RAINS)).toEqual({
      labels: [
        expect.objectContaining({
          shortDescription: "-0.2 Crop Yield",
          labelType: "danger",
        }),
      ],
      description: "Your crop harvests are smaller",
    });
  });

  it("shows the Heavy Rains gain with its item placed", () => {
    const game = farm({ "Merino Wool Insulation": placed("m") });

    expect(boosts(game, RAINS)).toEqual({
      labels: [
        expect.objectContaining({
          shortDescription: "+0.2 Crop Yield",
          labelType: "success",
        }),
      ],
      description: "Your crop harvests are bigger",
    });
  });

  it("says harvests stay the same for Heavy Rains with only the Guardian placed", () => {
    const game = farm({ "Spring Guardian": placed("g") });

    expect(boosts(game, RAINS)).toEqual({
      labels: [],
      description: "Your crop harvests stay the same",
    });
  });

  it("shows the loss and keeps the event's own description for an unprotected threat", () => {
    expect(boosts(farm(), FLOOD)).toEqual({
      labels: [
        expect.objectContaining({ labelType: "danger" }),
        expect.objectContaining({ labelType: "danger" }),
      ],
    });
  });

  it("says what stays safe for a threat the Guardian covers", () => {
    const game = farm({ "Spring Guardian": placed("g") });

    expect(boosts(game, FLOOD)).toEqual(FLOOD_COVERED);
  });

  it("says what stays safe for a threat its item covers", () => {
    const game = farm({ Sandbag: placed("s") });

    expect(boosts(game, FLOOD)).toEqual(FLOOD_COVERED);
  });

  it("shows nothing for an event that has ended", () => {
    const game = farm({ "Spring Guardian": placed("g") });

    expect(
      getWeatherEventBoosts({
        game,
        event: RAINS,
        events: EVENTS,
        now: RAINS.endAt,
      }),
    ).toEqual({ labels: [] });
  });
});

describe("getWeatherEventPayoff", () => {
  const payoffs = (name: ScheduledWeatherEvent["name"]) => ({
    none: getWeatherEventPayoff({ name, item: false, guardian: false }),
    item: getWeatherEventPayoff({ name, item: true, guardian: false }),
    guardian: getWeatherEventPayoff({ name, item: false, guardian: true }),
    both: getWeatherEventPayoff({ name, item: true, guardian: true }),
  });

  it("gives Heavy Rains' crop yield for each combination", () => {
    expect(payoffs("heavyRains")).toEqual({
      none: -0.2,
      item: 0.2,
      guardian: 0,
      both: 0.3,
    });
  });

  it("gives the Sun Shower's growth speed for each combination", () => {
    expect(payoffs("sunshower")).toEqual({
      none: 1.3,
      item: 1.6,
      guardian: 1.6,
      both: 2,
    });
  });

  it("gives Bee Migration's honey rate for each combination", () => {
    // Lure: 0.2 + 1.25 = 1.45; both: 0.3 + 1.875 = 2.175.
    expect(payoffs("beeMigration")).toEqual({
      none: 0.2,
      item: 1.45,
      guardian: 0.3,
      both: 2.175,
    });
  });

  it("gives Bee Migration's honey rate for the Lure's flower", () => {
    // Lure: 0.2 + 1.5 = 1.7; both: 0.3 + 1.5 x 1.5 = 2.55.
    expect(
      getWeatherEventPayoff({
        name: "beeMigration",
        item: true,
        guardian: false,
        lureTier: 4,
      }),
    ).toBe(1.7);
    expect(
      getWeatherEventPayoff({
        name: "beeMigration",
        item: true,
        guardian: true,
        lureTier: 4,
      }),
    ).toBe(2.55);
  });

  it("doubles a windfall's bonus with the Guardian", () => {
    expect(payoffs("bountifulHarvest")).toMatchObject({
      none: 0.4,
      guardian: 0.8,
    });
    expect(payoffs("fishFrenzy")).toMatchObject({ none: 0.4, guardian: 0.8 });
  });

  it("has no payoff for a threat", () => {
    expect(payoffs("tornado")).toEqual({
      none: undefined,
      item: undefined,
      guardian: undefined,
      both: undefined,
    });
  });
});

describe("getWeatherEventGain", () => {
  const gain = (
    name: ScheduledWeatherEvent["name"],
    out: { item: boolean; guardian: boolean },
    add: "item" | "guardian",
  ) => getWeatherEventGain({ name, ...out, add });
  const NONE = { item: false, guardian: false };
  const ITEM = { item: true, guardian: false };
  const GUARDIAN = { item: false, guardian: true };

  it("adds to Heavy Rains' crop yield on top of what's out", () => {
    // -0.2 → +0.2, 0 → +0.3, +0.2 → +0.3, -0.2 → 0.
    expect(gain("heavyRains", NONE, "item")).toBe(0.4);
    expect(gain("heavyRains", GUARDIAN, "item")).toBe(0.3);
    expect(gain("heavyRains", ITEM, "guardian")).toBe(0.1);
    expect(gain("heavyRains", NONE, "guardian")).toBe(0.2);
  });

  it("adds to the Sun Shower's growth speed on top of what's out", () => {
    // 1.3x → 1.6x, 1.6x → 2x.
    expect(gain("sunshower", NONE, "item")).toBe(0.3);
    expect(gain("sunshower", GUARDIAN, "item")).toBe(0.4);
    expect(gain("sunshower", ITEM, "guardian")).toBe(0.4);
  });

  it("adds to Bee Migration's honey rate on top of what's out", () => {
    // 0.2 → 1.45, 0.3 → 2.175, 1.45 → 2.175, 0.2 → 0.3.
    expect(gain("beeMigration", NONE, "item")).toBe(1.25);
    expect(gain("beeMigration", GUARDIAN, "item")).toBe(1.875);
    expect(gain("beeMigration", ITEM, "guardian")).toBe(0.725);
    expect(gain("beeMigration", NONE, "guardian")).toBe(0.1);
  });

  it("adds the Lure's flower bonus to Bee Migration's honey rate", () => {
    // 0.2 → 1.7, 1.7 → 2.55.
    expect(
      getWeatherEventGain({
        name: "beeMigration",
        ...NONE,
        add: "item",
        lureTier: 4,
      }),
    ).toBe(1.5);
    expect(
      getWeatherEventGain({
        name: "beeMigration",
        ...ITEM,
        add: "guardian",
        lureTier: 4,
      }),
    ).toBe(0.85);
  });

  it("adds the Guardian's half of a windfall's doubled bonus", () => {
    expect(gain("bountifulHarvest", NONE, "guardian")).toBe(0.4);
    expect(gain("fishFrenzy", NONE, "guardian")).toBe(0.4);
  });

  it("has no gain for a threat", () => {
    expect(gain("flood", NONE, "item")).toBeUndefined();
  });
});
