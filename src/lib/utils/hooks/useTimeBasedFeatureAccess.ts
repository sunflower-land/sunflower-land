import { useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  type TimeBasedFeatureName,
  TIME_BASED_FEATURE_FLAG_WINDOWS,
  hasTimeBasedFeatureAccess,
} from "lib/flags";
import { useNow } from "./useNow";

// setTimeout fires at once for longer delays; the minute tick reschedules.
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/**
 * Whether the player has the time-based feature now. It also re-renders at
 * the window's beta start, start and end, so the feature turns on (or off) at
 * that instant without a reload, as the reducers do with `createdAt`. The minute
 * clock stops after the last edge. Game state changes re-render only when the
 * answer changes (it reads a boolean, not the whole state).
 */
export function useTimeBasedFeatureAccess(featureName: TimeBasedFeatureName) {
  const { gameService } = useContext(Context);
  const window = TIME_BASED_FEATURE_FLAG_WINDOWS[featureName];
  const start = window.start.getTime();
  const end = window.end?.getTime();
  // Only some windows have an earlier start for Beta Pass holders.
  const betaStart =
    "betaStart" in window ? window.betaStart?.getTime() : undefined;
  const now = useNow({
    live: true,
    autoEndAt: end ?? start,
    intervalMs: 60 * 1000,
  });

  // The latest edge passed since mount, set by a timeout right at that edge.
  const [edgeReached, setEdgeReached] = useState(0);
  useEffect(() => {
    // Chronological: betaStart is before start, which is before end.
    const next = [betaStart, start, end].find(
      (edge): edge is number => edge !== undefined && edge > now,
    );
    if (next === undefined || next - now > MAX_TIMEOUT_MS) return;

    // Measure from when the timer starts, not from the render's `now`.
    const id = setTimeout(
      () => setEdgeReached(next),
      Math.max(0, next - Date.now()),
    );
    return () => clearTimeout(id);
  }, [now, betaStart, start, end]);

  const at = Math.max(now, edgeReached);

  return useSelector(gameService, (state: MachineState) =>
    hasTimeBasedFeatureAccess({
      featureName,
      game: state.context.state,
      now: at,
    }),
  );
}
