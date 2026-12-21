import Decimal from "decimal.js-light";
import { produce } from "immer";

import type { GameState } from "features/game/types/game";
import {
  makeArchive,
  getArchiveChoreProgress,
  getArchiveChores,
} from "features/game/types/archive";
import { hasFeatureAccess } from "lib/flags";

export type CompleteArchiveChoreAction = {
  type: "archiveChore.completed";
  id: string;
};

type Options = {
  state: Readonly<GameState>;
  action: CompleteArchiveChoreAction;
  createdAt?: number;
};

export function completeArchiveChore({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    if (!hasFeatureAccess(game, "ARCHIVE_ISLAND")) {
      throw new Error("Archive Island is not available");
    }

    const chores = getArchiveChores(createdAt);
    const chore = chores.find(({ id }) => id === action.id);
    if (!chore) {
      throw new Error("Archive chore does not exist");
    }

    const completed = game.archive?.choresCompletedAt ?? {};
    if (completed[chore.id]) {
      throw new Error("Archive chore is already completed");
    }

    if (
      getArchiveChoreProgress({ chore, game, now: createdAt }) <
      chore.requirement
    ) {
      throw new Error("Archive chore is not finished");
    }

    game.inventory["Archive Ticket"] = (
      game.inventory["Archive Ticket"] ?? new Decimal(0)
    ).add(chore.tickets);

    game.archive ??= makeArchive();
    // Only today's chores are kept
    const today = chores.filter(({ id }) => !!completed[id]);
    game.archive.choresCompletedAt = {
      ...Object.fromEntries(today.map(({ id }) => [id, completed[id]])),
      [chore.id]: createdAt,
    };
  });
}
