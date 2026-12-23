import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import { getKeys } from "lib/object";
import { INITIAL_FARM } from "../lib/constants";
import type { GameState } from "./game";
import {
  BETA_ONE_DAY_WEATHER_FROM,
  ONE_DAY_WEATHER_FROM,
  WEATHER_EVENTS,
  getActiveWeather,
  isOneDayWeather,
  type ScheduledWeatherEvent,
  type Weather,
} from "./weather";

const DAY = 24 * 60 * 60 * 1000;

describe("isOneDayWeather", () => {
  const network = CONFIG.NETWORK;
  // Mainnet, so only the Beta Pass makes a beta tester.
  beforeEach(() => {
    CONFIG.NETWORK = "mainnet";
  });
  afterEach(() => {
    CONFIG.NETWORK = network;
  });

  const player: GameState = { ...INITIAL_FARM, inventory: {} };
  const betaTester: GameState = {
    ...INITIAL_FARM,
    inventory: { "Beta Pass": new Decimal(1) },
  };

  it("starts on Monday 28 December 2026 for everyone", () => {
    expect(ONE_DAY_WEATHER_FROM).toBe(Date.UTC(2026, 11, 28));
    expect(isOneDayWeather(ONE_DAY_WEATHER_FROM, player)).toBe(true);
    expect(isOneDayWeather(ONE_DAY_WEATHER_FROM - 1, player)).toBe(false);
  });

  it("starts a week earlier, on Monday 21 December, for beta testers", () => {
    expect(BETA_ONE_DAY_WEATHER_FROM).toBe(Date.UTC(2026, 11, 21));
    expect(isOneDayWeather(BETA_ONE_DAY_WEATHER_FROM, betaTester)).toBe(true);
    expect(isOneDayWeather(BETA_ONE_DAY_WEATHER_FROM - 1, betaTester)).toBe(
      false,
    );
    expect(isOneDayWeather(BETA_ONE_DAY_WEATHER_FROM, player)).toBe(false);
  });

  it("treats every testnet farm as a beta tester", () => {
    CONFIG.NETWORK = "amoy";

    expect(isOneDayWeather(BETA_ONE_DAY_WEATHER_FROM, player)).toBe(true);
  });
});

describe("getActiveWeather", () => {
  // Monday 2026-11-16 00:00 UTC
  const WEEK_START = Date.UTC(2026, 10, 16);

  const first: ScheduledWeatherEvent = {
    name: "beeMigration",
    startAt: WEEK_START,
    endAt: WEEK_START + 3 * DAY,
  };
  const second: ScheduledWeatherEvent = {
    name: "flood",
    startAt: WEEK_START + 3 * DAY,
    endAt: WEEK_START + 7 * DAY,
  };
  const weather: Weather = { forecast: [first, second], overlays: [] };

  it("returns nothing when the farm has no weather", () => {
    expect(
      getActiveWeather({ weather: undefined, now: WEEK_START }),
    ).toBeUndefined();
  });

  it("returns nothing before the first event", () => {
    expect(getActiveWeather({ weather, now: WEEK_START - 1 })).toBeUndefined();
  });

  it("is active from the exact start", () => {
    expect(getActiveWeather({ weather, now: WEEK_START })).toEqual(first);
  });

  it("is active until the millisecond before the end", () => {
    expect(getActiveWeather({ weather, now: first.endAt - 1 })).toEqual(first);
  });

  it("hands over to the next event at the exact end", () => {
    expect(getActiveWeather({ weather, now: first.endAt })).toEqual(second);
  });

  it("returns nothing once the last event has ended", () => {
    expect(getActiveWeather({ weather, now: second.endAt })).toBeUndefined();
  });
});

describe("WEATHER_EVENTS", () => {
  // The season table is the rule the schedule is checked against, so each row
  // is pinned by hand rather than derived.
  // Spring and autumn have two threats; a week gets one of them.
  it("lists the seasons each threat can fall in", () => {
    expect(WEATHER_EVENTS.flood).toEqual({
      kind: "threat",
      seasons: ["spring"],
    });
    expect(WEATHER_EVENTS.insectPlague).toEqual({
      kind: "threat",
      seasons: ["summer"],
    });
    expect(WEATHER_EVENTS.tornado).toEqual({
      kind: "threat",
      seasons: ["autumn"],
    });
    expect(WEATHER_EVENTS.greatFreeze).toEqual({
      kind: "threat",
      seasons: ["winter"],
    });
    expect(WEATHER_EVENTS.heavyRains).toEqual({
      kind: "threat",
      seasons: ["spring", "autumn"],
    });
  });

  it("lists the seasons each positive event can fall in", () => {
    expect(WEATHER_EVENTS.beeMigration).toEqual({
      kind: "positive",
      seasons: ["spring", "summer", "autumn"],
    });
    expect(WEATHER_EVENTS.sunshower).toEqual({
      kind: "positive",
      seasons: ["spring", "winter"],
    });
    expect(WEATHER_EVENTS.bountifulHarvest).toEqual({
      kind: "positive",
      seasons: ["summer", "autumn", "winter"],
    });
    expect(WEATHER_EVENTS.fishFrenzy).toEqual({
      kind: "positive",
      seasons: ["spring", "summer", "autumn", "winter"],
    });
  });

  it("has nine weather events, and Double Delivery and the Full Moon", () => {
    const specials = getKeys(WEATHER_EVENTS).filter(
      (name) => WEATHER_EVENTS[name].kind === "special",
    );

    expect(specials.sort()).toEqual(["doubleDelivery", "fullMoon"]);
    expect(Object.keys(WEATHER_EVENTS)).toHaveLength(9 + specials.length);
  });
});
