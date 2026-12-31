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

// Made-up events in the spring week of 2027-01-11: Heavy Rains, then a Flood.
const RAINS: ScheduledWeatherEvent = {
  name: "heavyRains",
  startAt: Date.UTC(2027, 0, 11),
  endAt: Date.UTC(2027, 0, 13),
};
const FLOOD: ScheduledWeatherEvent = {
  name: "flood",
  startAt: Date.UTC(2027, 0, 14),
  endAt: Date.UTC(2027, 0, 16),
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
  weather: { forecast: EVENTS },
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
  const payoffs = (name: ScheduledWeatherEvent["name"]) => {
    const event = { name };

    return {
      none: getWeatherEventPayoff({
        event,
        item: false,
        guardian: false,
      }),
      item: getWeatherEventPayoff({
        event,
        item: true,
        guardian: false,
      }),
      guardian: getWeatherEventPayoff({
        event,
        item: false,
        guardian: true,
      }),
      both: getWeatherEventPayoff({
        event,
        item: true,
        guardian: true,
      }),
    };
  };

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
      none: 2,
      item: 3,
      guardian: 3,
      both: 4,
    });
  });

  it("gives Bee Migration's honey rate for each combination", () => {
    // Lure: 0.5 + 1.25 = 1.75; both: 1 + 1.25 x 2 = 3.5.
    expect(payoffs("beeMigration")).toEqual({
      none: 0.5,
      item: 1.75,
      guardian: 1,
      both: 3.5,
    });
  });

  it("gives Bee Migration's honey rate for the Lure's flower", () => {
    // Lure: 0.5 + 1.5 = 2; both: 1 + 1.5 x 2 = 4.
    expect(
      getWeatherEventPayoff({
        event: { name: "beeMigration" },
        item: true,
        guardian: false,
        lureTier: 4,
      }),
    ).toBe(2);
    expect(
      getWeatherEventPayoff({
        event: { name: "beeMigration" },
        item: true,
        guardian: true,
        lureTier: 4,
      }),
    ).toBe(4);
  });

  it("doubles a windfall's bonus with the Guardian", () => {
    expect(payoffs("bountifulHarvest")).toMatchObject({
      none: 1,
      guardian: 2,
    });
    expect(payoffs("fishFrenzy")).toMatchObject({ none: 1, guardian: 2 });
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
  ) =>
    getWeatherEventGain({
      event: { name },
      ...out,
      add,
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
    // 2x → 3x, 3x → 4x.
    expect(gain("sunshower", NONE, "item")).toBe(1);
    expect(gain("sunshower", GUARDIAN, "item")).toBe(1);
    expect(gain("sunshower", ITEM, "guardian")).toBe(1);
  });

  it("adds to Bee Migration's honey rate on top of what's out", () => {
    // 0.5 → 1.75, 1 → 3.5, 1.75 → 3.5, 0.5 → 1.
    expect(gain("beeMigration", NONE, "item")).toBe(1.25);
    expect(gain("beeMigration", GUARDIAN, "item")).toBe(2.5);
    expect(gain("beeMigration", ITEM, "guardian")).toBe(1.75);
    expect(gain("beeMigration", NONE, "guardian")).toBe(0.5);
  });

  it("adds the Lure's flower bonus to Bee Migration's honey rate", () => {
    // 0.5 → 2, 2 → 4.
    expect(
      getWeatherEventGain({
        event: { name: "beeMigration" },
        ...NONE,
        add: "item",
        lureTier: 4,
      }),
    ).toBe(1.5);
    expect(
      getWeatherEventGain({
        event: { name: "beeMigration" },
        ...ITEM,
        add: "guardian",
        lureTier: 4,
      }),
    ).toBe(2);
  });

  it("adds the Guardian's half of a windfall's doubled bonus", () => {
    expect(gain("bountifulHarvest", NONE, "guardian")).toBe(1);
    expect(gain("fishFrenzy", NONE, "guardian")).toBe(1);
  });

  it("has no gain for a threat", () => {
    expect(gain("flood", NONE, "item")).toBeUndefined();
  });
});

describe("getWeatherEventBoosts for Fish Frenzy", () => {
  // A Fish Frenzy at the end of the same spring week.
  const FRENZY: ScheduledWeatherEvent = {
    name: "fishFrenzy",
    startAt: Date.UTC(2027, 0, 17),
    endAt: Date.UTC(2027, 0, 18),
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
      weather: { forecast: FRENZY_EVENTS },
    };
  };

  const frenzy = (game: GameState) =>
    getWeatherEventBoosts({
      game,
      event: FRENZY,
      events: FRENZY_EVENTS,
      now: FRENZY.startAt + HOUR,
    });

  const guardianOut = { "Spring Guardian": placed("g") };

  it("shows the fish it adds to every catch", () => {
    const { labels } = frenzy(frenzyFarm());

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

    expect(frenzy(game)).toEqual({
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
    expect(frenzy(frenzyFarm({ rank })).labels).toEqual([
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

    expect(frenzy(game).labels).toEqual([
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
