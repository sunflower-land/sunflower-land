import { describe, expect, it } from "vite-plus/test";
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

// Events from 2027-01-11 on last one day and have their own values.
const LONG = RAINS.startAt;
const ONE_DAY = Date.UTC(2027, 0, 11);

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
  const payoffs = (name: ScheduledWeatherEvent["name"], startAt = LONG) => {
    const event = { name, startAt };

    return {
      none: getWeatherEventPayoff({
        event,
        item: false,
        guardian: false,
        game: TEST_FARM,
      }),
      item: getWeatherEventPayoff({
        event,
        item: true,
        guardian: false,
        game: TEST_FARM,
      }),
      guardian: getWeatherEventPayoff({
        event,
        item: false,
        guardian: true,
        game: TEST_FARM,
      }),
      both: getWeatherEventPayoff({
        event,
        item: true,
        guardian: true,
        game: TEST_FARM,
      }),
    };
  };

  it("gives the one-day events their own values", () => {
    // Heavy Rains runs two or three days, so it keeps the longer values.
    expect(payoffs("heavyRains", ONE_DAY)).toEqual({
      none: -0.2,
      item: 0.2,
      guardian: 0,
      both: 0.3,
    });
    expect(payoffs("sunshower", ONE_DAY)).toEqual({
      none: 2,
      item: 3,
      guardian: 3,
      both: 4,
    });
    // Lure: 0.5 + 1.25; both: 1 + 1.25 x 2.
    expect(payoffs("beeMigration", ONE_DAY)).toEqual({
      none: 0.5,
      item: 1.75,
      guardian: 1,
      both: 3.5,
    });
    expect(payoffs("bountifulHarvest", ONE_DAY)).toMatchObject({
      none: 1,
      guardian: 2,
    });
    expect(payoffs("fishFrenzy", ONE_DAY)).toMatchObject({
      none: 1,
      guardian: 2,
    });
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
        event: { name: "beeMigration", startAt: LONG },
        item: true,
        guardian: false,
        lureTier: 4,
        game: TEST_FARM,
      }),
    ).toBe(1.7);
    expect(
      getWeatherEventPayoff({
        event: { name: "beeMigration", startAt: LONG },
        item: true,
        guardian: true,
        lureTier: 4,
        game: TEST_FARM,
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
    startAt = LONG,
  ) =>
    getWeatherEventGain({
      event: { name, startAt },
      ...out,
      add,
      game: TEST_FARM,
    });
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
        event: { name: "beeMigration", startAt: LONG },
        ...NONE,
        add: "item",
        lureTier: 4,
        game: TEST_FARM,
      }),
    ).toBe(1.5);
    expect(
      getWeatherEventGain({
        event: { name: "beeMigration", startAt: LONG },
        ...ITEM,
        add: "guardian",
        lureTier: 4,
        game: TEST_FARM,
      }),
    ).toBe(0.85);
  });

  it("adds the Guardian's half of a windfall's doubled bonus", () => {
    expect(gain("bountifulHarvest", NONE, "guardian")).toBe(0.4);
    expect(gain("fishFrenzy", NONE, "guardian")).toBe(0.4);
  });

  it("adds the one-day events' own values on top of what's out", () => {
    // Heavy Rains keeps the longer values: -0.2 → +0.2, +0.2 → +0.3.
    expect(gain("heavyRains", NONE, "item", ONE_DAY)).toBe(0.4);
    expect(gain("heavyRains", ITEM, "guardian", ONE_DAY)).toBe(0.1);
    // 2x → 3x, 3x → 4x.
    expect(gain("sunshower", NONE, "item", ONE_DAY)).toBe(1);
    expect(gain("sunshower", ITEM, "guardian", ONE_DAY)).toBe(1);
    // 1 → 3.5, 1.75 → 3.5.
    expect(gain("beeMigration", GUARDIAN, "item", ONE_DAY)).toBe(2.5);
    expect(gain("beeMigration", ITEM, "guardian", ONE_DAY)).toBe(1.75);
    // 1 → 2.
    expect(gain("fishFrenzy", NONE, "guardian", ONE_DAY)).toBe(1);
  });

  it("has no gain for a threat", () => {
    expect(gain("flood", NONE, "item")).toBeUndefined();
  });
});

describe("getWeatherEventBoosts for Fish Frenzy", () => {
  // A Fish Frenzy at the end of the same spring week.
  const FRENZY: ScheduledWeatherEvent = {
    name: "fishFrenzy",
    startAt: Date.UTC(2026, 11, 19),
    endAt: Date.UTC(2026, 11, 20),
  };
  const FRENZY_EVENTS = [RAINS, FRENZY];

  const frenzyFarm = ({
    rank,
    collectibles = {},
  }: {
    rank?: number;
    collectibles?: GameState["collectibles"];
  } = {}): GameState => {
    const game = farm(collectibles);
    return {
      ...game,
      bumpkin: {
        ...game.bumpkin,
        skills: rank ? { "Frenzied Fish": rank } : {},
      },
      weather: { forecast: FRENZY_EVENTS, overlays: [] },
    };
  };

  const frenzy = (game: GameState, event = FRENZY) =>
    getWeatherEventBoosts({
      game,
      event,
      events: [RAINS, event],
      now: event.startAt + HOUR,
    });

  const guardianOut = { "Spring Guardian": placed("g") };

  it("shows just the frenzy's chance, with no panel, on a plain farm", () => {
    const { labels } = frenzy(frenzyFarm());

    expect(labels).toEqual([
      expect.objectContaining({
        shortDescription: "40% chance of +1 Fish",
        labelType: "success",
      }),
    ]);
    expect(labels[0].breakdown).toBeUndefined();
  });

  it("breaks the doubled chance down into its base and the Guardian", () => {
    expect(frenzy(frenzyFarm({ collectibles: guardianOut }))).toEqual({
      labels: [
        expect.objectContaining({
          shortDescription: "80% chance of +1 Fish",
          breakdown: {
            base: expect.objectContaining({ value: "40%" }),
            rows: [{ name: "Spring Guardian", value: "+40%" }],
          },
        }),
      ],
      guardian: "Spring Guardian",
    });
  });

  // Average extra fish: the frenzy's 40% chance (0.4) plus the skill's weather
  // ranks: I 60% chance (0.6), II +1 (1), III +1 and 20% chance (1.2).
  it.each([
    { rank: 1, total: "+1 Fish per catch (avg)", skill: "+0.6" },
    { rank: 2, total: "+1.4 Fish per catch (avg)", skill: "+1" },
    { rank: 3, total: "+1.6 Fish per catch (avg)", skill: "+1.2" },
  ])("adds Frenzied Fish $rank to one label", ({ rank, total, skill }) => {
    expect(frenzy(frenzyFarm({ rank })).labels).toEqual([
      expect.objectContaining({
        shortDescription: total,
        breakdown: {
          base: expect.objectContaining({ value: "+0.4" }),
          rows: [{ name: "Frenzied Fish", value: skill }],
        },
      }),
    ]);
  });

  // The Guardian doubles only the frenzy's own 0.4, not the skill's share.
  it.each([
    { rank: 1, total: "+1.4 Fish per catch (avg)", skill: "+0.6" },
    { rank: 2, total: "+1.8 Fish per catch (avg)", skill: "+1" },
    { rank: 3, total: "+2 Fish per catch (avg)", skill: "+1.2" },
  ])(
    "adds the Guardian and Frenzied Fish $rank to one label",
    ({ rank, total, skill }) => {
      const game = frenzyFarm({ rank, collectibles: guardianOut });

      expect(frenzy(game).labels).toEqual([
        expect.objectContaining({
          shortDescription: total,
          breakdown: {
            base: expect.objectContaining({ value: "+0.4" }),
            rows: [
              { name: "Spring Guardian", value: "+0.4" },
              { name: "Frenzied Fish", value: skill },
            ],
          },
        }),
      ]);
    },
  );

  describe("lasting one day", () => {
    // Sunday of the spring week of 2027-03-08.
    const DAY_FRENZY: ScheduledWeatherEvent = {
      name: "fishFrenzy",
      startAt: Date.UTC(2027, 2, 14),
      endAt: Date.UTC(2027, 2, 15),
    };

    it("shows the fish it adds to every catch", () => {
      const { labels } = frenzy(frenzyFarm(), DAY_FRENZY);

      expect(labels).toEqual([
        expect.objectContaining({
          shortDescription: "+1 Fish per catch",
          labelType: "success",
        }),
      ]);
      expect(labels[0].breakdown).toBeUndefined();
    });

    it("breaks the doubled fish down into its base and the Guardian", () => {
      const game = frenzyFarm({ collectibles: guardianOut });

      expect(frenzy(game, DAY_FRENZY)).toEqual({
        labels: [
          expect.objectContaining({
            shortDescription: "+2 Fish per catch",
            breakdown: {
              base: expect.objectContaining({ value: "+1" }),
              rows: [{ name: "Spring Guardian", value: "+1" }],
            },
          }),
        ],
        guardian: "Spring Guardian",
      });
    });

    // The frenzy's 1 plus the skill: I +1 and 50% (1.5), II +2 and 50% (2.5),
    // III +3. Rank III has no chance, so its label is exact, not an average.
    it.each([
      { rank: 1, total: "+2.5 Fish per catch (avg)", skill: "+1.5" },
      { rank: 2, total: "+3.5 Fish per catch (avg)", skill: "+2.5" },
      { rank: 3, total: "+4 Fish per catch", skill: "+3" },
    ])("adds Frenzied Fish $rank to one label", ({ rank, total, skill }) => {
      expect(frenzy(frenzyFarm({ rank }), DAY_FRENZY).labels).toEqual([
        expect.objectContaining({
          shortDescription: total,
          breakdown: {
            base: expect.objectContaining({ value: "+1" }),
            rows: [{ name: "Frenzied Fish", value: skill }],
          },
        }),
      ]);
    });

    it("adds the Guardian's fish to the skill's", () => {
      // 1 + 1 + 3 = 5.
      const game = frenzyFarm({ rank: 3, collectibles: guardianOut });

      expect(frenzy(game, DAY_FRENZY).labels).toEqual([
        expect.objectContaining({
          shortDescription: "+5 Fish per catch",
          breakdown: {
            base: expect.objectContaining({ value: "+1" }),
            rows: [
              { name: "Spring Guardian", value: "+1" },
              { name: "Frenzied Fish", value: "+3" },
            ],
          },
        }),
      ]);
    });
  });
});
