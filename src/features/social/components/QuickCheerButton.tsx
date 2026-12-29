import React, { useContext } from "react";
import { useSelector } from "@xstate/react";
import Decimal from "decimal.js-light";

import classNames from "classnames";
import { Button } from "components/ui/Button";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useVisiting } from "lib/utils/visitUtils";
import { playActionSound } from "lib/utils/actionSounds";

import cheerIcon from "assets/icons/cheer.webp";

// While visiting, `farmId` is the visited farm and `visitorId` is the player.
const _farmId = (state: MachineState) =>
  state.context.visitorId ?? state.context.farmId;

const _hasCheersAvailable = (state: MachineState) =>
  (
    (state.context.visitorState ?? state.context.state).inventory["Cheer"] ??
    new Decimal(0)
  ).gt(0);

const _hasCheeredToday = (farmId: number) => (state: MachineState) => {
  const today = new Date().toISOString().split("T")[0];
  const { cheersGiven } = (state.context.visitorState ?? state.context.state)
    .socialFarming;

  return cheersGiven.date === today && cheersGiven.farms.includes(farmId);
};

const _isCheering = (state: MachineState) =>
  state.matches("cheeringFarm") || state.matches("cheeringFarmVisiting");

interface Props {
  farmId: number;
  className?: string;
  /** Show just the icon on narrow screens, where the bar has no room. */
  hideLabelOnMobile?: boolean;
}

/**
 * One tap cheer for the author of a showcased tweet or farm design. Unlike the
 * player modal there is no confirmation step - being quick is the whole point.
 * Renders nothing on your own posts.
 */
export const QuickCheerButton: React.FC<Props> = ({
  farmId,
  className,
  hideLabelOnMobile,
}) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const { visitedFarmId } = useVisiting();

  const loggedInFarmId = useSelector(gameService, _farmId);
  const hasCheersAvailable = useSelector(gameService, _hasCheersAvailable);
  const hasCheeredToday = useSelector(gameService, _hasCheeredToday(farmId));
  const isCheering = useSelector(gameService, _isCheering);

  if (farmId === loggedInFarmId) return null;

  const cheer = () => {
    gameService.send({
      type: "farm.cheered",
      effect: {
        type: "farm.cheered",
        cheeredFarmId: farmId,
        visitedFarmId,
      },
    });
    playActionSound("cheer");
  };

  return (
    <Button
      className={className ?? "w-fit h-9 px-2"}
      onClick={cheer}
      disabled={hasCheeredToday || isCheering || !hasCheersAvailable}
    >
      <div className="flex items-center justify-center gap-1">
        <img src={cheerIcon} className="w-4 h-4 flex-none" />
        <span
          className={classNames("text-xs", {
            // Visually hidden, but still the button's accessible name.
            "sr-only sm:not-sr-only": hideLabelOnMobile,
          })}
        >
          {hasCheeredToday ? t("cheering.farm.success") : t("cheer")}
        </span>
      </div>
    </Button>
  );
};
