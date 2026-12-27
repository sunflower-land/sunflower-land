import type { GameState } from "features/game/types/game";
import {
  type MinigameName,
  SUPPORTED_MINIGAMES,
} from "features/game/types/minigames";
import { produce } from "immer";

export type SubmitMinigameScoreAction = {
  type: "minigame.scoreSubmitted";
  id: MinigameName;
  score: number;
  // Sent by portals with a free-play mode; false = free play, which doesn't count
  // for the highscore
  ranked?: boolean;
};

type Options = {
  state: Readonly<GameState>;
  action: SubmitMinigameScoreAction;
  createdAt?: number;
};

export function submitMinigameScore({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    if (!SUPPORTED_MINIGAMES.includes(action.id)) {
      throw new Error(`${action.id} is not a valid minigame`);
    }

    if (!Number.isFinite(action.score) || action.score < 0) {
      throw new Error("Invalid score");
    }

    const minigames = (game.minigames ??
      {}) as Required<GameState>["minigames"];

    const minigame = minigames.games[action.id] ?? {
      history: {},
      highscore: 0,
    };

    const todayKey = new Date(createdAt).toISOString().slice(0, 10);

    const daily = minigame.history[todayKey] ?? {
      attempts: 0,
      highscore: 0,
    };

    // A free-play run doesn't count for the highscore, but still pays the prize
    const ranked = action.ranked !== false;

    minigames.games[action.id] = {
      ...minigame,
      history: {
        ...minigame.history,
        [todayKey]: {
          ...daily,
          highscore: ranked
            ? Math.max(daily.highscore, action.score)
            : daily.highscore,
        },
      },
      highscore: ranked
        ? Math.max(daily.highscore, action.score)
        : minigame.highscore,
    };

    const { prizes } = minigames;

    // Get todays prize
    const prize = prizes[action.id];

    // If higher than highscore on easter, clear prize claimed
    if (
      prize &&
      ranked &&
      action.id === "easter-eggstravaganza" &&
      action.score > prize.score
    ) {
      delete minigames.games[action.id]?.history[todayKey].prizeClaimedAt;
    }

    // The Christmas 2026 prize pays every run: a new run can be claimed again
    if (prize && action.id === "christmas-2026") {
      delete minigames.games[action.id]?.history[todayKey].prizeClaimedAt;
    }

    // Tiered prizes pay out on the latest run, not today's best
    if (prize?.tiers) {
      minigames.games[action.id]!.history[todayKey].lastScore = action.score;
    }

    return game;
  });
}
