import { describe, expect, it } from "vite-plus/test";
import { TEST_FARM } from "features/game/lib/constants";
import { submitMinigameScore } from "./submitMinigameScore";
import { claimMinigamePrize } from "./claimMinigamePrize";

describe("minigame.scoreSubmitted", () => {
  it("requires minigame exists", () => {
    expect(() =>
      submitMinigameScore({
        state: TEST_FARM,
        action: {
          id: "not-a-game" as any,
          score: 10,
          type: "minigame.scoreSubmitted",
        },
      }),
    ).toThrow("not-a-game is not a valid minigame");
  });

  it("updates the first score", () => {
    const date = new Date("2024-05-04T00:00:00Z");
    const state = submitMinigameScore({
      state: {
        ...TEST_FARM,
        minigames: {
          prizes: {},
          games: {},
        },
      },
      action: {
        id: "chicken-rescue",
        score: 10,
        type: "minigame.scoreSubmitted",
      },
      createdAt: date.getTime(),
    });

    expect(state.minigames.games["chicken-rescue"]).toEqual({
      highscore: 10,
      history: {
        [date.toISOString().substring(0, 10)]: {
          highscore: 10,
          attempts: 0,
        },
      },
    });
  });

  it("updates a highscore", () => {
    const date = new Date("2024-05-04T00:00:00Z");
    const state = submitMinigameScore({
      state: {
        ...TEST_FARM,
        minigames: {
          prizes: {},
          games: {
            "chicken-rescue": {
              highscore: 10,
              history: {
                [date.toISOString().substring(0, 10)]: {
                  highscore: 10,
                  attempts: 2,
                },
              },
            },
          },
        },
      },
      action: {
        id: "chicken-rescue",
        score: 15,
        type: "minigame.scoreSubmitted",
      },
      createdAt: date.getTime(),
    });

    expect(state.minigames.games["chicken-rescue"]).toEqual({
      highscore: 15,
      history: {
        [date.toISOString().substring(0, 10)]: {
          highscore: 15,
          attempts: 2,
        },
      },
    });
  });

  it("does not update a highscore", () => {
    const date = new Date("2024-05-04T00:00:00Z");
    const state = submitMinigameScore({
      state: {
        ...TEST_FARM,
        minigames: {
          prizes: {},
          games: {
            "chicken-rescue": {
              highscore: 10,
              history: {
                [date.toISOString().substring(0, 10)]: {
                  highscore: 10,
                  attempts: 2,
                },
              },
            },
          },
        },
      },
      action: {
        id: "chicken-rescue",
        score: 5,
        type: "minigame.scoreSubmitted",
      },
      createdAt: date.getTime(),
    });

    expect(state.minigames.games["chicken-rescue"]).toEqual({
      highscore: 10,
      history: {
        [date.toISOString().substring(0, 10)]: {
          highscore: 10,
          attempts: 2,
        },
      },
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
      ],
    };

    it("records the latest run's score, even below today's best", () => {
      const state = submitMinigameScore({
        state: {
          ...TEST_FARM,
          minigames: {
            prizes: { "halloween-2026-game-2": prize },
            games: {
              "halloween-2026-game-2": {
                highscore: 9000,
                history: { [dateKey]: { highscore: 9000, attempts: 2 } },
              },
            },
          },
        },
        action: {
          id: "halloween-2026-game-2",
          score: 3000,
          type: "minigame.scoreSubmitted",
        },
        createdAt: date.getTime(),
      });

      const history =
        state.minigames.games["halloween-2026-game-2"]!.history[dateKey];
      expect(history.lastScore).toEqual(3000);
      expect(history.highscore).toEqual(9000);
    });

    it("does not record a run score for minigames without tiers", () => {
      const state = submitMinigameScore({
        state: { ...TEST_FARM, minigames: { prizes: {}, games: {} } },
        action: {
          id: "chicken-rescue",
          score: 30,
          type: "minigame.scoreSubmitted",
        },
        createdAt: date.getTime(),
      });

      expect(
        state.minigames.games["chicken-rescue"]!.history[dateKey].lastScore,
      ).toBeUndefined();
    });
  });

  describe("ranked runs", () => {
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
      tiers: [
        { score: 45, items: { "Holiday Token 2026": 50 } },
        { score: 90, items: { "Holiday Token 2026": 100 } },
      ],
    };

    // A ranked run of 60 today, already claimed
    const farm = {
      ...TEST_FARM,
      minigames: {
        prizes: { "christmas-2026": prize },
        games: {
          "christmas-2026": {
            highscore: 60,
            history: {
              [dateKey]: {
                attempts: 2,
                highscore: 60,
                lastScore: 60,
                prizeClaimedAt: createdAt - 500,
              },
            },
          },
        },
      },
    };

    const submit = (score: number, ranked?: boolean) =>
      submitMinigameScore({
        state: farm,
        action: {
          id: "christmas-2026",
          score,
          ranked,
          type: "minigame.scoreSubmitted",
        },
        createdAt,
      });

    it("does not count a free-play score for the highscore", () => {
      const state = submit(300, false);

      const game = state.minigames.games["christmas-2026"]!;
      expect(game.highscore).toEqual(60);
      expect(game.history[dateKey].highscore).toEqual(60);
    });

    it("pays out on a free-play run", () => {
      const state = submit(135, false);

      const history = state.minigames.games["christmas-2026"]!.history[dateKey];
      expect(history.lastScore).toEqual(135);
      expect(history.prizeClaimedAt).toBeUndefined();
    });

    it("lets a free-play run be claimed when it is the first run today", () => {
      const state = submitMinigameScore({
        state: { ...farm, minigames: { ...farm.minigames, games: {} } },
        action: {
          id: "christmas-2026",
          score: 95,
          ranked: false,
          type: "minigame.scoreSubmitted",
        },
        createdAt,
      });

      const game = state.minigames.games["christmas-2026"]!;
      expect(game.highscore).toEqual(0);
      expect(game.history[dateKey].highscore).toEqual(0);

      const claimed = claimMinigamePrize({
        state,
        action: { id: "christmas-2026", type: "minigame.prizeClaimed" },
        createdAt,
      });

      // 95 reaches the 90 tier: 100 tokens
      expect(claimed.inventory["Holiday Token 2026"]?.toNumber()).toEqual(100);
    });

    it("counts a ranked score", () => {
      const state = submit(300, true);

      const history = state.minigames.games["christmas-2026"]!.history[dateKey];
      expect(history.highscore).toEqual(300);
      expect(history.lastScore).toEqual(300);
      expect(history.prizeClaimedAt).toBeUndefined();
    });

    it("counts a score sent without ranked", () => {
      const state = submit(300);

      const history = state.minigames.games["christmas-2026"]!.history[dateKey];
      expect(history.highscore).toEqual(300);
      expect(history.lastScore).toEqual(300);
    });
  });
});
