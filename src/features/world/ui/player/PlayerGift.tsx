import { useNow } from "lib/utils/hooks/useNow";
import React from "react";
import { useSelector } from "@xstate/react";
import { SUNNYSIDE } from "assets/sunnyside";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Revealed } from "features/game/components/Revealed";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { secondsTillReset, secondsToString } from "lib/utils/time";
import { useContext, useState } from "react";
import { ChestRevealing } from "../chests/ChestRevealing";
import { Context } from "features/game/GameProvider";
import giftIcon from "assets/icons/gift.png";
import { InnerPanel } from "components/ui/Panel";
import type { MachineState } from "features/game/lib/gameMachine";
import { playActionSound } from "lib/utils/actionSounds";

const _gameMachineState = (state: MachineState) => state;

export const PlayerGift: React.FC = () => {
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);

  const { pumpkinPlaza } = gameState.context.state;

  const [isRevealing, setIsRevealing] = useState(false);

  // Just a prolonged UI state to show the shuffle of items animation
  const [isPicking, setIsPicking] = useState(false);

  const { t } = useAppTranslation();

  const open = async () => {
    setIsPicking(true);
    playActionSound("chest_open");

    await new Promise((resolve) => setTimeout(resolve, 5000));

    gameService.send({
      type: "REVEAL",
      event: {
        type: "giftGiver.opened",
        createdAt: new Date(),
      },
    });
    setIsRevealing(true);
    setIsPicking(false);
  };

  const openedAt = pumpkinPlaza.giftGiver?.openedAt ?? 0;

  // Have they opened one today already?
  const now = useNow();
  const hasOpened =
    !!openedAt &&
    new Date(openedAt).toISOString().substring(0, 10) ===
      new Date(now).toISOString().substring(0, 10);

  if (isPicking || (gameState.matches("revealing") && isRevealing)) {
    return (
      <InnerPanel>
        <ChestRevealing type={"Gift Giver"} />
      </InnerPanel>
    );
  }

  if (gameState.matches("revealed") && isRevealing) {
    return (
      <InnerPanel>
        <Revealed
          onAcknowledged={() => {
            setIsRevealing(false);
          }}
        />
      </InnerPanel>
    );
  }

  return (
    <InnerPanel>
      <div className="ml-1 mb-2">
        <div className="flex justify-between items-center px-1 mb-2">
          <Label type="success" icon={giftIcon}>
            {t("giftGiver.label")}
          </Label>
          {hasOpened && (
            <Label type="success" icon={SUNNYSIDE.icons.confirm}>
              {`${t("budBox.opened")} - ${secondsToString(secondsTillReset(), {
                length: "short",
              })}`}
            </Label>
          )}
        </div>
        <p className="text-sm">{t("giftGiver.description")}</p>
      </div>
      <Button onClick={open} disabled={hasOpened}>
        {t("open")}
      </Button>
    </InnerPanel>
  );
};
