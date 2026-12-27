import React, { useContext } from "react";

import type { CollectibleName } from "features/game/types/craftables";
import { ResizableBar } from "components/ui/ProgressBar";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import { SUNNYSIDE } from "assets/sunnyside";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useCountdown } from "lib/utils/hooks/useCountdown";
import { Label } from "components/ui/Label";
import { TimerDisplay } from "features/retreat/components/auctioneer/AuctionDetails";
import { Button } from "components/ui/Button";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import { useSpeedUpPayment } from "features/game/lib/useSpeedUpPayment";
import { SpeedUpPaymentSelector } from "features/game/components/SpeedUpPaymentSelector";
import { useWhenTime } from "lib/utils/hooks/useWhenTime";

export const Building: React.FC<{
  onClose: () => void;
  onInstantBuilt: (cost: number, paymentMethod?: "gems" | "coins") => void;
  readyAt: number;
  createdAt: number;
  name: CollectibleName;
}> = ({ onClose, onInstantBuilt, readyAt, createdAt, name }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, (state) => state.context.state);
  const totalSeconds = (readyAt - createdAt) / 1000;
  const { totalSeconds: secondsLeft, ...ready } = useCountdown(readyAt ?? 0);

  const payment = useSpeedUpPayment({ readyAt, game: state });
  const cost =
    payment.paymentMethod === "coins" ? payment.coinCost : payment.gemCost;
  const costIcon =
    payment.paymentMethod === "coins"
      ? SUNNYSIDE.ui.coins
      : ITEM_DETAILS.Gem.image;

  // Automatically close when readyAt time is reached (no re-renders)
  useWhenTime({
    targetTime: readyAt,
    callback: onClose,
  });

  return (
    <>
      <div className="p-1 ">
        <Label type="default" icon={SUNNYSIDE.icons.stopwatch}>
          {t("crafting.inProgress")}
        </Label>
        <p className="text-sm my-2">
          {t("crafting.readySoon", { name: getTranslatedItemName(name) })}
        </p>
        <div className="flex items-center mb-1">
          <div>
            <div className="relative flex flex-col w-full">
              <div className="flex items-center gap-x-1">
                <ResizableBar
                  percentage={(1 - secondsLeft / totalSeconds) * 100}
                  type="progress"
                />
                <TimerDisplay time={ready} />
              </div>
            </div>
          </div>
        </div>
        <SpeedUpPaymentSelector payment={payment} />
      </div>

      <div className="flex">
        <Button className="mr-1" onClick={onClose}>
          {t("close")}
        </Button>
        <Button
          disabled={!payment.canAfford}
          className="relative ml-1"
          onClick={() => onInstantBuilt(cost, payment.paymentMethod)}
        >
          {t("gems.speedUp")}
          {!payment.canPayWithCoins && (
            <Label
              type={payment.canAfford ? "default" : "danger"}
              icon={costIcon}
              className="flex absolute right-0 top-0.5"
            >
              {cost}
            </Label>
          )}
        </Button>
      </div>
    </>
  );
};
