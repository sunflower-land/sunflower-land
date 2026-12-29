import { useNow } from "lib/utils/hooks/useNow";
import React, { useContext, useState } from "react";
import { Button } from "components/ui/Button";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";

import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Label } from "components/ui/Label";

import factions from "assets/icons/factions.webp";

import { Portal } from "./Portal";
import { InlineDialogue } from "../TypingMessage";
import { isMinigameComplete } from "features/game/events/minigames/claimMinigamePrize";
import { ClaimReward } from "features/game/expansion/components/ClaimReward";
import type { MachineState } from "features/game/lib/gameMachine";
import { MinigamePrizeUI } from "./MinigamePrizeUI";

interface Props {
  onClose: () => void;
}

const _minigames = (state: MachineState) => state.context.state.minigames;

export const ChaacsTemple: React.FC<Props> = ({ onClose }) => {
  const { gameService } = useContext(Context);

  const minigames = useSelector(gameService, _minigames);
  const minigame = minigames.games["chaacs-temple"];
  const prize = minigames.prizes["chaacs-temple"];

  // First digit of prize is amount how often the threshold has to be reached,
  // last 2 digits are the default score threshold of that difficulty
  const startThreshold = prize?.score ? prize.score % 100 : 6;
  const targetScore = prize?.score ? Math.floor(prize.score / 100) : 3;

  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const { t } = useAppTranslation();
  const now = useNow();

  const dateKey = new Date(now).toISOString().slice(0, 10);
  const history = minigame?.history ?? {};

  const dailyAttempt = history[dateKey] ?? { attempts: 0, highscore: 0 };

  const playNow = () => {
    setIsPlaying(true);
  };

  if (isPlaying) {
    return (
      <div>
        <Portal portalName="chaacs-temple" onClose={onClose} />
      </div>
    );
  }

  const onClaim = () => {
    gameService.send({ type: "minigame.prizeClaimed", id: "chaacs-temple" });

    onClose();
  };

  const isComplete = isMinigameComplete({
    minigames,
    name: "chaacs-temple",
  });

  if (isComplete && !dailyAttempt.prizeClaimedAt && prize) {
    return (
      <ClaimReward
        onClaim={onClaim}
        reward={{
          message: t("chaacsTemple.portal.rewardMessage"),
          factionPoints: 0,
          id: "chaacsTemple-rewards",
          items: prize.items,
          wearables: prize.wearables,
          sfl: 0,
          coins: prize.coins,
        }}
      />
    );
  }

  return (
    <>
      <div className="mb-1">
        <div className="p-2">
          <Label type="default" className="mb-1" icon={factions}>
            {t("chaacsTemple.portal.title")}
          </Label>
          <InlineDialogue message={t("chaacsTemple.portal.description")} />
        </div>

        <MinigamePrizeUI
          prize={prize}
          history={dailyAttempt}
          mission={t("chaacsTemple.portal.missionObjective", {
            targetScore: targetScore,
            start: startThreshold,
          })}
        />
      </div>
      <Button onClick={playNow}>{t("minigame.playNow")}</Button>
    </>
  );
};
