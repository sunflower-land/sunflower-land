import { useContext, useSyncExternalStore } from "react";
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

const _game = (state: MachineState) => state.context.state;
const _visiting = (state: MachineState) => !!state.context.visitorState;
// One pointer at a time - see getTutorialNudge
const _hasNudge = (state: MachineState) =>
  !!getTutorialNudge(state.context.state);

/**
 * The farm's free weather item and the threat it's for, while the player can
 * claim it. Nothing while visiting another farm. Rechecked every
 * `intervalMs`; the Claim button passes a second so it goes as the threat
 * ends.
 */
export const useStarterWeatherItem = (intervalMs = PRE_ACTION_TICK_MS) => {
  const { gameService } = useContext(Context);
  const game = useSelector(gameService, _game);
  const visiting = useSelector(gameService, _visiting);
  const now = useNow({ live: true, intervalMs });

  if (visiting) return undefined;

  return getStarterWeatherItem({ game, events: getWeatherEvents(game), now });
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
  const game = useSelector(gameService, _game);
  const isPointerTurn = useIsStarterPointerTurn();
  const now = useNow({ live: true, intervalMs: PRE_ACTION_TICK_MS });

  if (!isPointerTurn) return undefined;

  return getStarterItemToPlace({ game, events: getWeatherEvents(game), now });
};
