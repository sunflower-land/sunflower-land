import { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import useSWR from "swr";
import { postEffect } from "features/game/actions/effect";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { getCompost } from "features/game/types/communityGarden";
import { CONFIG } from "lib/config";
import { useOnMachineTransition } from "lib/utils/hooks/useOnMachineTransition";
import { randomID } from "lib/utils/random";
import {
  type CommunityGardenData,
  getCommunityGarden,
} from "../actions/buddyData";
import { useBuddyAccess } from "./useBuddies";

/** Other players plant while you are here */
const REFRESH_INTERVAL_MS = 60 * 1000;

const _ownerId = (state: MachineState) => state.context.farmId;

/** The garden on the farm being played or visited. */
export function useCommunityGarden() {
  const { gameService } = useContext(Context);
  const ownerId = useSelector(gameService, _ownerId);
  const { hasAccess, farmId, token } = useBuddyAccess();
  const [harvestFailed, setHarvestFailed] = useState(false);

  const { data, mutate } = useSWR(
    hasAccess && CONFIG.API_URL
      ? ["communityGarden", ownerId, farmId, token]
      : null,
    ([, ownerId, , token]) => getCommunityGarden(token, ownerId),
    { refreshInterval: REFRESH_INTERVAL_MS },
  );

  const refresh = () => {
    mutate();
  };

  // These change the farm too, so they go through the game machine
  useOnMachineTransition(
    gameService,
    "plantingGarden",
    "plantingGardenSuccess",
    refresh,
  );
  useOnMachineTransition(
    gameService,
    "claimingCommunityHarvest",
    "claimingCommunityHarvestSuccess",
    refresh,
  );

  /** Shows the harvest straight away; the response (or a refetch) corrects it. */
  const harvest = (plotIndex: number, now: number) => {
    const plot = data?.plots[plotIndex];
    if (!data || !plot) return;

    const compost = getCompost({ compost: data.compost, now });
    const plots = { ...data.plots };
    delete plots[plotIndex];

    const optimisticData: CommunityGardenData = {
      ...data,
      plots,
      compost: {
        ...compost,
        harvested: compost.harvested + 1,
        byBuddy: {
          ...compost.byBuddy,
          [plot.farmId]: (compost.byBuddy[plot.farmId] ?? 0) + 1,
        },
      },
    };

    setHarvestFailed(false);

    mutate(
      async () => {
        const { data: updated } = await postEffect({
          effect: { type: "garden.harvested", plotIndex },
          transactionId: randomID(),
          token,
          farmId,
        });

        return updated as CommunityGardenData;
      },
      { optimisticData, rollbackOnError: true, revalidate: false },
    ).catch(() => {
      // The plant is back in the plot; say why and catch up with the server
      setHarvestFailed(true);
      refresh();
    });
  };

  return {
    hasAccess,
    garden: data,
    harvest,
    harvestFailed,
    dismissHarvestError: () => setHarvestFailed(false),
  };
}
