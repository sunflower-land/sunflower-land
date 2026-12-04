import { useContext } from "react";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  type TimeBasedFeatureName,
  TIME_BASED_FEATURE_FLAG_WINDOWS,
  hasTimeBasedFeatureAccess,
} from "lib/flags";
import { useNow } from "./useNow";

/**
 * Whether the player has the time-based feature now. The clock ticks each
 * minute until the window's last edge, so the feature turns on (or off)
 * without a reload; after that edge it stops. Game state changes re-render
 * only when the answer changes (it reads a boolean, not the whole state).
 */
export function useTimeBasedFeatureAccess(featureName: TimeBasedFeatureName) {
  const { gameService } = useContext(Context);
  const window = TIME_BASED_FEATURE_FLAG_WINDOWS[featureName];
  const now = useNow({
    live: true,
    autoEndAt: window.end?.getTime() ?? window.start.getTime(),
    intervalMs: 60 * 1000,
  });

  return useSelector(gameService, (state: MachineState) =>
    hasTimeBasedFeatureAccess({
      featureName,
      game: state.context.state,
      now,
    }),
  );
}
