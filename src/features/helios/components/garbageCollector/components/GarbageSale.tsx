import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";

import { Context } from "features/game/GameProvider";
import { getKeys } from "lib/object";
import { ITEM_DETAILS } from "features/game/types/images";
import type { Decimal } from "decimal.js-light";

import {
  GARBAGE,
  type GarbageName,
  isLegacyWeatherItemGarbage,
} from "features/game/types/garbage";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";
import { SplitScreenView } from "components/ui/SplitScreenView";
import { ShopSellDetails } from "components/ui/layouts/ShopSellDetails";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { BumpkinItem } from "features/game/types/bumpkin";
import type { InventoryItemName } from "features/game/types/game";
import {
  isCollectible,
  getItemCount,
} from "features/game/events/landExpansion/garbageSold";
import { getWearableImage } from "features/game/lib/getWearableImage";
import type { MachineState } from "features/game/lib/gameMachine";
import { playActionSound } from "lib/utils/actionSounds";

const _gameMachineState = (state: MachineState) => state;

export const GarbageSale: React.FC = () => {
  const { gameService } = useContext(Context);
  const {
    context: { state },
  } = useSelector(gameService, _gameMachineState);

  // The Weather Shop items sell only once the Weather flag is on.
  const hasWeather = useTimeBasedFeatureAccess("WEATHER");
  const garbage = getKeys(GARBAGE)
    .filter((name) => hasWeather || !isLegacyWeatherItemGarbage(name))
    .sort((a, b) => GARBAGE[a].sellPrice - GARBAGE[b].sellPrice);

  const [selectedName, setSelectedName] = useState<GarbageName>(garbage[0]);

  const selected = GARBAGE[selectedName];

  // Undefined if zero
  const price = selected.sellPrice || undefined;
  const gems = selected.gems || undefined;
  const items = selected.items || undefined;

  const sell = (amount = 1) => {
    gameService.send({ type: "garbage.sold", item: selectedName, amount });
    playActionSound("sell");
  };

  return (
    <SplitScreenView
      panel={
        <ShopSellDetails
          details={{
            item: selectedName,
          }}
          properties={{
            coins: price,
            gems,
            items,
          }}
          actionView={
            <Action amount={getItemCount(selectedName, state)} sell={sell} />
          }
        />
      }
      content={
        <>
          {garbage.map((name: GarbageName) => {
            const image = !isCollectible(name)
              ? getWearableImage(name as BumpkinItem)
              : ITEM_DETAILS[name as InventoryItemName].image;

            return (
              <Box
                isSelected={selectedName === name}
                key={name}
                onClick={() => setSelectedName(name)}
                image={image}
                count={getItemCount(name, state)}
              />
            );
          })}
        </>
      }
    />
  );
};

const Action: React.FC<{
  amount: Decimal;
  sell: (amount?: number) => void;
}> = ({ amount, sell }) => {
  const { t } = useAppTranslation();

  return (
    <div className="flex space-x-1 w-full sm:flex-col sm:space-x-0 sm:space-y-1">
      <Button disabled={amount.lt(1)} onClick={() => sell(1)}>
        {t("sell.one")}
      </Button>
      <Button disabled={amount.lt(10)} onClick={() => sell(10)}>
        {t("sell.ten")}
      </Button>
    </div>
  );
};
