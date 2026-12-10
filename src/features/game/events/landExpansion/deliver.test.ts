/* eslint-disable @typescript-eslint/no-require-imports */
import Decimal from "decimal.js-light";
import {
  INITIAL_BUMPKIN,
  INITIAL_FARM,
  TEST_FARM,
} from "features/game/lib/constants";
import {
  getChapterTicket,
  getCurrentChapter,
} from "features/game/types/chapters";
import { TEST_BUMPKIN } from "features/game/lib/bumpkinData";
import {
  getBumpkinHoliday,
  getCurrentChapterHolidayPeriod,
} from "lib/utils/getSeasonWeek";
import type { GameState } from "features/game/types/game";
import { getChapterTaskPoints } from "features/game/types/tracks";
import { CONFIG } from "lib/config";
import type * as FlagsModule from "lib/flags";
import type * as DeliverModule from "./deliver";
import type { QuestNPCName } from "./deliver";

jest.mock("lib/flags", () => {
  const actual = jest.requireActual<typeof FlagsModule>("lib/flags");
  return {
    ...actual,
    hasTimeBasedFeatureAccess: jest.fn(actual.hasTimeBasedFeatureAccess),
  };
});

// Load the flags module and the SUT via require *after* the mock is
// registered so the SUT binds the jest.fn wrapper rather than the real
// function.
const flags = require("lib/flags") as typeof FlagsModule & {
  hasTimeBasedFeatureAccess: jest.Mock;
};
const {
  QUEST_NPC_NAMES,
  TICKET_REWARDS,
  deliverOrder,
  generateDeliveryTickets,
} = require("./deliver") as typeof DeliverModule;

const FIRST_DAY_OF_SEASON = new Date("2024-11-01T16:00:00Z").getTime();
const MID_SEASON = new Date("2023-08-15T15:00:00Z").getTime();
const BEFORE_WEATHER = new Date("2026-12-06T12:00:00Z").getTime();

describe("deliver", () => {
  let previousNetwork: (typeof CONFIG)["NETWORK"];

  beforeEach(() => {
    // Coin NPC chapter points use hasTimeBasedFeatureAccess(TICKETS_FROM_COIN_NPC),
    // which treats testnet as always past the start date. Use mainnet semantics here
    // so orders with createdAt: 0 do not hit getCurrentChapter(0).
    previousNetwork = CONFIG.NETWORK;
    CONFIG.NETWORK = "mainnet";
    jest.useRealTimers();
    const now = new Date().getTime();
    const nowDate = new Date(now).toISOString().split("T")[0];

    if (getBumpkinHoliday({ now }).holiday === nowDate) {
      jest.useFakeTimers();
      const period = getCurrentChapterHolidayPeriod(now);
      if (period) {
        // Set the system time to the first instant after the chapter's holiday window
        jest.setSystemTime(period.end);
      }
    }
  });

  afterEach(() => {
    CONFIG.NETWORK = previousNetwork;
    flags.hasTimeBasedFeatureAccess.mockImplementation(
      jest.requireActual<typeof FlagsModule>("lib/flags")
        .hasTimeBasedFeatureAccess,
    );
  });

  it("requires the order exists", () => {
    expect(() =>
      deliverOrder({
        state: {
          ...TEST_FARM,
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
      }),
    ).toThrow("Order does not exist");
  });

  it("requires order has started", () => {
    expect(() =>
      deliverOrder({
        state: {
          ...TEST_FARM,
          delivery: {
            ...TEST_FARM.delivery,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: MID_SEASON + 5000,
                from: "betty",
                items: {
                  Sunflower: 50,
                },
                reward: { sfl: 0.1 },
              },
            ],
          },
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
        createdAt: MID_SEASON,
      }),
    ).toThrow("Order has not started");
  });

  it("requires player has the ingredients", () => {
    expect(() =>
      deliverOrder({
        state: {
          ...TEST_FARM,
          delivery: {
            ...TEST_FARM.delivery,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: MID_SEASON,
                from: "betty",
                items: {
                  Sunflower: 50,
                },
                reward: { sfl: 0.1 },
              },
            ],
          },
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
        createdAt: MID_SEASON,
      }),
    ).toThrow("Insufficient ingredient: Sunflower");
  });

  // SFL will be a potential requirement for quests (Legacy)
  it("requires player has the sfl", () => {
    const now = new Date("2024-05-09").getTime();

    expect(() =>
      deliverOrder({
        createdAt: now,
        state: {
          ...TEST_FARM,
          balance: new Decimal(0),
          delivery: {
            ...TEST_FARM.delivery,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: new Date("2023-10-15T15:00:00Z").getTime(),
                from: "tywin",
                items: {
                  sfl: 10,
                },
                reward: {},
              },
            ],
          },
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
      }),
    ).toThrow("Insufficient ingredient: sfl");
  });

  it("requires player has the coins", () => {
    expect(() =>
      deliverOrder({
        state: {
          ...TEST_FARM,
          coins: 0,
          delivery: {
            ...TEST_FARM.delivery,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: MID_SEASON,
                from: "betty",
                items: {
                  coins: 50,
                },
                reward: {},
              },
            ],
          },
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
        createdAt: MID_SEASON,
      }),
    ).toThrow("Insufficient ingredient: coins");
  });

  it("requires player has the reputation", () => {
    expect(() =>
      deliverOrder({
        state: {
          ...TEST_FARM,
          vip: {
            bundles: [],
            expiresAt: MID_SEASON - 1000 * 60,
          },
          coins: 50,
          delivery: {
            ...TEST_FARM.delivery,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: MID_SEASON,
                from: "gambit",
                items: {
                  coins: 50,
                },
                reward: {},
              },
            ],
          },
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
        createdAt: MID_SEASON,
      }),
    ).toThrow("You do not have the required reputation");
  });

  it("takes sfl from player is required in delivery", () => {
    const balance = new Decimal(100);
    const game = deliverOrder({
      state: {
        ...TEST_FARM,
        balance,
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: MID_SEASON,
              from: "tywin",
              items: {
                sfl: 50,
              },
              reward: {},
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: MID_SEASON,
    });

    expect(game.balance).toEqual(balance.sub(50));
  });

  it("rewards sfl", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: MID_SEASON,
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { sfl: 0.1 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: MID_SEASON,
    });

    expect(state.balance).toEqual(new Decimal(0.1));
  });

  it("does not deliver FLOWER orders while soft banned", () => {
    expect(() =>
      deliverOrder({
        state: {
          ...TEST_FARM,
          ban: { status: "investigating" },
          inventory: {
            Sunflower: new Decimal(60),
          },
          delivery: {
            ...TEST_FARM.delivery,
            fulfilledCount: 0,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: MID_SEASON,
                from: "betty",
                items: {
                  Sunflower: 50,
                },
                reward: { sfl: 0.1 },
              },
            ],
          },
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
        createdAt: MID_SEASON,
      }),
    ).toThrow("Soft banned farms cannot deliver FLOWER orders");
  });

  it("delivers coin orders while soft banned", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        ban: { status: "investigating" },
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: MID_SEASON,
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 100 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: MID_SEASON,
    });

    expect(state.coins).toEqual(100);
  });

  it("rewards apron boost with Sunflower Cake", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            coat: "Chef Apron",
          },
        },
        inventory: {
          "Sunflower Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: MID_SEASON,
              from: "betty",
              items: {
                "Sunflower Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: MID_SEASON,
    });

    expect(state.coins).toEqual(384);
  });

  it("rewards apron boost with Eggplant Cake", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            coat: "Chef Apron",
          },
        },
        inventory: {
          "Eggplant Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: MID_SEASON,
              from: "betty",
              items: {
                "Eggplant Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: MID_SEASON,
    });

    expect(state.coins).toEqual(384);
  });

  it("rewards apron boost with Orange Cake", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            coat: "Chef Apron",
          },
        },
        inventory: {
          "Orange Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: MID_SEASON,
              from: "betty",
              items: {
                "Orange Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: MID_SEASON,
    });

    expect(state.coins).toEqual(384);
  });

  it("rewards 25% SFL when Crown is Active", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Goblin Crown",
          },
        },
        faction: {
          name: "goblins",
          pledgedAt: 0,
          history: {},
          points: 0,
        },
        inventory: {
          "Eggplant Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                "Eggplant Cake": 1,
              },
              reward: { sfl: 320 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.balance).toEqual(new Decimal(400));
  });

  it("rewards 25% Coins when Crown is Active", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Goblin Crown",
          },
        },
        faction: {
          name: "goblins",
          pledgedAt: 0,
          history: {},
          points: 0,
        },
        inventory: {
          "Eggplant Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                "Eggplant Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(400);
  });

  it("Crown Boost won't apply if not in a faction", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Goblin Crown",
          },
        },
        faction: {
          name: "nightshades",
          pledgedAt: 0,
          history: {},
          points: 0,
        },
        inventory: {
          "Eggplant Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                "Eggplant Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(320);
  });

  it("Crown Boost won't apply if not in the right faction", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Goblin Crown",
          },
        },
        faction: {
          name: "nightshades",
          pledgedAt: 0,
          history: {},
          points: 0,
        },
        inventory: {
          "Eggplant Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                "Eggplant Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(320);
  });

  it("rewards season tickets", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Gold: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: MID_SEASON,
              from: "pumpkin' pete",
              items: {
                Gold: 50,
              },
              reward: {},
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: MID_SEASON,
    });

    const seasonTicket = getChapterTicket(MID_SEASON);

    expect(state.inventory[seasonTicket]).toEqual(new Decimal(1));
  });

  it("rewards items", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 1,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: MID_SEASON,
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { items: { Carrot: 1 } },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: MID_SEASON,
    });

    expect(state.inventory["Carrot"]).toEqual(new Decimal(1));
  });

  it("increments npc delivery count", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
          "Beta Pass": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { items: { "Dawn Breaker Ticket": 1 } },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.npcs?.betty).toBeDefined();
    expect(state.npcs?.betty?.deliveryCount).toEqual(1);
  });

  it("increments npc friendship", () => {
    const now = new Date("2024-05-09").getTime();
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
          "Beta Pass": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: now,
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: { sfl: 0, items: { "Dawn Breaker Ticket": 1 } },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
        friendship: true,
      },
      createdAt: now,
    });

    expect(state.npcs?.["pumpkin' pete"]).toBeDefined();
    expect(state.npcs?.["pumpkin' pete"]?.friendship).toEqual({
      points: 3,
      updatedAt: now,
      giftClaimedAtPoints: 0,
    });
  });

  it("does not complete order with ticket rewards when frozen", () => {
    expect(() =>
      deliverOrder({
        state: {
          ...TEST_FARM,
          inventory: {
            Sunflower: new Decimal(60),
          },
          delivery: {
            ...TEST_FARM.delivery,
            fulfilledCount: 3,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: FIRST_DAY_OF_SEASON,
                from: "pumpkin' pete",
                items: {
                  Sunflower: 50,
                },
                reward: {},
              },
            ],
          },
          bumpkin: INITIAL_BUMPKIN,
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
        createdAt: FIRST_DAY_OF_SEASON,
      }),
    ).toThrow("Ticket tasks are frozen");
  });

  it("completes coin and sfl deliveries when tasks are frozen", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: FIRST_DAY_OF_SEASON,
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { sfl: 10 },
            },
          ],
        },
        bumpkin: INITIAL_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: FIRST_DAY_OF_SEASON,
    });

    expect(state.balance).toEqual(new Decimal(10));
    expect(state.inventory.Sunflower).toEqual(new Decimal(10));
  });

  it("provides the correct amount of tickets for deliveries", () => {
    const seasonNPCs = QUEST_NPC_NAMES;

    seasonNPCs.forEach((name) => {
      const createdAt = new Date("2024-05-10T16:00:00Z").getTime();
      const state = deliverOrder({
        state: {
          ...TEST_FARM,
          inventory: {
            Sunflower: new Decimal(60),
          },
          delivery: {
            ...TEST_FARM.delivery,
            fulfilledCount: 3,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
                from: name,
                items: {
                  Sunflower: 50,
                },
                reward: {},
              },
            ],
          },
          bumpkin: INITIAL_BUMPKIN,
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
        createdAt,
      });

      expect(state.inventory[getChapterTicket(createdAt)]).toEqual(
        new Decimal(TICKET_REWARDS[name as QuestNPCName]),
      );
    });
  });

  it("provides normal tickets for non banner holder", () => {
    const createdAt = new Date("2024-05-10T16:00:00Z").getTime();
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: INITIAL_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt,
    });

    expect(state.inventory[getChapterTicket(createdAt)]).toEqual(
      new Decimal(1),
    );
  });

  it("provides +2 tickets for Lifetime Farmer banner holder", () => {
    const createdAt = new Date("2024-05-10T16:00:00Z").getTime();
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
          "Lifetime Farmer Banner": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: INITIAL_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt,
    });

    expect(state.inventory[getChapterTicket(createdAt)]).toEqual(
      new Decimal(3),
    );
  });

  it("provides +1 tickets when Cowboy Hat is worn at Bull Run Season", () => {
    const mockDate = new Date(2024, 11, 11);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2024-11-04T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Cowboy Hat",
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(2),
    );
  });

  it("provides +1 tickets when Cowboy Shirt is worn at Bull Run Season", () => {
    const mockDate = new Date(2024, 11, 11);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2024-11-04T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            shirt: "Cowboy Shirt",
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(2),
    );
  });

  it("provides +1 tickets when Cowboy Trouser is worn at Bull Run Season", () => {
    const mockDate = new Date(2024, 11, 11);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2024-11-04T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            pants: "Cowboy Trouser",
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(2),
    );
  });

  it("stacks Cowboy Set boost at Bull Run Season", () => {
    const mockDate = new Date(2024, 11, 11);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2024-11-04T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Cowboy Hat",
            shirt: "Cowboy Shirt",
            pants: "Cowboy Trouser",
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(4),
    );
  });

  it("does not provide +1 tickets when Cowboy Hat is worn outside Bull Run Season", () => {
    const mockDate = new Date("2024-10-30T15:00:00Z");
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2024-10-29T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hat: "Cowboy Hat",
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(1),
    );
  });

  it("provides +1 tickets when Acorn Hat is worn at Winds of Change Chapter", () => {
    const mockDate = new Date(2025, 2, 5);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2025-02-04T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          equipped: {
            ...TEST_BUMPKIN.equipped,
            hat: "Acorn Hat",
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(2),
    );
  });

  it("provides +1 tickets when Igloo is placed at Winds of Change Chapter", () => {
    const mockDate = new Date(2025, 2, 5);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        collectibles: {
          Igloo: [
            {
              id: "123",
              coordinates: { x: -1, y: -1 },
              createdAt: Date.now() - 100,
              readyAt: Date.now() - 100,
            },
          ],
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2025-02-04T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          equipped: {
            ...TEST_BUMPKIN.equipped,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(2),
    );
  });

  it("provides +1 tickets when Hammock is placed at Winds of Change Chapter", () => {
    const mockDate = new Date(2025, 2, 5);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        collectibles: {
          Hammock: [
            {
              id: "123",
              coordinates: { x: -1, y: -1 },
              createdAt: Date.now() - 100,
              readyAt: Date.now() - 100,
            },
          ],
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2025-02-04T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          equipped: {
            ...TEST_BUMPKIN.equipped,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(2),
    );
  });

  it("stacks Timeshard boost collectibles and wearables", () => {
    const mockDate = new Date(2025, 2, 5);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        collectibles: {
          Hammock: [
            {
              id: "123",
              coordinates: { x: -1, y: -1 },
              createdAt: Date.now() - 100,
              readyAt: Date.now() - 100,
            },
          ],
          Igloo: [
            {
              id: "123",
              coordinates: { x: -1, y: -1 },
              createdAt: Date.now() - 100,
              readyAt: Date.now() - 100,
            },
          ],
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2025-02-04T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          equipped: {
            ...TEST_BUMPKIN.equipped,
            hat: "Acorn Hat",
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(4),
    );
  });
  it("does not provides +1 tickets when Hammock is placed outside the WoC Chapter", () => {
    const mockDate = new Date(2025, 0, 5);
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        inventory: {
          Sunflower: new Decimal(60),
        },
        collectibles: {
          Hammock: [
            {
              id: "123",
              coordinates: { x: -1, y: -1 },
              createdAt: Date.now() - 100,
              readyAt: Date.now() - 100,
            },
          ],
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: mockDate.getTime(),
              readyAt: new Date("2025-01-03T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          equipped: {
            ...TEST_BUMPKIN.equipped,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate.getTime(),
    });

    expect(state.inventory[getChapterTicket(mockDate.getTime())]).toEqual(
      new Decimal(1),
    );
  });

  it("add 30% coins bonus if has Betty's Friend skill on Betty's orders with Coins reward", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Betty's Friend": 1,
          },
        },
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 100 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: new Date("2024-05-10T16:00:00Z").getTime(),
    });

    expect(state.coins).toEqual(130);
  });

  it("add 45% coins bonus if has Betty's Friend skill rank 2 on Betty's orders with Coins reward", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Betty's Friend": 2,
          },
        },
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 100 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: new Date("2024-05-10T16:00:00Z").getTime(),
    });

    expect(state.coins).toEqual(145);
  });

  it("add 60% coins bonus if has Betty's Friend skill rank 3 on Betty's orders with Coins reward", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Betty's Friend": 3,
          },
        },
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 100 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: new Date("2024-05-10T16:00:00Z").getTime(),
    });

    expect(state.coins).toEqual(160);
  });

  // Victoria's Secretary — +50%/+75%/+100% Coins on Victoria deliveries
  // (rank 1 == current +50%).
  it.each([
    [1, 150],
    [2, 175],
    [3, 200],
  ])(
    "scales Victoria's Secretary coin bonus at rank %i",
    (rank, expectedCoins) => {
      const state = deliverOrder({
        state: {
          ...TEST_FARM,
          bumpkin: {
            ...INITIAL_BUMPKIN,
            skills: {
              "Victoria's Secretary": rank,
            },
          },
          inventory: {
            Sunflower: new Decimal(60),
          },
          delivery: {
            ...TEST_FARM.delivery,
            fulfilledCount: 3,
            orders: [
              {
                id: "123",
                createdAt: 0,
                readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
                from: "victoria",
                items: {
                  Sunflower: 50,
                },
                reward: { coins: 100 },
              },
            ],
          },
        },
        action: {
          id: "123",
          type: "order.delivered",
        },
        createdAt: new Date("2024-05-10T16:00:00Z").getTime(),
      });

      expect(state.coins).toEqual(expectedCoins);
    },
  );

  it("add 20% coins bonus if has Forge-Ward Profits skill on Blacksmith's orders with Coins reward", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Forge-Ward Profits": 1,
          },
        },
        inventory: {
          Wood: new Decimal(50),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
              from: "blacksmith",
              items: {
                Wood: 50,
              },
              reward: { coins: 100 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: new Date("2024-05-10T16:00:00Z").getTime(),
    });

    expect(state.coins).toEqual(120);
  });

  const blacksmithCoinsWithForgeWard = (rank: number) => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: { "Forge-Ward Profits": rank },
        },
        inventory: { Wood: new Decimal(50) },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
              from: "blacksmith",
              items: { Wood: 50 },
              reward: { coins: 100 },
            },
          ],
        },
      },
      action: { id: "123", type: "order.delivered" },
      createdAt: new Date("2024-05-10T16:00:00Z").getTime(),
    });
    return state.coins;
  };

  it("adds 30% coins bonus with Forge-Ward Profits at rank 2", () => {
    expect(blacksmithCoinsWithForgeWard(2)).toEqual(130);
  });

  it("adds 40% coins bonus with Forge-Ward Profits at rank 3", () => {
    expect(blacksmithCoinsWithForgeWard(3)).toEqual(140);
  });

  it("does not add 30% coins bonus if has Betty's Friend skill on non Betty's orders with Coins reward", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Betty's Friend": 1,
          },
        },
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...TEST_FARM.delivery,
          fulfilledCount: 3,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date("2023-10-31T15:00:00Z").getTime(),
              from: "pumpkin' pete",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 100 },
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: new Date("2024-05-10T16:00:00Z").getTime(),
    });

    expect(state.coins).toEqual(100);
  });

  it("gives 50% more Coins profit on completed fruit deliveries if player has Fruity Profit skill", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          Orange: new Decimal(5),
          Grape: new Decimal(2),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "tango",
              items: {
                Orange: 5,
                Grape: 2,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Fruity Profit": 1,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(480);
  });

  it("gives 75% more Coins on fruit deliveries with Fruity Profit skill at rank 2", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          Orange: new Decimal(5),
          Grape: new Decimal(2),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "tango",
              items: {
                Orange: 5,
                Grape: 2,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Fruity Profit": 2,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(560);
  });

  it("gives 100% more Coins on fruit deliveries with Fruity Profit skill at rank 3", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          Orange: new Decimal(5),
          Grape: new Decimal(2),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "tango",
              items: {
                Orange: 5,
                Grape: 2,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Fruity Profit": 3,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(640);
  });

  it("does not give Fruity Profit bonus if item is not fruit", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          "Sunflower Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                "Sunflower Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Fruity Profit": 1,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(320);
  });

  it("gives a +50% coins bonus on completed orders from Corale if player has Fishy Fortune skill", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          "Sunflower Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "corale",
              items: {
                "Sunflower Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Fishy Fortune": 1,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(640);
  });

  it("scales Fishy Fortune with rank (+150% coins at rank 3)", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          "Sunflower Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "corale",
              items: {
                "Sunflower Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Fishy Fortune": 3,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(800);
  });

  it("gives 10% more revenue on completed food orders with Nom Nom skill", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          "Sunflower Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                "Sunflower Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Nom Nom": 1,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(352);
  });
  it("gives 50% more revenue on completed food orders with Nom Nom rank 3", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          "Sunflower Cake": new Decimal(1),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                "Sunflower Cake": 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
          skills: {
            "Nom Nom": 3,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    // 320 x 1.5 (rank 3 = +50%)
    expect(state.coins).toEqual(480);
  });
  it("does not give 10% more revenue on completed fish orders with Nom Nom skill", () => {
    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        coins: 0,
        inventory: {
          Anchovy: new Decimal(1),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "betty",
              items: {
                Anchovy: 1,
              },
              reward: { coins: 320 },
            },
          ],
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          skills: {
            "Nom Nom": 1,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.coins).toEqual(320);
  });

  it("gives 100% more Coins profit on completed deliveries if double delivery is active", () => {
    // The calendar's Double Delivery: before Weather is on for everyone (Mon
    // 7 Dec 2026), which takes it from the forecast instead.
    jest.useFakeTimers({ now: BEFORE_WEATHER });
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          Orange: new Decimal(5),
          Grape: new Decimal(2),
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date().getTime(),
              from: "tango",
              items: {
                Orange: 5,
                Grape: 2,
              },
              reward: { coins: 320 },
            },
          ],
        },
        calendar: {
          dates: [
            {
              name: "doubleDelivery",
              date: new Date().toISOString().substring(0, 10),
            },
          ],
          doubleDelivery: {
            triggeredAt: new Date().getTime(),
            startedAt: new Date().getTime(),
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: new Date().getTime(),
    });

    expect(state.coins).toEqual(640);
  });

  it("gives 100% more SFL profit on completed deliveries if double delivery is active", () => {
    // The calendar's Double Delivery: before Weather is on for everyone (Mon
    // 7 Dec 2026), which takes it from the forecast instead.
    jest.useFakeTimers({ now: BEFORE_WEATHER });
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {
          Orange: new Decimal(5),
          Grape: new Decimal(2),
        },
        vip: {
          bundles: [],
          expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 365,
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: new Date().getTime(),
              from: "guria",
              items: {
                Orange: 5,
                Grape: 2,
              },
              reward: { sfl: 1 },
            },
          ],
        },
        calendar: {
          dates: [
            {
              name: "doubleDelivery",
              date: new Date().toISOString().substring(0, 10),
            },
          ],
          doubleDelivery: {
            triggeredAt: new Date().getTime(),
            startedAt: new Date().getTime(),
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: new Date().getTime(),
    });

    expect(state.balance).toEqual(new Decimal(2));
  });

  it("gives 100% more seasonal ticket on completed deliveries if double delivery is active", () => {
    // The calendar's Double Delivery: before Weather is on for everyone (Mon
    // 7 Dec 2026), which takes it from the forecast instead.
    jest.useFakeTimers({ now: BEFORE_WEATHER });
    const now = new Date().getTime();
    if (getBumpkinHoliday({ now }).holiday) {
      return;
    }

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        coins: 6400,
        inventory: {
          "Amber Fossil": new Decimal(0),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: now,
              from: "tywin",
              items: { coins: 6400 },
              reward: {},
            },
          ],
        },
        calendar: {
          dates: [
            {
              name: "doubleDelivery",
              date: new Date(now).toISOString().substring(0, 10),
            },
          ],
          doubleDelivery: {
            triggeredAt: now,
            startedAt: now,
          },
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: now,
    });

    expect(state.inventory[getChapterTicket(now)]).toEqual(
      new Decimal(TICKET_REWARDS.tywin * 2),
    );
  });

  it("returns 0 tickets for coin NPC (no tickets from coin deliveries)", () => {
    const now = new Date("2026-02-20T00:00:01Z").getTime();
    const game = {
      ...INITIAL_FARM,
      npcs: {},
      calendar: { dates: [] },
    };

    expect(
      generateDeliveryTickets({
        game,
        npc: "betty",
        now,
      }).amount,
    ).toEqual(0);
  });

  it("surfaces boostsUsed entries for each contributing source", () => {
    // Bull Run chapter (Cowboy Hat is a chapter ticket boost item).
    // Fake timers are required: `getActiveCalendarEvent` reads the real
    // clock to gate the Double Delivery window. Restore real timers in
    // the finally so this test does not leak state into later tests.
    const mockDate = new Date("2024-11-25T00:00:01Z");
    const now = mockDate.getTime();
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);

    try {
      const game: GameState = {
        ...INITIAL_FARM,
        inventory: {
          ...INITIAL_FARM.inventory,
          "Lifetime Farmer Banner": new Decimal(1),
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          equipped: {
            ...TEST_BUMPKIN.equipped,
            hat: "Cowboy Hat",
          },
        },
        npcs: {},
        calendar: {
          dates: [
            {
              name: "doubleDelivery",
              date: new Date(now).toISOString().substring(0, 10),
            },
          ],
          doubleDelivery: {
            triggeredAt: now,
            startedAt: now,
          },
        },
      };

      const { amount, boostsUsed } = generateDeliveryTickets({
        game,
        npc: "pumpkin' pete",
        now,
      });

      // base 1 + VIP 2 + Cowboy Hat 1 = 4, then doubleDelivery * 2 = 8.
      expect(amount).toEqual(8);
      expect(boostsUsed).toEqual(
        expect.arrayContaining([
          { name: "VIP Access", value: "+2" },
          { name: "Cowboy Hat", value: "+1" },
          { name: "Double Delivery", value: "x2" },
        ]),
      );
      expect(boostsUsed).toHaveLength(3);
    } finally {
      jest.useRealTimers();
    }
  });

  it("returns empty boostsUsed for a coin NPC", () => {
    const now = new Date("2026-02-20T00:00:01Z").getTime();
    const game: GameState = {
      ...INITIAL_FARM,
      npcs: {},
      calendar: { dates: [] },
    };

    const { amount, boostsUsed } = generateDeliveryTickets({
      game,
      npc: "betty",
      now,
    });

    expect(amount).toEqual(0);
    expect(boostsUsed).toEqual([]);
  });

  it("returns 0 tickets for coin NPC even when double delivery is active", () => {
    const now = new Date("2026-02-20T00:00:01Z").getTime();
    const game: GameState = {
      ...INITIAL_FARM,
      npcs: {},
      calendar: {
        dates: [
          {
            name: "doubleDelivery",
            date: new Date(now).toISOString().substring(0, 10),
          },
        ],
        doubleDelivery: {
          triggeredAt: now,
          startedAt: now,
        },
      },
    };

    const { amount: tickets } = generateDeliveryTickets({
      game,
      npc: "betty",
      now,
    });

    expect(tickets).toEqual(0);
  });

  it("does not award chapter points for coin deliveries when TICKETS_FROM_COIN_NPC flag is inactive", () => {
    // Use a date before TICKETS_FROM_COIN_NPC flag (2026-02-23)
    const now = new Date("2026-02-20T00:00:01Z").getTime();
    const chapter = getCurrentChapter(now);

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        coins: 0,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: now,
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 1000 },
            },
          ],
        },
        bumpkin: TEST_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: now + 5000,
    });

    expect(state.farmActivity[`${chapter} Points Earned`]).toBeUndefined();
  });

  it("awards flat 10 chapter points for coin deliveries when TICKETS_FROM_COIN_NPC flag is active", () => {
    // Use a date after TICKETS_FROM_COIN_NPC flag (2026-02-24) so points are tracked
    const now = new Date("2026-02-24T00:00:01Z").getTime();
    const chapter = getCurrentChapter(now);

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        coins: 0,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: now,
              readyAt: now,
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 1000 },
            },
          ],
        },
        bumpkin: TEST_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: now + 5000,
    });

    expect(state.farmActivity[`${chapter} Points Earned`]).toEqual(10);
  });

  it("does not award coinDelivery chapter points for ticket NPC order even when reward.coins and flag are set", () => {
    const now = new Date("2026-02-24T00:00:01Z").getTime();
    const chapter = getCurrentChapter(now);
    const cornwellTickets = TICKET_REWARDS.cornwell;
    const expectedDeliveryPointsOnly = getChapterTaskPoints({
      task: "delivery",
      points: cornwellTickets,
    });

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        coins: 0,
        inventory: {
          Corn: new Decimal(200),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: now,
              from: "cornwell",
              items: {
                Corn: 160,
              },
              reward: { coins: 1000 },
            },
          ],
        },
        bumpkin: TEST_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: now + 5000,
    });

    expect(state.farmActivity[`${chapter} Points Earned`]).toEqual(
      expectedDeliveryPointsOnly,
    );
  });

  it("does not award coinDelivery chapter points during holiday freeze even when flag is active", () => {
    // Use real holiday 2026-02-02; order created on holiday so no points (uses order.createdAt)
    flags.hasTimeBasedFeatureAccess.mockReturnValue(true);
    const now = new Date("2026-02-02T00:00:00.000Z").getTime();
    const chapter = getCurrentChapter(now);

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        coins: 0,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: now,
              readyAt: now,
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 1000 },
            },
          ],
        },
        bumpkin: TEST_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: now + 5000,
    });

    expect(state.farmActivity[`${chapter} Points Earned`]).toBeUndefined();
  });

  it("does not award coinDelivery chapter points when order was created on holiday but delivered on non-holiday", () => {
    // Order created 2026-02-02 (holiday); delivered 2026-02-24 (non-holiday, flag active)
    // Uses order.createdAt for holiday check, so order created on holiday = no points
    const orderCreatedAt = new Date("2026-02-02T12:00:00.000Z").getTime();
    const deliveryCreatedAt = new Date("2026-02-24T12:00:00.000Z").getTime();
    const chapter = getCurrentChapter(deliveryCreatedAt);

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        coins: 0,
        inventory: {
          Sunflower: new Decimal(60),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: orderCreatedAt,
              readyAt: orderCreatedAt,
              from: "betty",
              items: {
                Sunflower: 50,
              },
              reward: { coins: 1000 },
            },
          ],
        },
        bumpkin: TEST_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: deliveryCreatedAt,
    });

    expect(state.farmActivity[`${chapter} Points Earned`]).toBeUndefined();
  });

  it("does not award chapter points for flower deliveries when TICKETS_FROM_FLOWER_NPC flag is inactive", () => {
    // Use a date before TICKETS_FROM_FLOWER_NPC flag (2026-05-11)
    const now = new Date("2026-05-09T00:00:01Z").getTime();
    const chapter = getCurrentChapter(now);

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        balance: new Decimal(0),
        inventory: {
          "Mashed Potato": new Decimal(20),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: now,
              readyAt: now,
              from: "grimbly",
              items: { "Mashed Potato": 12 },
              reward: { sfl: 1 },
            },
          ],
        },
        bumpkin: TEST_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: now + 5000,
    });

    expect(state.farmActivity[`${chapter} Points Earned`]).toBeUndefined();
  });

  it("awards flat 10 chapter points for flower deliveries when TICKETS_FROM_FLOWER_NPC flag is active", () => {
    // Use a date after TICKETS_FROM_FLOWER_NPC flag (2026-05-11) so points are tracked
    const now = new Date("2026-05-12T00:00:01Z").getTime();
    const chapter = getCurrentChapter(now);

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        balance: new Decimal(0),
        inventory: {
          "Mashed Potato": new Decimal(20),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: now,
              readyAt: now,
              from: "grimbly",
              items: { "Mashed Potato": 12 },
              reward: { sfl: 1 },
            },
          ],
        },
        bumpkin: TEST_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: now + 5000,
    });

    expect(state.farmActivity[`${chapter} Points Earned`]).toEqual(10);
  });

  it("does not award flowerDelivery chapter points when order was created on holiday", () => {
    // Order createdAt 2026-05-04 falls in Salt Awakening's computed bumpkin
    // holiday window (2026-05-04 → 2026-05-11 exclusive); deliver after the
    // freeze ends so the flag is also active.
    const orderCreatedAt = new Date("2026-05-04T12:00:00.000Z").getTime();
    const deliveryCreatedAt = new Date("2026-05-12T12:00:00.000Z").getTime();
    const chapter = getCurrentChapter(deliveryCreatedAt);

    const state = deliverOrder({
      state: {
        ...INITIAL_FARM,
        balance: new Decimal(0),
        inventory: {
          "Mashed Potato": new Decimal(20),
        },
        delivery: {
          ...INITIAL_FARM.delivery,
          fulfilledCount: 0,
          orders: [
            {
              id: "123",
              createdAt: orderCreatedAt,
              readyAt: orderCreatedAt,
              from: "grimbly",
              items: { "Mashed Potato": 12 },
              reward: { sfl: 1 },
            },
          ],
        },
        bumpkin: TEST_BUMPKIN,
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: deliveryCreatedAt,
    });

    expect(state.farmActivity[`${chapter} Points Earned`]).toBeUndefined();
  });

  it("can deliver items from the wardrobe", () => {
    const mockDate = new Date("2024-05-10").getTime();
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 6400,
        bumpkin: {
          ...INITIAL_BUMPKIN,
          equipped: {
            ...INITIAL_BUMPKIN.equipped,
            hair: "Explorer Hair",
          },
        },
        wardrobe: {
          "Basic Hair": 1,
        },
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: mockDate,
              from: "cornwell",
              items: { "Basic Hair": 1 },
              reward: {},
            },
          ],
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
      createdAt: mockDate,
    });

    expect(state.wardrobe["Basic Hair"]).toEqual(0);
    expect(state.inventory[getChapterTicket(mockDate)]).toEqual(
      new Decimal(TICKET_REWARDS.cornwell),
    );
  });

  it("tracks the bumpkin activity", () => {
    const state = deliverOrder({
      state: {
        ...TEST_FARM,
        coins: 9600,
        delivery: {
          ...TEST_FARM.delivery,
          orders: [
            {
              id: "123",
              createdAt: 0,
              readyAt: Date.now(),
              from: "tywin",
              items: {
                coins: 9600,
              },
              reward: {},
            },
          ],
        },
        bumpkin: {
          ...INITIAL_BUMPKIN,
        },
      },
      action: {
        id: "123",
        type: "order.delivered",
      },
    });

    expect(state.farmActivity["Coins Spent"]).toBe(9600);
  });
});
