import { describe, expect, it } from "vite-plus/test";
import { INITIAL_FARM } from "./constants";
import type { GameState, IslandType } from "../types/game";
import type { ScheduledWeatherEvent } from "../types/weather";
import { isSpecialWeatherActive } from "./specialWeather";

const DOUBLE_DELIVERY: ScheduledWeatherEvent = {
  name: "doubleDelivery",
  startAt: Date.UTC(2027, 0, 19),
  endAt: Date.UTC(2027, 0, 20),
};
const FULL_MOON: ScheduledWeatherEvent = {
  name: "fullMoon",
  startAt: Date.UTC(2027, 0, 22),
  endAt: Date.UTC(2027, 0, 23),
};

const farm = (type: IslandType): GameState => ({
  ...INITIAL_FARM,
  island: { type },
  // The client reads the forecast the server sends.
  weather: { forecast: [DOUBLE_DELIVERY, FULL_MOON] },
});

describe("isSpecialWeatherActive", () => {
  it.each(["spring", "desert"] as const)(
    "is active from the start of its day until the end on the %s island",
    (type) => {
      const game = farm(type);
      const isFullMoon = (now: number) =>
        isSpecialWeatherActive({ game, name: "fullMoon", now });

      expect(isFullMoon(FULL_MOON.startAt - 1)).toBe(false);
      expect(isFullMoon(FULL_MOON.startAt)).toBe(true);
      expect(isFullMoon(FULL_MOON.endAt - 1)).toBe(true);
      expect(isFullMoon(FULL_MOON.endAt)).toBe(false);
    },
  );

  it("only matches its own name", () => {
    const game = farm("desert");
    const now = DOUBLE_DELIVERY.startAt;

    expect(isSpecialWeatherActive({ game, name: "doubleDelivery", now })).toBe(
      true,
    );
    expect(isSpecialWeatherActive({ game, name: "fullMoon", now })).toBe(false);
  });

  it("is never active on the tutorial island", () => {
    const game = farm("basic");

    [DOUBLE_DELIVERY, FULL_MOON].forEach(({ startAt }) => {
      (["doubleDelivery", "fullMoon"] as const).forEach((name) => {
        expect(isSpecialWeatherActive({ game, name, now: startAt })).toBe(
          false,
        );
      });
    });
  });
});
