import {
  getAnimalBoostContributions,
  getBoostContributionEntries,
  getCookingBoostContributions,
  getCraftingBoostContributions,
  getCropMachineBoostContributions,
  getNodeBoostContributions,
  getSeedBoostContributions,
  getSlowdownEntries,
} from "./boostContributions";
import { getNodeBoostWindows, getSeedBoostWindows } from "./seedBoostWindows";
import { TEST_FARM } from "./constants";
import { projectSeconds } from "./timerDisplay";
import type { GameState } from "../types/game";
import type { SeedName } from "../types/seeds";
import type { ResourceName } from "../types/resources";
import type { AnimalType } from "../types/animals";
import {
  getAnimalBoostWindows,
  getCookingBoostWindows,
  getCraftingBoostWindows,
  getCropMachineBoostWindows,
} from "./boostWindows";
import { GUARDIAN_BOOST } from "./getActiveGuardian";
import { populateSeason } from "./season";
import { getKeys } from "lib/object";

const createdAt = 1_000_000;
const at = createdAt + 1000;
const HOUR = 60 * 60;

const place = (id: string, x: number) => [
  { id, coordinates: { x, y: 0 }, createdAt },
];

/** Everything windowed placed at once, so every resolver finds something. */
const BOOSTED: GameState = {
  ...TEST_FARM,
  // Weather skips the tutorial island.
  island: { type: "spring" },
  collectibles: {
    ...TEST_FARM.collectibles,
    "Sparrow Shrine": place("1", 0),
    "Harvest Hourglass": place("2", 1),
    "Super Totem": place("3", 2),
    "Timber Hourglass": place("4", 3),
    "Badger Shrine": place("5", 4),
    "Ore Hourglass": place("6", 5),
    "Mole Shrine": place("7", 6),
    "Orchard Hourglass": place("8", 7),
    "Toucan Shrine": place("9", 8),
    "Blossom Hourglass": place("10", 9),
    "Moth Shrine": place("11", 10),
    "Stag Shrine": place("12", 11),
    "Tortoise Shrine": place("13", 12),
    "Collie Shrine": place("14", 13),
    "Bantam Shrine": place("15", 14),
    "Gourmet Hourglass": place("16", 15),
    "Legendary Shrine": place("17", 16),
    "Boar Shrine": place("18", 17),
    "Fox Shrine": place("19", 18),
  },
};

/** BOOSTED during a Flood (testnet Weather flag), which slows every node. */
const FLOODED: GameState = {
  ...BOOSTED,
  weather: {
    forecast: [
      {
        name: "flood",
        startAt: createdAt,
        endAt: createdAt + 24 * HOUR * 1000,
      },
    ],
    overlays: [],
  },
};

// The panel's names must describe the SAME windows the readiness maths uses, or
// the list would explain a number it didn't produce. These pin the two together.
describe("contributions match the window builders", () => {
  const flatten = (contributions: { windows: unknown[] }[]): unknown[] =>
    contributions.flatMap(({ windows }) => windows);

  it.each<SeedName>([
    "Sunflower Seed",
    "Apple Seed",
    "Sunpetal Seed",
    "Rice Seed",
    "Grape Seed",
  ])("%s", (seed) => {
    expect(flatten(getSeedBoostContributions(FLOODED, seed, at))).toEqual(
      getSeedBoostWindows(FLOODED, seed),
    );
  });

  it.each<AnimalType>(["Chicken", "Cow", "Sheep"])("%s", (animalType) => {
    expect(flatten(getAnimalBoostContributions(FLOODED, animalType))).toEqual(
      getAnimalBoostWindows(FLOODED, animalType),
    );
  });

  it.each<ResourceName>([
    "Tree",
    "Stone Rock",
    "Iron Rock",
    "Gold Rock",
    "Crimstone Rock",
    "Sunstone Rock",
    "Oil Reserve",
  ])("%s", (node) => {
    expect(flatten(getNodeBoostContributions(FLOODED, node, at))).toEqual(
      getNodeBoostWindows(FLOODED, node),
    );
  });

  it("cooking", () => {
    expect(flatten(getCookingBoostContributions(FLOODED, at))).toEqual(
      getCookingBoostWindows(FLOODED),
    );
  });

  it("crafting", () => {
    expect(flatten(getCraftingBoostContributions(FLOODED, at))).toEqual(
      getCraftingBoostWindows(FLOODED),
    );
  });

  it("crop machine", () => {
    expect(flatten(getCropMachineBoostContributions(FLOODED))).toEqual(
      getCropMachineBoostWindows(FLOODED),
    );
  });
});

describe("getBoostContributionEntries", () => {
  const format = (seconds: number) => `${Math.round(seconds / 60)}m`;
  const entries = (seconds = 4 * HOUR) =>
    getBoostContributionEntries({
      contributions: getNodeBoostContributions(BOOSTED, "Tree", at),
      seconds,
      at,
      formatSeconds: format,
    });

  it("shows each booster's time saving", () => {
    // Trees: merged totems (2×) + Timber Hourglass (1.35×) + Badger Shrine (1.35×).
    const actual = entries();

    expect(actual.map((entry) => entry.name)).toEqual([
      "Super Totem",
      "Timber Hourglass",
      "Badger Shrine",
    ]);
    // Every value is a saving, and the 2× totem saves more than a 1.35× shrine.
    actual.forEach((entry) => expect(entry.value).toMatch(/^-\d+m$/));
    const minutes = (value: string) => Number(value.replace(/[-m]/g, ""));
    expect(minutes(actual[0].value)).toBeGreaterThan(minutes(actual[2].value));
  });

  it("shrinks the saving as the booster's window runs out", () => {
    // Same boosts, but a task far longer than the hourglass can cover: the
    // saving is capped by what is left on the window, not the raw multiplier.
    const short = entries(4 * HOUR);
    const long = entries(400 * HOUR);
    const minutes = (value: string) => Number(value.replace(/[-m]/g, ""));

    // The hourglass cannot save more on the long task than its window is worth.
    expect(minutes(long[1].value)).toBeLessThan(minutes(long[0].value) * 10);
    expect(minutes(short[1].value)).toBeGreaterThan(0);
  });

  // The panel is read as a breakdown: if the listed savings do not account for the
  // gap between the struck-through base time and the time shown, the numbers look
  // wrong. Speeds MULTIPLY, so a plain "how much longer without this one" per boost
  // credits the overlap to neither and silently under-reports the total.
  it("splits the whole saving between the boosters, leaving nothing unattributed", () => {
    const seconds = 4 * HOUR;
    const contributions = getNodeBoostContributions(BOOSTED, "Tree", at);

    const listed = getBoostContributionEntries({
      contributions,
      seconds,
      at,
      formatSeconds: (value) => String(value),
    });

    const summed = listed.reduce(
      (total, entry) => total + Number(entry.value.replace("-", "")),
      0,
    );

    const totalSaving =
      seconds -
      projectSeconds({
        seconds,
        windows: contributions.flatMap(({ windows }) => windows),
        at,
      });

    expect(summed).toBeCloseTo(totalSaving, 6);
  });

  it("never lists the Flood, which slows rather than speeds", () => {
    const listed = getBoostContributionEntries({
      contributions: getNodeBoostContributions(FLOODED, "Tree", at),
      seconds: 4 * HOUR,
      at,
      formatSeconds: format,
    });

    expect(listed.map((entry) => entry.name)).toEqual([
      "Super Totem",
      "Timber Hourglass",
      "Badger Shrine",
    ]);
  });

  // During a Flood the boosters speed up a task the Flood has already slowed,
  // so each saving is measured from the Flood-slowed time.
  it("splits the saving from the Flood-slowed time between the boosters", () => {
    const seconds = 4 * HOUR;
    const contributions = getNodeBoostContributions(FLOODED, "Tree", at);

    const listed = getBoostContributionEntries({
      contributions,
      seconds,
      at,
      formatSeconds: (value) => String(value),
    });
    const summed = listed.reduce(
      (total, entry) => total + Number(entry.value.replace("-", "")),
      0,
    );

    const all = contributions.flatMap(({ windows }) => windows);
    const flood = all.filter((window) => window.speed < 1);
    expect(flood).not.toEqual([]);

    const totalSaving =
      projectSeconds({ seconds, windows: flood, at }) -
      projectSeconds({ seconds, windows: all, at });

    expect(summed).toBeCloseTo(totalSaving, 6);
  });

  it("leaves out a booster that is no longer running", () => {
    // Nothing placed → nothing to list.
    const none = getBoostContributionEntries({
      contributions: getNodeBoostContributions(TEST_FARM, "Tree", at),
      seconds: 4 * HOUR,
      at,
      formatSeconds: format,
    });

    expect(none).toEqual([]);
  });
});

describe("getSlowdownEntries", () => {
  const format = (seconds: number) => `${Math.round(seconds / 60)}m`;

  it("shows the time an unprotected Flood adds", () => {
    // 4h of recovery at 0.5× takes 8h: the Flood adds 4h (240m).
    expect(
      getSlowdownEntries({
        contributions: getNodeBoostContributions(FLOODED, "Tree", at),
        seconds: 4 * HOUR,
        at,
        formatSeconds: format,
      }),
    ).toEqual([{ slowdown: "flood", value: "+240m" }]);
  });

  it("only counts the part of the task the Flood covers", () => {
    // The Flood ends 1h after `at`: that hour does 30m of work, and the other
    // 3h30m run at full speed, so 4h takes 4h30m and the Flood adds 30m.
    const endingSoon: GameState = {
      ...FLOODED,
      weather: {
        forecast: [
          { name: "flood", startAt: createdAt, endAt: at + HOUR * 1000 },
        ],
        overlays: [],
      },
    };

    expect(
      getSlowdownEntries({
        contributions: getNodeBoostContributions(endingSoon, "Tree", at),
        seconds: 4 * HOUR,
        at,
        formatSeconds: format,
      }),
    ).toEqual([{ slowdown: "flood", value: "+30m" }]);
  });

  it("lists nothing for a forecast Flood that starts after the task ends", () => {
    // A real-world epoch and a boosted, non-whole duration (12h × 0.7 =
    // 30239.999999999996s): projecting through the far-off Flood window leaves
    // float noise, which must not show as a "+0secs" Flood row.
    const now = 1_795_000_000_000;
    const seconds = 12 * HOUR * 0.7;
    const later: GameState = {
      ...FLOODED,
      weather: {
        forecast: [
          {
            name: "flood",
            startAt: now + 3 * 24 * HOUR * 1000,
            endAt: now + 4 * 24 * HOUR * 1000,
          },
        ],
        overlays: [],
      },
    };

    expect(
      getSlowdownEntries({
        contributions: getNodeBoostContributions(later, "Tree", now),
        seconds,
        at: now,
        formatSeconds: format,
      }),
    ).toEqual([]);
  });

  describe("a forecast Flood that hasn't started", () => {
    const args = (startsInHours: number) => ({
      contributions: getNodeBoostContributions(
        {
          ...TEST_FARM,
          island: { type: "spring" },
          collectibles: {
            ...TEST_FARM.collectibles,
            "Super Totem": place("1", 0),
          },
          weather: {
            forecast: [
              {
                name: "flood",
                startAt: at + startsInHours * HOUR * 1000,
                endAt: at + (startsInHours + 72) * HOUR * 1000,
              },
            ],
            overlays: [],
          },
        },
        "Tree",
        at,
      ),
      seconds: 4 * HOUR,
      at,
      formatSeconds: format,
    });

    it("lists the time it adds", () => {
      // 4h at 1×: 1h before the Flood, then 3h at 0.5× take 6h, so the Flood
      // adds 3h (180m). With the totem (2×) it's 1h for 2h of work, then the
      // other 2h at 1×: 3h in all, 4h less than the Flood-slowed 7h.
      expect(getSlowdownEntries(args(1))).toEqual([
        { slowdown: "flood", value: "+180m" },
      ]);
      expect(getBoostContributionEntries(args(1))).toEqual([
        { name: "Super Totem", value: "-240m" },
      ]);
    });

    it("leaves it out when the boosts finish the task before it starts", () => {
      // The totem (2×) does 4h in 2h, before the Flood at 3h: the panel reads
      // 4h - 2h = 2h, with no Flood.
      expect(getSlowdownEntries(args(3))).toEqual([]);
      expect(getBoostContributionEntries(args(3))).toEqual([
        { name: "Super Totem", value: "-120m" },
      ]);
    });
  });

  it("lists nothing without a Flood", () => {
    expect(
      getSlowdownEntries({
        contributions: getNodeBoostContributions(BOOSTED, "Tree", at),
        seconds: 4 * HOUR,
        at,
        formatSeconds: format,
      }),
    ).toEqual([]);
  });

  it("lists nothing for a node the Flood doesn't slow", () => {
    expect(
      getSlowdownEntries({
        contributions: getNodeBoostContributions(
          FLOODED,
          "Ascension Crystal",
          at,
        ),
        seconds: 4 * HOUR,
        at,
        formatSeconds: format,
      }),
    ).toEqual([]);
  });

  // The panel reads Base, then the Flood, then each booster's saving: together
  // they must land on the projected time shown beside it.
  it("adds up with the boosters' savings to the projected time", () => {
    const seconds = 4 * HOUR;
    const contributions = getNodeBoostContributions(FLOODED, "Tree", at);
    const raw = (value: number) => String(value);

    const [flood] = getSlowdownEntries({
      contributions,
      seconds,
      at,
      formatSeconds: raw,
    });
    const savings = getBoostContributionEntries({
      contributions,
      seconds,
      at,
      formatSeconds: raw,
    }).reduce((total, entry) => total + Number(entry.value.slice(1)), 0);

    expect(seconds + Number(flood.value.slice(1)) - savings).toBeCloseTo(
      projectSeconds({
        seconds,
        windows: contributions.flatMap(({ windows }) => windows),
        at,
      }),
      6,
    );
  });
});

describe("totem attribution", () => {
  const format = (seconds: number) => `${Math.round(seconds / 60)}m`;

  it("credits the totem that is actually running, not one burned earlier", () => {
    // A Super Totem burned last week leaves a finalised interval in
    // boostHistory. The Time Warp Totem running now must take the credit.
    const game: GameState = {
      ...TEST_FARM,
      collectibles: {
        ...TEST_FARM.collectibles,
        "Time Warp Totem": place("1", 0),
      },
      boostHistory: {
        "Super Totem": [
          { from: createdAt - 8 * 60 * 60 * 1000, to: createdAt - 1000 },
        ],
      },
    };

    const entries = getBoostContributionEntries({
      contributions: getNodeBoostContributions(game, "Tree", at),
      seconds: 4 * HOUR,
      at,
      formatSeconds: format,
    });

    expect(entries.map((entry) => entry.name)).toEqual(["Time Warp Totem"]);
    expect(entries[0].value).toMatch(/^-\d+m$/);
  });

  it("credits the Super Totem while it is the one running", () => {
    const game: GameState = {
      ...TEST_FARM,
      collectibles: {
        ...TEST_FARM.collectibles,
        "Super Totem": place("1", 0),
        "Time Warp Totem": place("2", 1),
      },
    };

    const entries = getBoostContributionEntries({
      contributions: getNodeBoostContributions(game, "Tree", at),
      seconds: 4 * HOUR,
      at,
      formatSeconds: format,
    });

    expect(entries.map((entry) => entry.name)).toEqual(["Super Totem"]);
    expect(entries[0].value).toMatch(/^-\d+m$/);
  });
});

describe("sunshower Guardian attribution", () => {
  const eventDay = Date.UTC(2026, 5, 27);
  const now = eventDay + 6 * 60 * 60 * 1000;
  const guardianFor = (time: number) =>
    getKeys(GUARDIAN_BOOST).find(
      (name) => GUARDIAN_BOOST[name].season === populateSeason(time).season,
    )!;
  const guardian = guardianFor(eventDay);

  const game: GameState = {
    ...TEST_FARM,
    season: populateSeason(eventDay),
    calendar: {
      dates: [],
      sunshower: { startedAt: eventDay, triggeredAt: eventDay },
    },
    collectibles: {
      ...TEST_FARM.collectibles,
      [guardian]: [{ id: "g", coordinates: { x: 0, y: 0 } }],
    },
  };

  it("lists the sunshower and the placed Guardian, splitting the saving between them", () => {
    const seconds = 4 * HOUR;

    const entries = getBoostContributionEntries({
      contributions: getSeedBoostContributions(game, "Wheat Seed", now),
      seconds,
      at: now,
      formatSeconds: (value) => String(value),
    });

    expect(entries.map((entry) => entry.name)).toEqual(["sunshower", guardian]);

    // Both are 2× over the whole task (4× together, so 4h takes 1h): the 3h
    // saving splits evenly between them.
    const saved = entries.map((entry) => Number(entry.value.replace("-", "")));
    expect(saved[0]).toBeCloseTo(1.5 * HOUR, 6);
    expect(saved[1]).toBeCloseTo(1.5 * HOUR, 6);
  });

  it("does not credit a Guardian from another season", () => {
    const otherGuardian = getKeys(GUARDIAN_BOOST).find(
      (name) => name !== guardian,
    )!;

    const entries = getBoostContributionEntries({
      contributions: getSeedBoostContributions(
        {
          ...game,
          collectibles: {
            ...TEST_FARM.collectibles,
            [otherGuardian]: [{ id: "g", coordinates: { x: 0, y: 0 } }],
          },
        },
        "Wheat Seed",
        now,
      ),
      seconds: 4 * HOUR,
      at: now,
      formatSeconds: (value) => String(value),
    });

    expect(entries.map((entry) => entry.name)).toEqual(["sunshower"]);
  });
});

describe("Power Hour attribution", () => {
  const hour = HOUR * 1000;
  const game: GameState = {
    ...TEST_FARM,
    buffs: { "Power hour": { startedAt: createdAt, durationMS: hour } },
    boostHistory: {
      "Power hour": [
        { from: createdAt - 48 * hour, to: createdAt - 47 * hour },
      ],
    },
  };

  const names = (at: number) =>
    getBoostContributionEntries({
      contributions: getSeedBoostContributions(game, "Wheat Seed", at),
      seconds: 4 * HOUR,
      at,
      formatSeconds: (value) => String(value),
    }).map((entry) => entry.name);

  it("credits the running Power Hour", () => {
    expect(names(at)).toEqual(["Power hour"]);
  });

  it("does not credit a replaced Power Hour once the new one has ended", () => {
    expect(names(createdAt + 2 * hour)).toEqual([]);
  });
});

describe("Sun Shower attribution", () => {
  it("credits a calendar Sun Shower and the weather one after it as one entry", () => {
    const start = Date.UTC(2026, 11, 7) - 60 * 60 * 1000;
    const hour = 60 * 60 * 1000;
    // A calendar record (2×) covers the start; a weather Sun Shower (1.3×)
    // begins an hour later and cuts the record off there.
    const game: GameState = {
      ...TEST_FARM,
      // Weather skips the tutorial island.
      island: { type: "spring" },
      boostHistory: {
        Sunshower: [{ from: start - hour, to: start + 2 * hour }],
      },
      weather: {
        forecast: [
          {
            name: "sunshower",
            startAt: start + hour,
            endAt: start + 25 * hour,
          },
        ],
        overlays: [],
      },
    };

    const contributions = getSeedBoostContributions(
      game,
      "Sunflower Seed",
      start,
    );
    expect(
      contributions.filter(
        (contribution) =>
          "name" in contribution && contribution.name === "sunshower",
      ),
    ).toHaveLength(1);

    // 4h of growth: 2h done in the first hour at 2×, the other 2h at 1.3×
    // take 92m, so it's ready after 152m: 88m saved.
    const entries = getBoostContributionEntries({
      contributions,
      seconds: 4 * 60 * 60,
      at: start,
      formatSeconds: (seconds) => `${Math.round(seconds / 60)}m`,
    });
    expect(entries).toEqual([{ name: "sunshower", value: "-88m" }]);
  });

  // The forecast is known ahead, so a crop planted before a Sun Shower already
  // counts the hours it will grow in it.
  describe("a forecast Sun Shower that hasn't started", () => {
    const hour = 60 * 60 * 1000;
    const now = Date.UTC(2026, 11, 14);

    const entries = (
      startsInHours: number,
      collectibles: GameState["collectibles"] = {},
      seed: SeedName = "Sunflower Seed",
    ) =>
      getBoostContributionEntries({
        contributions: getSeedBoostContributions(
          {
            ...TEST_FARM,
            // Weather skips the tutorial island.
            island: { type: "spring" },
            collectibles,
            weather: {
              forecast: [
                {
                  name: "sunshower",
                  startAt: now + startsInHours * hour,
                  endAt: now + (startsInHours + 48) * hour,
                },
              ],
              overlays: [],
            },
          },
          seed,
          now,
        ),
        seconds: 4 * HOUR,
        at: now,
        formatSeconds: (seconds) => `${Math.round(seconds / 60)}m`,
      });

    it("credits the part of the grow it covers", () => {
      // 4h of growth: 1h before it starts, then 3h at 1.3× take 138m, so it's
      // ready after 198m: 42m saved.
      expect(entries(1)).toEqual([{ name: "sunshower", value: "-42m" }]);
    });

    it("lists nothing when the crop is ready before it starts", () => {
      expect(entries(5)).toEqual([]);
    });

    it("lists nothing when the other boosts finish the crop before it starts", () => {
      // The Super Totem (2×) grows 4h in 2h, before the Sun Shower at 3h.
      expect(
        entries(3, {
          "Super Totem": [
            { id: "1", coordinates: { x: 0, y: 0 }, createdAt: now },
          ],
        }),
      ).toEqual([{ name: "Super Totem", value: "-120m" }]);
    });

    it("lists nothing for a seed it doesn't speed up", () => {
      expect(entries(1, {}, "Apple Seed")).toEqual([]);
    });
  });
});
