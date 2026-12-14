import { useCallback, useContext, useSyncExternalStore } from "react";
import { useSelector } from "@xstate/react";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { getWeatherEvents } from "features/game/lib/weatherItemCover";
import {
  getStarterItemToPlace,
  getStarterWeatherItem,
} from "features/game/lib/weatherStarterItem";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";
import { useNow } from "lib/utils/hooks/useNow";
import { getTutorialNudge } from "features/island/lib/tutorialNudge";
import {
  getHasReadTemperateSeasonTutorial,
  subscribeTemperateSeasonTutorial,
} from "features/game/lib/temperateSeason";

const _visiting = (state: MachineState) => !!state.context.visitorState;
// One pointer at a time - see getTutorialNudge
const _hasNudge = (state: MachineState) =>
  !!getTutorialNudge(state.context.state);

type StarterWeatherItem = ReturnType<typeof getStarterWeatherItem>;

// The same free item for the same threat, whatever else changed
const isSameStarter = (a: StarterWeatherItem, b: StarterWeatherItem) =>
  a?.item === b?.item && a?.event.startAt === b?.event.startAt;

/**
 * The farm's free weather item and the threat it's for, while the player can
 * claim it. Nothing while visiting another farm. Rechecked every
 * `intervalMs`; the Claim button passes a second so it goes as the threat
 * ends.
 *
 * Selects the answer, not the game state, so the always-mounted HUD parts
 * using it don't re-render on every game event.
 */
export const useStarterWeatherItem = (intervalMs = PRE_ACTION_TICK_MS) => {
  const { gameService } = useContext(Context);
  const now = useNow({ live: true, intervalMs });

  const select = useCallback(
    (state: MachineState): StarterWeatherItem => {
      if (state.context.visitorState) return undefined;

      const game = state.context.state;
      return getStarterWeatherItem({
        game,
        events: getWeatherEvents(game),
        now,
      });
    },
    [now],
  );

  return useSelector(gameService, select, isSameStarter);
};

/**
 * Whether the free item's hands may show: not while visiting another farm,
 * nor while another tutorial pointer is showing, the calendar's included.
 */
export const useIsStarterPointerTurn = () => {
  const { gameService } = useContext(Context);
  const visiting = useSelector(gameService, _visiting);
  const hasNudge = useSelector(gameService, _hasNudge);
  const hasReadSeasonTutorial = useSyncExternalStore(
    subscribeTemperateSeasonTutorial,
    getHasReadTemperateSeasonTutorial,
  );

  return !visiting && !hasNudge && hasReadSeasonTutorial;
};

/**
 * The claimed free item while the player should still place it (see
 * getStarterItemToPlace), for the hands that point the way. Nothing while
 * another pointer has the turn (useIsStarterPointerTurn).
 */
export const useStarterItemToPlace = () => {
  const { gameService } = useContext(Context);
  const isPointerTurn = useIsStarterPointerTurn();
  const now = useNow({ live: true, intervalMs: PRE_ACTION_TICK_MS });

  // Selects the item, not the game state (see useStarterWeatherItem)
  const select = useCallback(
    (state: MachineState) => {
      const game = state.context.state;
      return getStarterItemToPlace({
        game,
        events: getWeatherEvents(game),
        now,
      });
    },
    [now],
  );
  const item = useSelector(gameService, select);

  return isPointerTurn ? item : undefined;
};
