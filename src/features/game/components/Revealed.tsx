import React, { useContext } from "react";
import { useSelector } from "@xstate/react";

import { Button } from "components/ui/Button";

import { Context } from "../GameProvider";
import { getKeys } from "lib/object";
import { Label } from "components/ui/Label";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { ClaimReward } from "../expansion/components/ClaimReward";
import Gift from "assets/icons/gift.png";
import Lightning from "assets/icons/lightning.png";
import type { MachineState } from "features/game/lib/gameMachine";

const _gameMachineState = (state: MachineState) => state;

export const Revealed: React.FC<{
  onAcknowledged?: () => void;
  id?: string;
  streaks?: boolean;
}> = ({ onAcknowledged, id, streaks = false }) => {
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);
  const { t } = useAppTranslation();

  const handleAcknowledge = () => {
    gameService.send({ type: "CONTINUE", id });
    if (onAcknowledged) onAcknowledged();
  };

  const items = getKeys(gameState.context.revealed?.inventory ?? {});
  const sfl = Number(gameState.context.revealed?.balance ?? 0);
  const coins = gameState.context.revealed?.coins ?? 0;

  const currentStreaks = gameState.context.state.dailyRewards?.streaks ?? 1;
  const streakBonus = currentStreaks % 5 == 0;

  const isOneYearStreak = currentStreaks === 365;
  const isTwoYearStreak = currentStreaks === 730;
  const isYearlyStreakMilestone = isOneYearStreak || isTwoYearStreak;

  const getStreakLabel = () => {
    if (isTwoYearStreak) return t("reward.streak.twoYear");
    if (isOneYearStreak) return t("reward.streak.oneYear");
    return t("reward.streakBonus");
  };

  return (
    <>
      <ClaimReward
        reward={{
          id: "revealed-reward",
          items: items.reduce(
            (acc, name) => ({
              ...acc,
              [name]: Number(gameState.context.revealed?.inventory[name] ?? 0),
            }),
            {},
          ),
          wearables: gameState.context.revealed?.wardrobe ?? {},
          sfl,
          coins,
        }}
      />
      {streaks && streakBonus && (
        <div className="flex flex-col items-center p-2">
          <Label
            type="vibrant"
            icon={isYearlyStreakMilestone ? Gift : Lightning}
            className="px-0.5 text-sm"
          >
            {getStreakLabel()}
          </Label>
        </div>
      )}
      <Button onClick={handleAcknowledge}>{t("continue")}</Button>
    </>
  );
};
