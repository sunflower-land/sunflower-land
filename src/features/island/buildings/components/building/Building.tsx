import React, { useEffect } from "react";

import type { BuildingName } from "features/game/types/buildings";
import { ResizableBar } from "components/ui/ProgressBar";
import type { GameState } from "features/game/types/game";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useCountdown } from "lib/utils/hooks/useCountdown";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { TimerDisplay } from "features/retreat/components/auctioneer/AuctionDetails";
import { Button } from "components/ui/Button";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import { useSpeedUpPayment } from "features/game/lib/useSpeedUpPayment";
import { SpeedUpPaymentSelector } from "features/game/components/SpeedUpPaymentSelector";
import {
  getActiveCalendarEvent,
  type SeasonalEventName,
} from "features/game/types/calendar";
import { hasTimeBasedFeatureAccess } from "lib/flags";
import { isBuildingDisabled } from "features/game/lib/weatherTornado";
type DestructiveEvent = Exclude<
  SeasonalEventName,
  | "fullMoon"
  | "greatFreeze"
  | "doubleDelivery"
  | "bountifulHarvest"
  | "insectPlague"
  | "sunshower"
  | "fishFrenzy"
>;

const DESTROYED_BUILDINGS: BuildingName[] = [
  "Kitchen",
  "Barn",
  "Greenhouse",
  "Crop Machine",
  "Deli",
];

/**
 * Whether the building can't be used because of a weather event. With the
 * Weather flag on, that's the Tornado disabling it (`now` matters); otherwise
 * the calendar's Tornado or Tsunami.
 */
export function isBuildingDestroyed({
  name,
  id,
  game,
  now,
}: {
  name: BuildingName;
  id?: string;
  game: GameState;
  now: number;
}): DestructiveEvent | false {
  if (hasTimeBasedFeatureAccess({ featureName: "WEATHER", game, now })) {
    return isBuildingDisabled({ game, name, id, now }) ? "tornado" : false;
  }

  const { calendar } = game;

  if (!DESTROYED_BUILDINGS.includes(name)) {
    return false;
  }

  const calendarEvent = getActiveCalendarEvent({ calendar });

  if (!calendarEvent) {
    return false;
  }

  if (calendarEvent === "tornado") {
    if (calendar.tornado?.protected) {
      return false;
    }

    return "tornado";
  }

  if (calendarEvent === "tsunami") {
    if (calendar.tsunami?.protected) {
      return false;
    }

    return "tsunami";
  }

  return false;
}

export const Constructing: React.FC<{
  state: GameState;
  onClose: () => void;
  onInstantBuilt: (cost: number, paymentMethod?: "gems" | "coins") => void;
  readyAt: number;
  createdAt: number;
  name: BuildingName;
}> = ({ state, onClose, onInstantBuilt, readyAt, createdAt, name }) => {
  const { t } = useAppTranslation();
  const totalSeconds = (readyAt - createdAt) / 1000;
  const { totalSeconds: secondsTillReady } = useCountdown(readyAt ?? 0);

  const { days: _days, ...ready } = useCountdown(readyAt ?? 0);

  const payment = useSpeedUpPayment({ readyAt, game: state });
  const cost =
    payment.paymentMethod === "coins" ? payment.coinCost : payment.gemCost;
  const costIcon =
    payment.paymentMethod === "coins"
      ? SUNNYSIDE.ui.coins
      : ITEM_DETAILS.Gem.image;

  useEffect(() => {
    const interval = setInterval(() => {
      if (Date.now() > readyAt) {
        onClose();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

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
                  percentage={(1 - secondsTillReady! / totalSeconds) * 100}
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
