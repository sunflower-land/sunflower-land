import type { GameState } from "features/game/types/game";
import type { Announcements } from "features/game/types/announcements";
import { processEvent } from "features/game/lib/processEvent";
import type { PastAction } from "features/game/lib/landscapingDraft";

type Replayed = {
  state: GameState;
  visitorState?: GameState;
  /** What is still to be saved. */
  actions: PastAction[];
  /** The saved farm rejected an action, so `state` is still the local farm. */
  rejected: boolean;
};

/**
 * Applies the actions made while a save was in flight on top of the farm it
 * returned.
 *
 * If the saved farm rejects any of them, the player keeps what is on their
 * screen: `localState` already has every action, and all of them stay queued so
 * the next save lets the server decide. An action is never silently undone.
 *
 * Never throws: this runs inside the game machine's transitions, where an
 * exception would stop the game.
 */
export const replayActions = ({
  farm,
  localState,
  visitorState,
  actions,
  announcements,
  farmId,
}: {
  farm: GameState;
  /** The farm with every action already applied. */
  localState: GameState;
  visitorState?: GameState;
  actions: PastAction[];
  announcements?: Announcements;
  farmId: number;
}): Replayed => {
  try {
    return actions.reduce<Replayed>(
      (replayed, action) => {
        const result = processEvent({
          state: replayed.state,
          action,
          announcements,
          farmId,
          visitorState: replayed.visitorState,
          createdAt: action.createdAt.getTime(),
        });
        const [state, nextVisitorState] = Array.isArray(result)
          ? result
          : [result, replayed.visitorState];

        return { ...replayed, state, visitorState: nextVisitorState };
      },
      { state: farm, visitorState, actions, rejected: false },
    );
  } catch {
    return { state: localState, visitorState, actions, rejected: true };
  }
};
