import { useContext } from "react";
import { useSelector } from "@xstate/react";
import useSWR from "swr";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { CONFIG } from "lib/config";
import { useOnMachineTransition } from "lib/utils/hooks/useOnMachineTransition";
import { getCommunityBin } from "../actions/buddyData";
import { useBuddyAccess } from "./useBuddies";

/** Buddies drop in while you are looking */
const REFRESH_INTERVAL_MS = 60 * 1000;

const _ownerId = (state: MachineState) => state.context.farmId;

/**
 * The Community Bin on the farm being played or visited. Only fetched while
 * `enabled`: the owner's bin loads when they open it, a visitor's on sight.
 */
export function useCommunityBin({ enabled }: { enabled: boolean }) {
  const { gameService } = useContext(Context);
  const ownerId = useSelector(gameService, _ownerId);
  const { hasAccess, farmId, token } = useBuddyAccess();

  const { data, error, mutate } = useSWR(
    enabled && hasAccess && CONFIG.API_URL
      ? ["communityBin", ownerId, farmId, token]
      : null,
    ([, ownerId, , token]) => getCommunityBin(token, ownerId),
    { refreshInterval: REFRESH_INTERVAL_MS },
  );

  const refresh = () => {
    mutate();
  };

  // These change the farm too, so they go through the game machine
  useOnMachineTransition(
    gameService,
    "droppingCommunityBin",
    "droppingCommunityBinSuccess",
    refresh,
  );
  useOnMachineTransition(
    gameService,
    "claimingCommunityBin",
    "claimingCommunityBinSuccess",
    refresh,
  );

  return { hasAccess, data, loadFailed: !!error && !data, refresh };
}
