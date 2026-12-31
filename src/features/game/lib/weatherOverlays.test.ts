import { describe, expect, it } from "vite-plus/test";
import { INITIAL_FARM } from "./constants";
import type { GameState } from "../types/game";
import type { ScheduledWeatherOverlay } from "../types/weather";
import { getWeatherOverlays, isWeatherOverlayActive } from "./weatherOverlays";

const HOUR = 60 * 60 * 1000;

const FULL_MOON: ScheduledWeatherOverlay = {
  name: "fullMoon",
  startAt: Date.UTC(2026, 10, 23),
  endAt: Date.UTC(2026, 10, 24),
};
const DOUBLE_DELIVERY: ScheduledWeatherOverlay = {
  name: "doubleDelivery",
  startAt: Date.UTC(2026, 10, 23),
  endAt: Date.UTC(2026, 10, 24),
};

describe("getWeatherOverlays", () => {
  const SCHEDULED_DOUBLE_DELIVERY: ScheduledWeatherOverlay = {
    name: "doubleDelivery",
    startAt: Date.UTC(2026, 10, 25),
    endAt: Date.UTC(2026, 10, 26),
  };
  // The client reads the overlays the server sends.
  const onIsland = (type: "basic" | "spring"): GameState => ({
    ...INITIAL_FARM,
    island: { type },
    weather: {
      forecast: [],
      overlays: [FULL_MOON, SCHEDULED_DOUBLE_DELIVERY],
    },
  });
  const isActive = (game: GameState, overlay: ScheduledWeatherOverlay) =>
    isWeatherOverlayActive({
      name: overlay.name,
      overlays: getWeatherOverlays(game),
      now: overlay.startAt + HOUR,
    });

  it("gives a farm on the tutorial island no Full Moon or Double Delivery", () => {
    const game = onIsland("basic");

    expect(getWeatherOverlays(game)).toEqual([]);
    expect(isActive(game, FULL_MOON)).toBe(false);
    expect(isActive(game, SCHEDULED_DOUBLE_DELIVERY)).toBe(false);
  });

  it("gives a farm past the tutorial island the scheduled days", () => {
    const game = onIsland("spring");

    expect(getWeatherOverlays(game)).toContainEqual(FULL_MOON);
    expect(getWeatherOverlays(game)).toContainEqual(SCHEDULED_DOUBLE_DELIVERY);
    expect(isActive(game, FULL_MOON)).toBe(true);
    expect(isActive(game, SCHEDULED_DOUBLE_DELIVERY)).toBe(true);
  });
});

describe("Double Delivery and the Full Moon as events of the forecast", () => {
  // From Monday 2027-01-11 on the server sends them with the other events.
  const game: GameState = {
    ...INITIAL_FARM,
    island: { type: "desert" },
    weather: {
      forecast: [
        {
          name: "flood",
          startAt: Date.UTC(2027, 0, 14),
          endAt: Date.UTC(2027, 0, 15),
        },
        {
          name: "doubleDelivery",
          startAt: Date.UTC(2027, 0, 15),
          endAt: Date.UTC(2027, 0, 16),
        },
        {
          name: "fullMoon",
          startAt: Date.UTC(2027, 0, 22),
          endAt: Date.UTC(2027, 0, 23),
        },
      ],
      overlays: [],
    },
  };
  const isOn = (name: ScheduledWeatherOverlay["name"], now: number) =>
    isWeatherOverlayActive({
      name,
      overlays: getWeatherOverlays(game),
      now,
    });

  it("count for their own day only", () => {
    expect(isOn("doubleDelivery", Date.UTC(2027, 0, 15, 12))).toBe(true);
    expect(isOn("doubleDelivery", Date.UTC(2027, 0, 14, 12))).toBe(false);
    expect(isOn("doubleDelivery", Date.UTC(2027, 0, 22, 12))).toBe(false);
    expect(isOn("fullMoon", Date.UTC(2027, 0, 22, 12))).toBe(true);
  });
});

describe("isWeatherOverlayActive", () => {
  it("is active from the start of its day", () => {
    expect(
      isWeatherOverlayActive({
        name: "fullMoon",
        overlays: [FULL_MOON],
        now: FULL_MOON.startAt,
      }),
    ).toBe(true);
  });

  it("ends at the end of its day", () => {
    const overlays = [FULL_MOON];

    expect(
      isWeatherOverlayActive({
        name: "fullMoon",
        overlays,
        now: FULL_MOON.endAt - 1,
      }),
    ).toBe(true);
    expect(
      isWeatherOverlayActive({
        name: "fullMoon",
        overlays,
        now: FULL_MOON.endAt,
      }),
    ).toBe(false);
    expect(
      isWeatherOverlayActive({
        name: "fullMoon",
        overlays,
        now: FULL_MOON.startAt - 1,
      }),
    ).toBe(false);
  });

  it("only matches its own name", () => {
    expect(
      isWeatherOverlayActive({
        name: "doubleDelivery",
        overlays: [FULL_MOON],
        now: FULL_MOON.startAt + HOUR,
      }),
    ).toBe(false);
  });

  it("runs both overlays on the same day", () => {
    const overlays = [FULL_MOON, DOUBLE_DELIVERY];
    const now = FULL_MOON.startAt + HOUR;

    expect(isWeatherOverlayActive({ name: "fullMoon", overlays, now })).toBe(
      true,
    );
    expect(
      isWeatherOverlayActive({ name: "doubleDelivery", overlays, now }),
    ).toBe(true);
  });
});
