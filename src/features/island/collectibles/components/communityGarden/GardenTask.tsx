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
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";

const _plantablePlots =
  (now: number) =>
  ({ context }: MachineState) => {
    if (!context.visitorState || !context.visitorId) return 0;

    return getPlantablePlots({
      owner: context.state,
      ownerId: context.farmId,
      planter: context.visitorState,
      planterId: context.visitorId,
      now,
    }).length;
  };

/** The visitor guide's row for a buddy with somewhere to plant. */
export const GardenTask: React.FC = () => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const now = useNow();
  const count = useSelector(gameService, _plantablePlots(now));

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
