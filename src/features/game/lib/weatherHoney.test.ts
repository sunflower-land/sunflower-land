import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { produce } from "immer";
import { renewWeatherCollectible } from "../events/landExpansion/renewWeatherCollectible";
import {
  applyFarmLayout,
  snapshotFarm,
} from "../events/landExpansion/lib/layouts";
import { CONFIG } from "lib/config";
import { TEST_FARM } from "./constants";
import type { GameState, PlacedItem } from "../types/game";
import type { ScheduledWeatherEvent } from "../types/weather";
import type { FlowerName } from "../types/flowers";
import { placeCollectible } from "../events/landExpansion/placeCollectible";
import { upgradeWildflowerLure } from "../events/landExpansion/upgradeWildflowerLure";
import { removeCollectible } from "../events/landExpansion/removeCollectible";
import { getWeatherEvents } from "./weatherItemCover";
import { getWeatherHoneyBonus } from "./weatherHoney";
import { updateBeehives } from "./updateBeehives";

const HOUR = 60 * 60 * 1000;

// The summer week of 2027-03-15 opens with a one-day Bee Migration.
const BEES: ScheduledWeatherEvent = {
  name: "beeMigration",
  startAt: Date.UTC(2027, 2, 15),
  endAt: Date.UTC(2027, 2, 16),
};
const MID = BEES.startAt + 12 * HOUR;
// An earlier Bee Migration, as the server's forecast can still list one.
const EARLIER_BEES: ScheduledWeatherEvent = {
  name: "beeMigration",
  startAt: Date.UTC(2026, 10, 16),
  endAt: Date.UTC(2026, 10, 19),
};

const placed = (fields: Partial<PlacedItem> = {}): PlacedItem => ({
  id: "1",
  coordinates: { x: 0, y: 0 },
  createdAt: 0,
  readyAt: 0,
  ...fields,
});

const farm = (fields: Partial<GameState> = {}): GameState => ({
  ...TEST_FARM,
  // Weather skips the tutorial island.
  island: { type: "spring" },
  inventory: {
    ...TEST_FARM.inventory,
    "Wildflower Lure": new Decimal(1),
    "Summer Guardian": new Decimal(1),
  },
  collectibles: {},
  buildings: {},
  trees: {},
  stones: {},
  gold: {},
  iron: {},
  crimstones: {},
  sunstones: {},
  oilReserves: {},
  crops: {},
  fruitPatches: {},
  beehives: {},
  lavaPits: {},
  flowers: { ...TEST_FARM.flowers, flowerBeds: {} },
  boostHistory: undefined,
  // The client reads the forecast the server sends.
  weather: { forecast: [EARLIER_BEES, BEES], overlays: [] },
  ...fields,
});

const LURE = (fields: Partial<PlacedItem> = {}) => ({
  "Wildflower Lure": [placed({ placedAt: BEES.startAt - HOUR, ...fields })],
});
const GUARDIAN = (fields: Partial<PlacedItem> = {}) => ({
  "Summer Guardian": [
    placed({ id: "g", placedAt: BEES.startAt - HOUR, ...fields }),
  ],
});

const bonus = (game: GameState, at = MID) =>
  getWeatherHoneyBonus({ game, events: getWeatherEvents(game), at });

const move = (
  state: GameState,
  name: "Wildflower Lure" | "Summer Guardian",
  type: "placed" | "removed",
  createdAt: number,
) => {
  const id = name === "Summer Guardian" ? "g" : "1";

  return type === "placed"
    ? placeCollectible({
        state,
        action: {
          type: "collectible.placed",
          name,
          id,
          coordinates: { x: id === "g" ? 4 : 0, y: 0 },
          location: "farm",
        },
        createdAt,
      })
    : removeCollectible({
        state,
        action: { type: "collectible.removed", name, id, location: "farm" },
        createdAt,
      });
};

describe("getWeatherHoneyBonus", () => {
  it("adds nothing outside Bee Migration", () => {
    expect(
      bonus(farm({ collectibles: LURE() }), BEES.endAt + HOUR).amount,
    ).toBe(0);
  });

  it("adds 0.5 during Bee Migration", () => {
    expect(bonus(farm())).toEqual({ amount: 0.5, boostsUsed: [] });
  });

  it("adds 1 with the summer Guardian out", () => {
    expect(bonus(farm({ collectibles: GUARDIAN() }))).toEqual({
      amount: 1,
      boostsUsed: ["Summer Guardian"],
    });
  });

  it("adds the Lure's 1.25 on top: 1.75", () => {
    expect(bonus(farm({ collectibles: LURE() }))).toEqual({
      amount: 1.75,
      boostsUsed: ["Wildflower Lure"],
    });
  });

  it("adds 1 + 2.5 = 3.5 with both", () => {
    expect(bonus(farm({ collectibles: { ...LURE(), ...GUARDIAN() } }))).toEqual(
      {
        amount: 3.5,
        boostsUsed: ["Summer Guardian", "Wildflower Lure"],
      },
    );
  });

  describe("with the Lure made from a chosen flower", () => {
    const withFlower = (lureFlower: FlowerName, guardian = false) => {
      const game = farm({
        collectibles: { ...LURE(), ...(guardian ? GUARDIAN() : {}) },
      });

      return {
        ...game,
        weather: { forecast: [], overlays: [], ...game.weather, lureFlower },
      };
    };

    // The event's 0.5 plus the Lure's 1.25 / 1.3 / 1.4 / 1.5.
    it.each([
      ["Red Pansy", 1.75],
      ["White Daffodil", 1.8],
      ["Celestial Frostbloom", 1.9],
      ["Primula Enigma", 2],
    ] as const)("adds %s's bonus: %d", (flower, amount) => {
      expect(bonus(withFlower(flower))).toEqual({
        amount,
        boostsUsed: ["Wildflower Lure"],
      });
    });

    // The Guardian's 1 plus twice the Lure's: 2.5 / 2.6 / 2.8 / 3.
    it.each([
      ["Red Pansy", 3.5],
      ["White Daffodil", 3.6],
      ["Celestial Frostbloom", 3.8],
      ["Primula Enigma", 4],
    ] as const)("adds %s's bonus with the Guardian: %d", (flower, amount) => {
      expect(bonus(withFlower(flower, true))).toEqual({
        amount,
        boostsUsed: ["Summer Guardian", "Wildflower Lure"],
      });
    });
  });

  it("ignores another season's Guardian", () => {
    const game = farm({
      collectibles: {
        "Spring Guardian": [placed({ placedAt: BEES.startAt - HOUR })],
      },
    });

    expect(bonus(game).amount).toBe(0.5);
  });

  it("counts the Lure from the moment it's placed until it's lifted", () => {
    const placedMid = move(farm(), "Wildflower Lure", "placed", MID);
    expect(bonus(placedMid, MID - HOUR).amount).toBe(0.5);
    expect(bonus(placedMid, MID + HOUR).amount).toBe(1.75);

    const lifted = move(
      placedMid,
      "Wildflower Lure",
      "removed",
      MID + 2 * HOUR,
    );
    expect(bonus(lifted, MID + HOUR).amount).toBe(1.75);
    expect(bonus(lifted, MID + 3 * HOUR).amount).toBe(0.5);
  });

  it("counts the Guardian only while it is placed", () => {
    const lifted = move(
      farm({ collectibles: GUARDIAN() }),
      "Summer Guardian",
      "removed",
      MID,
    );

    expect(bonus(lifted, MID - HOUR).amount).toBe(1);
    expect(bonus(lifted, MID + HOUR).amount).toBe(0.5);
  });

  describe("without the Weather flag", () => {
    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    // Weather goes live for everyone on Mon 7 Dec 2026, so without a Beta
    // Pass it is off only for an event before then.
    it("adds nothing", () => {
      expect(
        bonus(
          farm({
            collectibles: LURE({ placedAt: EARLIER_BEES.startAt - HOUR }),
          }),
          EARLIER_BEES.startAt + 24 * HOUR,
        ).amount,
      ).toBe(0);
    });

    it("adds nothing after the go-live for an event that started before it", () => {
      const GO_LIVE = Date.UTC(2026, 11, 7);
      const ACROSS: ScheduledWeatherEvent = {
        name: "beeMigration",
        startAt: GO_LIVE - 24 * HOUR,
        endAt: GO_LIVE + 48 * HOUR,
      };

      expect(
        bonus(
          farm({
            collectibles: LURE({ placedAt: ACROSS.startAt - HOUR }),
            weather: { forecast: [ACROSS], overlays: [] },
          }),
          GO_LIVE + 24 * HOUR,
        ).amount,
      ).toBe(0);
    });
  });
});

// Delete with the multi-day values.
describe("Bee Migration before the one-day events", () => {
  // The last one, in a spring week: 2026-12-17 to 2026-12-21.
  const LONG_BEES: ScheduledWeatherEvent = {
    name: "beeMigration",
    startAt: Date.UTC(2026, 11, 17),
    endAt: Date.UTC(2026, 11, 21),
  };
  const placedAt = LONG_BEES.startAt - HOUR;
  const guardian = { "Spring Guardian": [placed({ id: "g", placedAt })] };
  const during = (collectibles: GameState["collectibles"]) =>
    bonus(
      farm({
        collectibles,
        weather: { forecast: [LONG_BEES], overlays: [] },
      }),
      LONG_BEES.startAt + 24 * HOUR,
    ).amount;

  it("keeps 0.2, 0.3 with the Guardian, 1.45 with the Lure and 2.175 with both", () => {
    expect(during({})).toBe(0.2);
    expect(during(guardian)).toBe(0.3);
    // 0.2 + 1.25, and 0.3 + 1.25 × 1.5.
    expect(during(LURE({ placedAt }))).toBe(1.45);
    expect(during({ ...LURE({ placedAt }), ...guardian })).toBe(2.175);
  });
});

describe("honey during Bee Migration", () => {
  // A Sunpetal flower (1 day) and an empty hive (a full hive is 24h of honey
  // at rate 1), attached 2h before Bee Migration starts.
  const attachedAt = BEES.startAt - 2 * HOUR;
  const hive = (game: GameState) =>
    updateBeehives({
      game: {
        ...game,
        beehives: {
          h: {
            swarm: false,
            x: 3,
            y: 3,
            honey: { updatedAt: attachedAt, produced: 0 },
            flowers: [],
          },
        },
        flowers: {
          ...game.flowers,
          flowerBeds: {
            f: {
              createdAt: attachedAt,
              x: 0,
              y: 3,
              flower: { name: "Red Pansy", plantedAt: attachedAt },
            },
          },
        },
      },
      createdAt: attachedAt,
    }).h;

  it("splits the hive's flower time where Bee Migration starts", () => {
    const { flowers } = hive(farm());

    // 2h at rate 1, then the 22h of honey left take ⌈22h / 1.5⌉ at 1.5.
    expect(flowers).toEqual([
      { id: "f", attachedAt, attachedUntil: BEES.startAt, rate: 1 },
      {
        id: "f",
        attachedAt: BEES.startAt,
        attachedUntil: BEES.startAt + Math.ceil((22 * HOUR) / 1.5),
        rate: 1.5,
      },
    ]);
  });

  it("keeps the same flower on the hive after a cut at the event start", () => {
    // Flower a has the whole day left, flower b only its last hour. The hive
    // takes a first; cutting a at the start must not hand the hive to b.
    const game = farm();
    const { flowers } = updateBeehives({
      game: {
        ...game,
        beehives: {
          h: {
            swarm: false,
            x: 3,
            y: 3,
            honey: { updatedAt: attachedAt, produced: 0 },
            flowers: [],
          },
        },
        flowers: {
          ...game.flowers,
          flowerBeds: {
            a: {
              createdAt: attachedAt,
              x: 0,
              y: 3,
              flower: { name: "Red Pansy", plantedAt: attachedAt },
            },
            b: {
              createdAt: attachedAt,
              x: 0,
              y: 5,
              flower: { name: "Red Pansy", plantedAt: attachedAt - 23 * HOUR },
            },
          },
        },
      },
      createdAt: attachedAt,
    }).h;

    expect(flowers.map(({ id }) => id)).toEqual(["a", "a"]);
    expect(flowers[1]).toMatchObject({ attachedAt: BEES.startAt, rate: 1.5 });
  });

  it("credits honey at 1.5 once Bee Migration starts", () => {
    const game = farm();
    const attached = { ...game, beehives: { h: hive(game) } };
    // The flower bed is needed to credit the honey.
    const withFlower = {
      ...attached,
      flowers: {
        ...attached.flowers,
        flowerBeds: {
          f: {
            createdAt: attachedAt,
            x: 0,
            y: 3,
            flower: { name: "Red Pansy" as const, plantedAt: attachedAt },
          },
        },
      },
    };

    const later = updateBeehives({
      game: withFlower,
      createdAt: BEES.startAt + HOUR,
    }).h;

    // 2h at 1 + 1h at 1.5.
    expect(later.honey.produced).toBeCloseTo(2 * HOUR + 1.5 * HOUR, 0);
  });

  it("re-splits at the Lure's rate when a saved layout places the Lure", () => {
    const base = farm();
    // The layout lifts and puts back the hive and flower bed too.
    const game: GameState = {
      ...base,
      inventory: {
        ...base.inventory,
        Beehive: new Decimal(1),
        "Flower Bed": new Decimal(1),
      },
    };
    const withHive: GameState = {
      ...game,
      beehives: { h: hive(game) },
      flowers: {
        ...game.flowers,
        flowerBeds: {
          f: {
            createdAt: attachedAt,
            x: 0,
            y: 3,
            flower: { name: "Red Pansy", plantedAt: attachedAt },
          },
        },
      },
    };
    // A layout saved with the Lure out, applied before Bee Migration.
    const withLure = move(withHive, "Wildflower Lure", "placed", attachedAt);
    const layout = {
      id: "layout-1",
      name: "L",
      createdAt: attachedAt,
      updatedAt: attachedAt,
      ...snapshotFarm(withLure),
    };

    const state = produce(withHive, (draft) => {
      applyFarmLayout(draft, layout, attachedAt + HOUR);
    });
    const after = state.beehives.h.flowers.filter(
      ({ attachedAt }) => attachedAt >= BEES.startAt,
    );

    expect(
      state.collectibles["Wildflower Lure"]?.[0].coordinates,
    ).toBeDefined();
    expect(after[0]?.rate).toBe(2.75);
  });

  it("re-splits at the Lure's rate when a used Lure is renewed", () => {
    const base = farm();
    const game: GameState = {
      ...base,
      inventory: {
        ...base.inventory,
        Honey: new Decimal(2),
        "Green Beetle": new Decimal(2),
        "Red Pansy": new Decimal(1),
      },
      // Used up on an earlier Bee Migration: greyed, so it covers nothing.
      collectibles: LURE({ placedAt: 0, usedUntil: EARLIER_BEES.endAt }),
    };
    const withHive: GameState = {
      ...game,
      beehives: { h: hive(game) },
      flowers: {
        ...game.flowers,
        flowerBeds: {
          f: {
            createdAt: attachedAt,
            x: 0,
            y: 3,
            flower: { name: "Red Pansy", plantedAt: attachedAt },
          },
        },
      },
    };
    expect(
      withHive.beehives.h.flowers.find(
        ({ attachedAt }) => attachedAt >= BEES.startAt,
      )?.rate,
    ).toBe(1.5);

    const state = renewWeatherCollectible({
      state: withHive,
      action: {
        type: "weatherCollectible.renewed",
        name: "Wildflower Lure",
        location: "farm",
        id: "1",
        ingredient: "Red Pansy",
      },
      createdAt: attachedAt + HOUR,
    });
    const after = state.beehives.h.flowers.filter(
      ({ attachedAt }) => attachedAt >= BEES.startAt,
    );

    expect(after[0]?.rate).toBe(2.75);
  });

  it("re-splits at the new flower's rate when the Lure is renewed with another", () => {
    const base = farm();
    const game: GameState = {
      ...base,
      inventory: {
        ...base.inventory,
        Honey: new Decimal(2),
        "Green Beetle": new Decimal(2),
        "Primula Enigma": new Decimal(1),
      },
      // Made with a Red Pansy and used up on an earlier Bee Migration.
      collectibles: LURE({ placedAt: 0, usedUntil: EARLIER_BEES.endAt }),
      weather: {
        forecast: [],
        overlays: [],
        ...base.weather,
        lureFlower: "Red Pansy",
      },
    };
    const withHive: GameState = {
      ...game,
      beehives: { h: hive(game) },
      flowers: {
        ...game.flowers,
        flowerBeds: {
          f: {
            createdAt: attachedAt,
            x: 0,
            y: 3,
            flower: { name: "Red Pansy", plantedAt: attachedAt },
          },
        },
      },
    };

    const state = renewWeatherCollectible({
      state: withHive,
      action: {
        type: "weatherCollectible.renewed",
        name: "Wildflower Lure",
        location: "farm",
        id: "1",
        ingredient: "Primula Enigma",
      },
      createdAt: attachedAt + HOUR,
    });

    expect(state.weather?.lureFlower).toBe("Primula Enigma");
    // Before the event: rate 1, as attached. During it: 1 + 0.5 + 1.5.
    expect(state.beehives.h.flowers[0]?.rate).toBe(1);
    expect(
      state.beehives.h.flowers.find(
        ({ attachedAt }) => attachedAt >= BEES.startAt,
      )?.rate,
    ).toBe(3);
  });

  it("keeps the honey made so far when the Lure is upgraded mid-event", () => {
    const base = farm({ collectibles: LURE() });
    const game: GameState = {
      ...base,
      inventory: { ...base.inventory, "Primula Enigma": new Decimal(1) },
      weather: {
        forecast: [],
        overlays: [],
        ...base.weather,
        lureFlower: "Red Pansy",
      },
    };
    const withHive: GameState = {
      ...game,
      beehives: { h: hive(game) },
      flowers: {
        ...game.flowers,
        flowerBeds: {
          f: {
            createdAt: attachedAt,
            x: 0,
            y: 3,
            flower: { name: "Red Pansy", plantedAt: attachedAt },
          },
        },
      },
    };
    const upgradedAt = BEES.startAt + HOUR;

    const state = upgradeWildflowerLure({
      state: withHive,
      action: {
        type: "wildflowerLure.upgraded",
        id: "1",
        location: "farm",
        flower: "Primula Enigma",
      },
      createdAt: upgradedAt,
    });

    // Up to the upgrade: as much honey as without it, at 1 + 0.5 + 1.25.
    expect(state.beehives.h.honey.produced).toBe(
      updateBeehives({ game: withHive, createdAt: upgradedAt }).h.honey
        .produced,
    );
    // From the upgrade: 1 + 0.5 + 1.5.
    expect(
      state.beehives.h.flowers.find(
        ({ attachedAt }) => attachedAt >= upgradedAt,
      )?.rate,
    ).toBe(3);
  });

  it("re-splits at the Lure's rate when the Lure is placed before the event", () => {
    const game = farm();
    const withHive: GameState = {
      ...game,
      beehives: { h: hive(game) },
      flowers: {
        ...game.flowers,
        flowerBeds: {
          f: {
            createdAt: attachedAt,
            x: 0,
            y: 3,
            flower: { name: "Red Pansy", plantedAt: attachedAt },
          },
        },
      },
    };

    const state = move(
      withHive,
      "Wildflower Lure",
      "placed",
      attachedAt + HOUR,
    );
    const after = state.beehives.h.flowers.filter(
      ({ attachedAt }) => attachedAt >= BEES.startAt,
    );

    expect(after[0]?.rate).toBe(2.75);
  });
});
