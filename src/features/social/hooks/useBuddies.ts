import { useContext } from "react";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { hasFeatureAccess } from "lib/flags";

/** The logged in player's own farm, also while visiting another one. */
const _myGame = (state: MachineState) =>
  state.context.visitorState ?? state.context.state;
const _myFarmId = (state: MachineState) =>
  state.context.visitorId ?? state.context.farmId;
const _hasAccess = (state: MachineState) =>
  hasFeatureAccess(_myGame(state), "BUDDIES");
const _socialFarming = (state: MachineState) => _myGame(state).socialFarming;

export function useBuddies() {
  const { gameService } = useContext(Context);

  return {
    hasAccess: useSelector(gameService, _hasAccess),
    socialFarming: useSelector(gameService, _socialFarming),
    farmId: useSelector(gameService, _myFarmId),
  };
}
