import type { GameState } from "features/game/types/game";
import {
  hasPlayerBadge,
  isPlayerBadge,
  type PlayerBadge,
} from "features/game/types/playerBadges";
import { produce } from "immer";

export type SelectPlayerBadgeAction = {
  type: "badge.selected";
  /** Leave out to show no badge. */
  badge?: PlayerBadge;
};

type Options = {
  state: Readonly<GameState>;
  action: SelectPlayerBadgeAction;
  createdAt?: number;
};

export function selectPlayerBadge({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (draft) => {
    const { badge } = action;

    if (badge === undefined) {
      delete draft.settings.badge;
      return;
    }

    if (!isPlayerBadge(badge)) {
      throw new Error("Invalid badge");
    }

    if (!hasPlayerBadge({ game: draft, badge, now: createdAt })) {
      throw new Error("Badge not unlocked");
    }

    draft.settings.badge = badge;
  });
}
