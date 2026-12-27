import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { TEST_FARM } from "features/game/lib/constants";
import { claimMinigamePrize } from "./claimMinigamePrize";
import { submitMinigameScore } from "./submitMinigameScore";
import type { GameState } from "features/game/types/game";
import Decimal from "decimal.js-light";

describe("minigame.prizeClaimed", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-05-01"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("requires minigame exists", () => {
    expect(() =>
      claimMinigamePrize({
        state: TEST_FARM,
        action: {
          id: "not-a-game" as any,
          type: "minigame.prizeClaimed",
        },
      }),
    ).toThrow("not-a-game is not a valid minigame");
  });

  it("requires a prize exists", () => {
    expect(() =>
      claimMinigamePrize({
        state: TEST_FARM,
        action: {
          id: "chicken-rescue",
          type: "minigame.prizeClaimed",
        },
      }),
    ).toThrow("No prize found for chicken-rescue");
  });

  it("requires the prize is within the timeframe", () => {
    expect(() =>
      claimMinigamePrize({
        state: {
          ...TEST_FARM,
          minigames: {
            games: {},
            prizes: {
              "chicken-rescue": {
                coins: 100,
                startAt: Date.now() + 100,
                endAt: Date.now() + 1000,
                score: 10,
                items: {},
                wearables: {},
              },
            },
          },
        },
        action: {
          id: "chicken-rescue",
          type: "minigame.prizeClaimed",
        },
      }),
    ).toThrow("Prize is no longer available");
  });

  it("requires a player has played the minigame", () => {
    expect(() =>
      claimMinigamePrize({
        state: {
          ...TEST_FARM,
          minigames: {
            games: {},
            prizes: {
              "chicken-rescue": {
                coins: 100,
                startAt: Date.now() - 100,
                endAt: Date.now() + 1000,

                score: 10,
                items: {},
                wearables: {},
              },
            },
          },
        },
        action: {
          id: "chicken-rescue",
          type: "minigame.prizeClaimed",
        },
      }),
    ).toThrow("No history found for chicken-rescue");
  });

  it("requires a user has reached the required score", () => {
    const date = new Date("2024-05-05T00:00:00");
    expect(() =>
      claimMinigamePrize({
        state: {
          ...TEST_FARM,
          minigames: {
            games: {
              "chicken-rescue": {
                highscore: 10,
                history: {
                  [date.toISOString().substring(0, 10)]: {
                    attempts: 2,
                    highscore: 10,
                  },
                },
              },
            },
            prizes: {
              "chicken-rescue": {
                coins: 100,
                startAt: date.getTime() - 100,
                endAt: date.getTime() + 1000,
                items: {},
                wearables: {},
                score: 20,
              },
            },
          },
        },
        action: {
          id: "chicken-rescue",
          type: "minigame.prizeClaimed",
        },
        createdAt: date.getTime(),
      }),
    ).toThrow("Score 10 is less than 20");
  });

  it("requires a prize is not already claimed", () => {
    const date = new Date("2024-05-05T00:00:00");
    expect(() =>
      claimMinigamePrize({
        state: {
          ...TEST_FARM,
          minigames: {
            games: {
              "chicken-rescue": {
                highscore: 30,
                history: {
                  [date.toISOString().substring(0, 10)]: {
                    prizeClaimedAt: date.getTime(),
                    attempts: 2,
                    highscore: 30,
                  },
                },
              },
            },
            prizes: {
              "chicken-rescue": {
                coins: 100,
                startAt: date.getTime() - 100,
                endAt: date.getTime() + 1000,
                items: {},
                wearables: {},
                score: 20,
              },
            },
          },
        },
        action: {
          id: "chicken-rescue",
          type: "minigame.prizeClaimed",
        },
        createdAt: date.getTime(),
      }),
    ).toThrow("Already claimed chicken-rescue prize");
  });

  it("claims an item prize", () => {
    const date = new Date("2024-05-05T00:00:00");
    const state = claimMinigamePrize({
      state: {
        ...TEST_FARM,
        inventory: {
          Mark: new Decimal(10),
        },
        faction: {
          name: "bumpkins",
          pledgedAt: 10002000,
          points: 0,
          history: {},
        },
        minigames: {
          games: {
            "chicken-rescue": {
              highscore: 30,
              history: {
                [date.toISOString().substring(0, 10)]: {
                  attempts: 2,
                  highscore: 30,
                },
              },
            },
          },
          prizes: {
            "chicken-rescue": {
              coins: 100,
              startAt: date.getTime() - 100,
              endAt: date.getTime() + 1000,
              items: {
                Mark: 20,
              },
              wearables: {},
              score: 20,
            },
          },
        },
      },
      action: {
        id: "chicken-rescue",
        type: "minigame.prizeClaimed",
      },
      createdAt: date.getTime(),
    });

    expect(state.coins).toEqual(100);
    expect(state.inventory["Mark"]?.toNumber()).toEqual(30);

    expect(
      state.minigames.games["chicken-rescue"]?.history?.[
        date.toISOString().substring(0, 10)
      ].prizeClaimedAt,
    ).toEqual(date.getTime());
  });

  it("claims a coin prize", () => {
    const date = new Date("2024-05-05T00:00:00");
    const state = claimMinigamePrize({
      state: {
        ...TEST_FARM,
        inventory: {
          Mark: new Decimal(10),
        },
        minigames: {
          games: {
            "chicken-rescue": {
              highscore: 30,
              history: {
                [date.toISOString().substring(0, 10)]: {
                  attempts: 2,
                  highscore: 30,
                },
              },
            },
          },
          prizes: {
            "chicken-rescue": {
              coins: 100,
              startAt: date.getTime() - 100,
              endAt: date.getTime() + 1000,
              items: {},
              wearables: {},
              score: 20,
            },
          },
        },
      },
      action: {
        id: "chicken-rescue",
        type: "minigame.prizeClaimed",
      },
      createdAt: date.getTime(),
    });

    expect(state.coins).toEqual(100);

    expect(
      state.minigames.games["chicken-rescue"]?.history?.[
        date.toISOString().substring(0, 10)
      ].prizeClaimedAt,
    ).toEqual(date.getTime());
  });

  it("claims a wearable prize", () => {
    const date = new Date("2024-05-05T00:00:00");
    const state = claimMinigamePrize({
      state: {
        ...TEST_FARM,
        inventory: {
          Mark: new Decimal(10),
        },
        wardrobe: {
          "Red Farmer Shirt": 2,
          "Blue Farmer Shirt": 1,
        },
        minigames: {
          games: {
            "chicken-rescue": {
              highscore: 30,
              history: {
                [date.toISOString().substring(0, 10)]: {
                  attempts: 2,
                  highscore: 30,
                },
              },
            },
          },
          prizes: {
            "chicken-rescue": {
              coins: 0,
              startAt: date.getTime() - 100,
              endAt: date.getTime() + 1000,
              items: {},
              wearables: {
                "Red Farmer Shirt": 1,
              },
              score: 20,
            },
          },
        },
      },
      action: {
        id: "chicken-rescue",
        type: "minigame.prizeClaimed",
      },
      createdAt: date.getTime(),
    });

    expect(state.wardrobe).toEqual({
      "Red Farmer Shirt": 3,
      "Blue Farmer Shirt": 1,
    });

    expect(
      state.minigames.games["chicken-rescue"]?.history?.[
        date.toISOString().substring(0, 10)
      ].prizeClaimedAt,
    ).toEqual(date.getTime());
  });

  it("increases weekly kingdom score", () => {
    const date = new Date("2024-07-05T00:00:00");

    const state = claimMinigamePrize({
      state: {
        ...TEST_FARM,
        inventory: {
          Mark: new Decimal(10),
        },
        faction: {
          name: "bumpkins",
          pledgedAt: 10002000,
          points: 0,
          history: {},
        },
        minigames: {
          games: {
            "chicken-rescue": {
              highscore: 30,
              history: {
                [date.toISOString().substring(0, 10)]: {
                  attempts: 2,
                  highscore: 30,
                },
              },
            },
          },
          prizes: {
            "chicken-rescue": {
              coins: 100,
              startAt: date.getTime() - 100,
              endAt: date.getTime() + 1000,
              items: {
                Mark: 20,
              },
              wearables: {},
              score: 20,
            },
          },
        },
      },
      action: {
        id: "chicken-rescue",
        type: "minigame.prizeClaimed",
      },
      createdAt: date.getTime(),
    });

    expect(state.faction?.history["2024-07-01"]).toEqual({
      score: 20,
      petXP: 0,
    });
  });

  describe("tiered prizes", () => {
    const date = new Date("2026-10-27T12:00:00Z");
    const dateKey = date.toISOString().substring(0, 10);
    const prize = {
      coins: 0,
      startAt: date.getTime() - 1000,
      endAt: date.getTime() + 1000,
      items: { "Halloween Token 2026": 50 },
      wearables: {},
      score: 2000,
      tiers: [
        { score: 2000, items: { "Halloween Token 2026": 50 } },
        { score: 5000, items: { "Halloween Token 2026": 100 } },
        { score: 10000, items: { "Halloween Token 2026": 150 } },
        { score: 25000, items: { "Halloween Token 2026": 200 } },
      ],
    };

    const claim = ({
      lastScore,
      highscore = lastScore ?? 0,
    }: {
      lastScore?: number;
      highscore?: number;
    }) =>
      claimMinigamePrize({
        state: {
          ...TEST_FARM,
          inventory: {},
          minigames: {
            games: {
              "halloween-2026-game-2": {
                highscore,
                history: { [dateKey]: { attempts: 1, highscore, lastScore } },
              },
            },
            prizes: { "halloween-2026-game-2": prize },
          },
        },
        action: { id: "halloween-2026-game-2", type: "minigame.prizeClaimed" },
        createdAt: date.getTime(),
      });

    it.each([
      [2000, 50],
      [4999, 50],
      [5000, 100],
      [15000, 150],
      [25000, 200],
      [90000, 200],
    ])("pays the tier a %i run reached (%i tokens)", (lastScore, tokens) => {
      const state = claim({ lastScore });

      expect(state.inventory["Halloween Token 2026"]).toEqual(
        new Decimal(tokens),
      );
    });

    it("refuses a run below the lowest tier", () => {
      expect(() => claim({ lastScore: 1999 })).toThrow(
        "Score 1999 is less than 2000",
      );
    });

    it("pays the latest run, not today's best", () => {
      const state = claim({ lastScore: 4000, highscore: 25000 });

      expect(state.inventory["Halloween Token 2026"]).toEqual(new Decimal(50));
    });

    it("refuses a claim with no recorded run", () => {
      expect(() => claim({ highscore: 25000 })).toThrow(
        "Score 0 is less than 2000",
      );
    });
  });

  describe("christmas-2026", () => {
    const date = new Date("2026-12-22T12:00:00Z");
    const createdAt = date.getTime();
    const dateKey = date.toISOString().substring(0, 10);
    const prize = {
      coins: 0,
      startAt: createdAt - 1000,
      endAt: createdAt + 1000,
      items: { "Holiday Token 2026": 50 },
      wearables: {},
      score: 45,
      // The event's tiers: 45 → 50, 90 → 100, 135 → 150, 180 → 200 tokens
      tiers: [
        { score: 45, items: { "Holiday Token 2026": 50 } },
        { score: 90, items: { "Holiday Token 2026": 100 } },
        { score: 135, items: { "Holiday Token 2026": 150 } },
        { score: 180, items: { "Holiday Token 2026": 200 } },
      ],
    };

    // Already played a 60 run today and claimed its 50 tokens
    const claimedEarlierRun: GameState = {
      ...TEST_FARM,
      inventory: { "Holiday Token 2026": new Decimal(50) },
      minigames: {
        games: {
          "christmas-2026": {
            highscore: 60,
            history: {
              [dateKey]: {
                attempts: 1,
                highscore: 60,
                lastScore: 60,
                prizeClaimedAt: createdAt - 500,
              },
            },
          },
        },
        prizes: { "christmas-2026": prize },
      },
    };

    const run = (state: GameState, score: number) =>
      submitMinigameScore({
        state,
        action: {
          id: "christmas-2026",
          type: "minigame.scoreSubmitted",
          score,
        },
        createdAt,
      });

    const claim = (state: GameState) =>
      claimMinigamePrize({
        state,
        action: { id: "christmas-2026", type: "minigame.prizeClaimed" },
        createdAt,
      });

    const claimAfterRun = (score: number) =>
      claim(run(claimedEarlierRun, score));

    it("pays every run, not only the first one of the day", () => {
      const state = claimAfterRun(110);

      // 50 from the earlier run + 100 for this 110 run (90 tier)
      expect(state.inventory["Holiday Token 2026"]).toEqual(new Decimal(150));
    });

    it("pays the 135 tier for a run of 135", () => {
      const state = claimAfterRun(135);

      // 50 from the earlier run + 150 for this 135 run
      expect(state.inventory["Holiday Token 2026"]).toEqual(new Decimal(200));
    });

    it("pays the top tier for a run of 180 or more", () => {
      const state = claimAfterRun(200);

      // 50 from the earlier run + 200 for this 200 run
      expect(state.inventory["Holiday Token 2026"]).toEqual(new Decimal(250));
    });

    it("pays nothing for a run under 45", () => {
      expect(() => claimAfterRun(44)).toThrow("Score 44 is less than 45");
    });

    it("refuses a claim before a new run", () => {
      expect(() => claim(claimedEarlierRun)).toThrow(
        "Already claimed christmas-2026 prize",
      );
    });

    it("pays a run only once", () => {
      const state = claimAfterRun(110);

      expect(() => claim(state)).toThrow(
        "Already claimed christmas-2026 prize",
      );
    });

    it("pays again after the next run", () => {
      const state = claim(run(claimAfterRun(110), 140));

      // 50 + 100 for the 110 run + 150 for the 140 run
      expect(state.inventory["Holiday Token 2026"]).toEqual(new Decimal(300));
    });
  });
});
