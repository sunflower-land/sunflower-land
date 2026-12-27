import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { GameState, PlacedItem } from "features/game/types/game";
import type { ScheduledWeatherEvent } from "features/game/types/weather";
import { CONFIG } from "lib/config";
import { claimWeatherItem } from "./claimWeatherItem";
import {
  getStarterWeatherItem,
  WEATHER_STARTER_FROM,
} from "features/game/lib/weatherStarterItem";
import {
  getUnprotectedThreat,
  getWeatherEvents,
} from "features/game/lib/weatherItemCover";

const HOUR = 60 * 60 * 1000;

// Reached the desert during the spring Fish Frenzy of Fri 11 Dec 2026, which
// ends Mon 14 Dec 00:00 UTC. From then on the farm follows the desert
// schedule, which opens with a Flood starting at that very moment.
const UPGRADED_AT = Date.UTC(2026, 11, 11, 1);

// Desert events after the handover, all from 00:00 UTC. The threats fall in
// a spring, summer, autumn and winter week in turn.
const event = (start: number, end: number) => ({ startAt: start, endAt: end });
const FLOOD = event(Date.UTC(2026, 11, 14), Date.UTC(2026, 11, 17));
const BEES = event(Date.UTC(2026, 11, 17), Date.UTC(2026, 11, 21));
// The tests run on testnet, where every farm is a beta tester, with the new
// weather from 21 December (BETA_ONE_DAY_WEATHER_FROM).
const PLAGUE = event(Date.UTC(2026, 11, 21), Date.UTC(2026, 11, 23));
const TORNADO = event(Date.UTC(2027, 0, 2), Date.UTC(2027, 0, 4));
const FREEZE = event(Date.UTC(2027, 0, 9), Date.UTC(2027, 0, 11));
const RAINS = event(Date.UTC(2027, 0, 12), Date.UTC(2027, 0, 15));

const MID_FLOOD = FLOOD.startAt + 24 * HOUR;

// The forecast the server sends this farm (getWeatherForecast on the server).
const FORECAST: ScheduledWeatherEvent[] = [
  { name: "flood", ...FLOOD },
  { name: "beeMigration", ...BEES },
  { name: "insectPlague", ...PLAGUE },
  { name: "tornado", ...TORNADO },
  { name: "greatFreeze", ...FREEZE },
  { name: "heavyRains", ...RAINS },
];

const placed = (fields: Partial<PlacedItem> = {}): PlacedItem => ({
  id: "1",
  coordinates: { x: 0, y: 0 },
  createdAt: 0,
  readyAt: 0,
  ...fields,
});

const farm = (fields: Partial<GameState> = {}): GameState => ({
  ...INITIAL_FARM,
  island: { type: "desert", upgradedAt: UPGRADED_AT },
  inventory: { Wood: new Decimal(50) },
  coins: 100,
  collectibles: {},
  weather: { forecast: FORECAST, overlays: [] },
  ...fields,
});

const claim = (state: GameState, startAt: number, createdAt: number) =>
  claimWeatherItem({
    state,
    action: { type: "weatherItem.claimed", startAt },
    createdAt,
  });

describe("weatherItem.claimed", () => {
  it("gives a Sandbag during the farm's first Flood", () => {
    const state = claim(farm(), FLOOD.startAt, MID_FLOOD);

    expect(state.inventory.Sandbag).toEqual(new Decimal(1));
  });

  it.each([
    ["Insect Plague", PLAGUE, "Pest Smoker"],
    ["Tornado", TORNADO, "Balk"],
    ["Great Freeze", FREEZE, "Thaw Stone"],
    ["Heavy Rains", RAINS, "Merino Wool Insulation"],
  ] as const)("gives the %s's item, the %s", (_name, event, item) => {
    const state = claim(farm(), event.startAt, event.startAt + HOUR);

    expect(state.inventory[item]).toEqual(new Decimal(1));
  });

  it("takes no ingredients or coins", () => {
    const state = claim(farm(), FLOOD.startAt, MID_FLOOD);

    expect(state.inventory).toEqual({
      Wood: new Decimal(50),
      Sandbag: new Decimal(1),
    });
    expect(state.coins).toBe(100);
  });

  it("records the claim", () => {
    const state = claim(farm(), FLOOD.startAt, MID_FLOOD);

    expect(state.weather?.starterItem).toEqual({
      item: "Sandbag",
      startAt: FLOOD.startAt,
      claimedAt: MID_FLOOD,
    });
  });

  it("keeps the rest of the stored weather", () => {
    const state = claim(
      farm({
        weather: {
          forecast: FORECAST,
          overlays: [],
          lureFlower: "Red Pansy",
        },
      }),
      FLOOD.startAt,
      MID_FLOOD,
    );

    expect(state.weather?.lureFlower).toBe("Red Pansy");
  });

  it("gives one free item per farm", () => {
    const first = claim(farm(), FLOOD.startAt, MID_FLOOD);

    expect(() => claim(first, PLAGUE.startAt, PLAGUE.startAt + HOUR)).toThrow(
      "No free weather item to claim",
    );
  });

  it("can still be claimed at a later threat when the first one passed", () => {
    const state = claim(farm(), PLAGUE.startAt, PLAGUE.startAt + HOUR);

    expect(state.inventory["Pest Smoker"]).toEqual(new Decimal(1));
  });

  it("throws for an event that isn't on the schedule", () => {
    expect(() => claim(farm(), FLOOD.startAt + 1, MID_FLOOD)).toThrow(
      "No free weather item to claim",
    );
  });

  it("throws for a threat other than the one running", () => {
    expect(() => claim(farm(), PLAGUE.startAt, MID_FLOOD)).toThrow(
      "No free weather item to claim",
    );
  });

  it("throws before the threat starts", () => {
    expect(() => claim(farm(), FLOOD.startAt, FLOOD.startAt - 1)).toThrow(
      "No free weather item to claim",
    );
  });

  it("throws once the threat has ended", () => {
    expect(() => claim(farm(), FLOOD.startAt, FLOOD.endAt)).toThrow(
      "No free weather item to claim",
    );
  });

  it("throws during Bee Migration, which isn't a threat", () => {
    expect(() => claim(farm(), BEES.startAt, BEES.startAt + HOUR)).toThrow(
      "No free weather item to claim",
    );
  });

  it("throws when the item is in the chest", () => {
    expect(() =>
      claim(
        farm({ inventory: { Sandbag: new Decimal(1) } }),
        FLOOD.startAt,
        MID_FLOOD,
      ),
    ).toThrow("No free weather item to claim");
  });

  it("throws when the item is placed", () => {
    expect(() =>
      claim(
        farm({
          inventory: { Sandbag: new Decimal(1) },
          collectibles: { Sandbag: [placed({ placedAt: MID_FLOOD - HOUR })] },
        }),
        FLOOD.startAt,
        MID_FLOOD,
      ),
    ).toThrow("No free weather item to claim");
  });

  it("throws when the farm owns another weather item", () => {
    // From the Garbo swap of legacy items, or crafted earlier.
    expect(() =>
      claim(
        farm({ inventory: { "Wildflower Lure": new Decimal(1) } }),
        FLOOD.startAt,
        MID_FLOOD,
      ),
    ).toThrow("No free weather item to claim");
  });

  it.each([
    "Mangrove",
    "Tornado Pinwheel",
    "Thermal Stone",
    "Protective Pesticide",
  ] as const)(
    "throws when the farm owns a %s, the legacy item Garbo swaps for a new one",
    (item) => {
      expect(() =>
        claim(
          farm({ inventory: { [item]: new Decimal(1) } }),
          FLOOD.startAt,
          MID_FLOOD,
        ),
      ).toThrow("No free weather item to claim");
    },
  );

  it("throws when the farm crafted a legacy weather item before", () => {
    expect(() =>
      claim(
        farm({ farmActivity: { "Mangrove Crafted": 1 } }),
        FLOOD.startAt,
        MID_FLOOD,
      ),
    ).toThrow("No free weather item to claim");
  });

  it("throws when the farm crafted a weather item before", () => {
    expect(() =>
      claim(
        farm({ farmActivity: { "Shade Cloth Crafted": 1 } }),
        FLOOD.startAt,
        MID_FLOOD,
      ),
    ).toThrow("No free weather item to claim");
  });

  it("throws when the season's Guardian was out at the threat's start", () => {
    expect(() =>
      claim(
        farm({
          inventory: { "Spring Guardian": new Decimal(1) },
          collectibles: {
            "Spring Guardian": [placed({ placedAt: FLOOD.startAt - HOUR })],
          },
        }),
        FLOOD.startAt,
        MID_FLOOD,
      ),
    ).toThrow("No free weather item to claim");
  });

  it("gives the item when the Guardian was placed after the start", () => {
    const state = claim(
      farm({
        inventory: { "Spring Guardian": new Decimal(1) },
        collectibles: {
          "Spring Guardian": [placed({ placedAt: FLOOD.startAt + HOUR })],
        },
      }),
      FLOOD.startAt,
      MID_FLOOD,
    );

    expect(state.inventory.Sandbag).toEqual(new Decimal(1));
  });

  it("throws on the volcano island", () => {
    expect(() =>
      claim(
        farm({ island: { type: "volcano", upgradedAt: UPGRADED_AT } }),
        FLOOD.startAt,
        MID_FLOOD,
      ),
    ).toThrow("No free weather item to claim");
  });

  it("throws for a farm that reached the desert before the free items began", () => {
    // Before WEATHER_STARTER_FROM (Fri 4 Dec 2026 00:00 UTC). Its handover
    // is on 7 Dec, so it faces the same Flood.
    expect(WEATHER_STARTER_FROM).toBe(Date.UTC(2026, 11, 4));

    expect(() =>
      claim(
        farm({
          island: { type: "desert", upgradedAt: Date.UTC(2026, 11, 3, 23) },
        }),
        FLOOD.startAt,
        MID_FLOOD,
      ),
    ).toThrow("No free weather item to claim");
  });

  it("throws for a desert farm with no upgrade time", () => {
    expect(() =>
      claim(farm({ island: { type: "desert" } }), FLOOD.startAt, MID_FLOOD),
    ).toThrow("No free weather item to claim");
  });

  it("lets the claimed item, once placed, cover the threat", () => {
    const claimed = claim(farm(), FLOOD.startAt, MID_FLOOD);
    const game: GameState = {
      ...claimed,
      collectibles: { Sandbag: [placed({ placedAt: MID_FLOOD + HOUR })] },
    };

    expect(
      getUnprotectedThreat({
        game,
        name: "flood",
        events: getWeatherEvents(game),
        now: MID_FLOOD + 2 * HOUR,
      }),
    ).toBeUndefined();
  });

  describe("getStarterWeatherItem", () => {
    it("names the item and the threat while one can be claimed", () => {
      const game = farm();

      expect(
        getStarterWeatherItem({
          game,
          events: getWeatherEvents(game),
          now: MID_FLOOD,
        }),
      ).toEqual({
        item: "Sandbag",
        event: { name: "flood", ...FLOOD },
      });
    });

    it("returns nothing between threats", () => {
      const game = farm();

      expect(
        getStarterWeatherItem({
          game,
          events: getWeatherEvents(game),
          now: BEES.startAt + HOUR,
        }),
      ).toBeUndefined();
    });

    it("returns nothing once the free item was claimed", () => {
      const game = claim(farm(), FLOOD.startAt, MID_FLOOD);

      expect(
        getStarterWeatherItem({
          game,
          events: getWeatherEvents(game),
          now: PLAGUE.startAt + HOUR,
        }),
      ).toBeUndefined();
    });
  });

  describe("on the spring island", () => {
    it("throws", () => {
      expect(() =>
        claim(
          farm({ island: { type: "spring", upgradedAt: UPGRADED_AT } }),
          FLOOD.startAt,
          MID_FLOOD,
        ),
      ).toThrow("No free weather item to claim");
    });
  });

  describe("on mainnet before Weather goes live", () => {
    // Weather is on for everyone from Mon 7 Dec 2026, so it's off here only
    // before then. This farm reached the desert on Fri 4 Dec, the first day
    // of free items, and a Flood runs from Sat 5 Dec.
    const EARLY_FLOOD = event(Date.UTC(2026, 11, 5), Date.UTC(2026, 11, 8));
    const BEFORE_GO_LIVE = Date.UTC(2026, 11, 6, 12);
    const early = () =>
      farm({
        island: { type: "desert", upgradedAt: Date.UTC(2026, 11, 4, 1) },
        weather: {
          forecast: [{ name: "flood", ...EARLY_FLOOD }],
          overlays: [],
        },
      });

    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    it("throws", () => {
      expect(() => claim(early(), EARLY_FLOOD.startAt, BEFORE_GO_LIVE)).toThrow(
        "Weather items are not available",
      );
    });

    it("offers no free item", () => {
      const game = early();

      expect(
        getStarterWeatherItem({
          game,
          events: getWeatherEvents(game),
          now: BEFORE_GO_LIVE,
        }),
      ).toBeUndefined();
    });
  });
});
