import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { CONFIG } from "lib/config";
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
      game,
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
      game,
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
  const game: GameState = { ...INITIAL_FARM };

  it("is active from the start of its day", () => {
    expect(
      isWeatherOverlayActive({
        game,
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
        game,
        name: "fullMoon",
        overlays,
        now: FULL_MOON.endAt - 1,
      }),
    ).toBe(true);
    expect(
      isWeatherOverlayActive({
        game,
        name: "fullMoon",
        overlays,
        now: FULL_MOON.endAt,
      }),
    ).toBe(false);
    expect(
      isWeatherOverlayActive({
        game,
        name: "fullMoon",
        overlays,
        now: FULL_MOON.startAt - 1,
      }),
    ).toBe(false);
  });

  it("only matches its own name", () => {
    expect(
      isWeatherOverlayActive({
        game,
        name: "doubleDelivery",
        overlays: [FULL_MOON],
        now: FULL_MOON.startAt + HOUR,
      }),
    ).toBe(false);
  });

  it("runs both overlays on the same day", () => {
    const overlays = [FULL_MOON, DOUBLE_DELIVERY];
    const now = FULL_MOON.startAt + HOUR;

    expect(
      isWeatherOverlayActive({ game, name: "fullMoon", overlays, now }),
    ).toBe(true);
    expect(
      isWeatherOverlayActive({ game, name: "doubleDelivery", overlays, now }),
    ).toBe(true);
  });

  it("ignores a leftover calendar event", () => {
    vi.useFakeTimers({ now: FULL_MOON.endAt + HOUR });
    try {
      const withCalendar: GameState = {
        ...game,
        calendar: {
          dates: [],
          fullMoon: {
            startedAt: FULL_MOON.endAt,
            triggeredAt: FULL_MOON.endAt,
          },
        },
      };

      expect(
        isWeatherOverlayActive({
          game: withCalendar,
          name: "fullMoon",
          overlays: [FULL_MOON],
          now: FULL_MOON.endAt + HOUR,
        }),
      ).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("without the Weather flag", () => {
    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    it("reads the calendar instead", () => {
      const now = Date.UTC(2026, 11, 1, 12);
      // The client's calendar check reads the clock.
      vi.useFakeTimers({ now });
      const withCalendar: GameState = {
        ...game,
        calendar: {
          dates: [],
          doubleDelivery: { startedAt: now - HOUR, triggeredAt: now - HOUR },
        },
      };

      expect(
        isWeatherOverlayActive({
          game: withCalendar,
          name: "doubleDelivery",
          overlays: [],
          now,
        }),
      ).toBe(true);
      expect(
        isWeatherOverlayActive({
          game,
          name: "fullMoon",
          overlays: [FULL_MOON],
          now: FULL_MOON.startAt + HOUR,
        }),
      ).toBe(false);
      vi.useRealTimers();
    });
  });
});
