import type { GameState } from "features/game/types/game";
import type { Announcements } from "features/game/types/announcements";
import { processEvent } from "features/game/lib/processEvent";
import type { PastAction } from "features/game/lib/landscapingDraft";

type Replayed = {
  state: GameState;
  visitorState?: GameState;
  /** What is still to be saved. */
  actions: PastAction[];
};

/**
 * Applies the actions made while a save was in flight on top of the farm it
 * returned.
 *
 * Never throws: this runs inside the game machine's transitions, where an
 * exception would stop the game. An action the saved farm rejects is dropped,
 * as the next save would reject it too. Except while visiting: `visitorState`
 * is not part of the save and already has the action, so a rejection says
 * nothing about whether it is valid and it stays queued.
 */
export const replayActions = ({
  farm,
  visitorState,
  actions,
  announcements,
  farmId,
}: {
  farm: GameState;
  visitorState?: GameState;
  actions: PastAction[];
  announcements?: Announcements;
  farmId: number;
}): Replayed =>
  actions.reduce<Replayed>(
    (replayed, action) => {
      try {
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

        return {
          state,
          visitorState: nextVisitorState,
          actions: [...replayed.actions, action],
        };
      } catch {
        return visitorState
          ? { ...replayed, actions: [...replayed.actions, action] }
          : replayed;
      }
    },
    { state: farm, visitorState, actions: [] },
  );
