import { useContext } from "react";
import { useSelector } from "@xstate/react";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { hasFeatureAccess } from "lib/flags";
import { useNow } from "lib/utils/hooks/useNow";

/** Farms created from December 2026 onwards don't get the 2026 review */
const SIGN_UP_CUTOFF = new Date("2026-12-01T00:00:00Z").getTime();

/** And the farm must have been playing for at least a week */
const MIN_ACCOUNT_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const isEligibleForYearInReview = ({
  createdAt,
  now,
}: {
  createdAt: number;
  now: number;
}) => createdAt < SIGN_UP_CUTOFF && now - createdAt >= MIN_ACCOUNT_AGE_MS;

const _hasFlag = (state: MachineState) =>
  hasFeatureAccess(state.context.state, "YEAR_IN_REVIEW");
const _createdAt = (state: MachineState) => state.context.state.createdAt;

/** Whether this farm can see the Year in Review (prompt and widget) */
export const useYearInReviewAccess = () => {
  const { gameService } = useContext(Context);
  const hasFlag = useSelector(gameService, _hasFlag);
  const createdAt = useSelector(gameService, _createdAt);
  const now = useNow();

  return hasFlag && isEligibleForYearInReview({ createdAt, now });
};
