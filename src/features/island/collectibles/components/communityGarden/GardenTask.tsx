import React, { useContext } from "react";
import { useSelector } from "@xstate/react";
import { SmallBox } from "components/ui/SmallBox";
import { SUNNYSIDE } from "assets/sunnyside";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  GARDEN_PLANT_COST,
  getPlantablePlots,
} from "features/game/types/communityGarden";
import { useCommunityGarden } from "features/social/hooks/useCommunityGarden";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";

const _state = (state: MachineState) => state.context.state;
const _ownerId = (state: MachineState) => state.context.farmId;
const _visitorState = (state: MachineState) => state.context.visitorState;
const _visitorId = (state: MachineState) => state.context.visitorId;

/** The visitor guide's row for a buddy with somewhere to plant. */
export const GardenTask: React.FC = () => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  // Live, so a plot planted yesterday comes back after UTC midnight
  const now = useNow({ live: true, intervalMs: 60_000 });
  const owner = useSelector(gameService, _state);
  const ownerId = useSelector(gameService, _ownerId);
  const planter = useSelector(gameService, _visitorState);
  const planterId = useSelector(gameService, _visitorId);
  const { garden } = useCommunityGarden();

  if (!garden || !planter || !planterId) return null;

  const count = getPlantablePlots({
    ...garden,
    owner,
    ownerId,
    planter,
    planterId,
    now,
  }).length;

  if (count === 0) return null;

  return (
    <div className="flex items-center gap-2 -ml-1 -mt-1">
      <SmallBox image={SUNNYSIDE.icons.plant} />
      <div className="flex-1">
        <p className="text-xs sm:text-sm">
          {t("visitorGuide.garden", { count })}
        </p>
        <p className="text-xxs sm:text-xs my-0.5">
          {t("visitorGuide.garden.cost", { cost: GARDEN_PLANT_COST })}
        </p>
      </div>
    </div>
  );
};
