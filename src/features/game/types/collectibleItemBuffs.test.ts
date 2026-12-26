import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { COLLECTIBLE_BUFF_LABELS } from "./collectibleItemBuffs";
import { INITIAL_FARM } from "../lib/constants";
import type { GameState } from "./game";
import type { ScheduledWeatherEvent } from "./weather";

const gameWithSkills = (skills: GameState["bumpkin"]["skills"]): GameState => ({
  ...INITIAL_FARM,
  bumpkin: { ...INITIAL_FARM.bumpkin, skills },
});

const eggLabel = (game: GameState) =>
  COLLECTIBLE_BUFF_LABELS.Bale?.(game)?.[0]?.shortDescription;

describe("Bale collectible buff label", () => {
  it("shows the base +0.1 Egg boost without Double Bale", () => {
    expect(eggLabel(gameWithSkills({}))).toEqual("+0.1 Egg");
  });

  // Double Bale is upgradeable: x2 / x2.5 / x3 over Bale's 0.1 base.
  it.each([
    [1, "+0.2 Egg"],
    [2, "+0.25 Egg"],
    [3, "+0.3 Egg"],
  ])("reflects Double Bale rank %s as %s", (rank, expected) => {
    expect(eggLabel(gameWithSkills({ "Double Bale": rank }))).toEqual(expected);
  });

  it("scales the Milk/Wool labels too when Bale Economy is present", () => {
    const labels = COLLECTIBLE_BUFF_LABELS.Bale?.(
      gameWithSkills({ "Double Bale": 3, "Bale Economy": 1 }),
    );

    const descriptions = labels?.map((l) => l.shortDescription);
    expect(descriptions).toEqual(
      expect.arrayContaining(["+0.3 Egg", "+0.3 Milk", "+0.3 Wool"]),
    );
  });
});

describe("weather item buff labels", () => {
  const labels = (
    item: "Merino Wool Insulation" | "Shade Cloth" | "Wildflower Lure",
    event: ScheduledWeatherEvent,
  ) =>
    COLLECTIBLE_BUFF_LABELS[item]?.({
      ...INITIAL_FARM,
      island: { type: "desert" },
      weather: { forecast: [event], overlays: [] },
    })?.map(({ shortDescription }) => shortDescription);

  beforeEach(() => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 15) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // Delete with the multi-day values.
  it("shows the next event's own values before the one-day events", () => {
    expect(
      labels("Merino Wool Insulation", {
        name: "heavyRains",
        startAt: Date.UTC(2026, 11, 17),
        endAt: Date.UTC(2026, 11, 21),
      }),
    ).toEqual([
      "+0.2 Crop Yield during Heavy Rains",
      "+0.1 more Crop Yield with the Guardian",
    ]);
  });

  it("shows the one-day events' values", () => {
    const day = {
      startAt: Date.UTC(2027, 0, 12),
      endAt: Date.UTC(2027, 0, 13),
    };

    expect(
      labels("Merino Wool Insulation", { name: "heavyRains", ...day }),
    ).toEqual([
      // Heavy Rains runs two or three days, so it keeps the longer values.
      "+0.2 Crop Yield during Heavy Rains",
      "+0.1 more Crop Yield with the Guardian",
    ]);
    expect(labels("Shade Cloth", { name: "sunshower", ...day })).toEqual([
      "3x Crop Growth Speed during Sun Shower",
      "+1x more Crop Growth Speed with the Guardian",
    ]);
    // 0.5 + 1.25 = 1.75, and 1 + 2.5 = 3.5 with the Guardian.
    expect(labels("Wildflower Lure", { name: "beeMigration", ...day })).toEqual(
      [
        "+1.75 Honey Production Speed during Bee Migration",
        "+1.75 more Honey Production Speed with the Guardian",
      ],
    );
  });

  it("shows the one-day values once the last longer event has ended", () => {
    expect(
      labels("Shade Cloth", {
        name: "sunshower",
        startAt: Date.UTC(2026, 11, 10),
        endAt: Date.UTC(2026, 11, 14),
      })?.[0],
    ).toBe("3x Crop Growth Speed during Sun Shower");
  });
});
