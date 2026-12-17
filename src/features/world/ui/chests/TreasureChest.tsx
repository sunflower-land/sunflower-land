import { useSelector } from "@xstate/react";
import { SUNNYSIDE } from "assets/sunnyside";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Panel } from "components/ui/Panel";
import { Context } from "features/game/GameProvider";
import {
  CloseButtonPanel,
  type PanelTabs,
} from "features/game/components/CloseablePanel";
import { Revealed } from "features/game/components/Revealed";
import { ITEM_DETAILS } from "features/game/types/images";

import React, { useContext, useState } from "react";

import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { ChestRevealing } from "./ChestRevealing";
import type { Keys } from "features/game/types/game";
import { ChestRewardsList } from "components/ui/ChestRewardsList";
import rewardsIcon from "assets/icons/stock.webp";
import basicChest from "public/world/basic_chest.png";
import rareChest from "public/world/wooden_chest.png";
import luxuryChest from "public/world/luxury_chest.png";
import { formatNumber } from "lib/utils/formatNumber";
import type { MachineState } from "features/game/lib/gameMachine";
import { playActionSound } from "lib/utils/actionSounds";

const _gameMachineState = (state: MachineState) => state;

interface Props {
  onClose: () => void;
  location: "plaza";
  type: Keys;
  setIsLoading?: (isLoading: boolean) => void;
}

export const TreasureChest: React.FC<Props> = ({
  onClose,
  location,
  type,
  setIsLoading,
}) => {
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);
  const { t } = useAppTranslation();

  type Tab = "chest" | "rewards";
  const [tab, setTab] = useState<Tab>("chest");

  const chestTab: PanelTabs<Tab> = {
    id: "chest",
    icon:
      type === "Treasure Key"
        ? basicChest
        : type === "Rare Key"
          ? rareChest
          : luxuryChest,
    name:
      type === "Treasure Key"
        ? t("chestRewardsList.treasureChest.tabTitle1")
        : type === "Rare Key"
          ? t("chestRewardsList.treasureChest.tabTitle2")
          : t("chestRewardsList.treasureChest.tabTitle3"),
  };

  const rewardsTab: PanelTabs<Tab> = {
    id: "rewards",
    icon: rewardsIcon,
    name: t("chestRewardsList.rewardsTitle"),
  };

  const tabs: PanelTabs<Tab>[] = [chestTab, rewardsTab];

  // Just a prolonged UI state to show the shuffle of items animation
  const [isPicking, setIsPicking] = useState(false);

  const [isRevealing, setIsRevealing] = useState(false);

  const keyCount = gameState.context.state.inventory[type];
  const hasKey = !!keyCount?.gte(1);
  const inventoryLabel = (
    <Label type="default">
      {`${t("inventory")}: ${formatNumber(keyCount ?? 0, { decimalPlaces: 0 })}`}
    </Label>
  );

  const open = async () => {
    setIsLoading && setIsLoading(true);
    setIsPicking(true);
    playActionSound("chest_open");

    await new Promise((resolve) => setTimeout(resolve, 5000));

    gameService.send({
      type: "REVEAL",
      event: {
        key: type,
        location,
        type: "treasureChest.opened",
        createdAt: new Date(),
      },
    });
    setIsRevealing(true);
    setIsPicking(false);
    setIsLoading && setIsLoading(false);
  };

  if (isPicking || (gameState.matches("revealing") && isRevealing)) {
    return (
      <Panel>
        <ChestRevealing type={type} />
      </Panel>
    );
  }

  if (gameState.matches("revealed") && isRevealing) {
    return (
      <Panel>
        <Revealed
          onAcknowledged={() => {
            setIsRevealing(false);
            onClose();
          }}
        />
      </Panel>
    );
  }

  if (!hasKey) {
    return (
      <CloseButtonPanel
        tabs={tabs}
        currentTab={tab}
        setCurrentTab={setTab}
        onClose={onClose}
      >
        {tab === "chest" && (
          <div className="p-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-2">
              <Label type="danger" icon={ITEM_DETAILS[type].image}>
                {t("basic.treasure.missingKey")}
              </Label>
              <div className="ml-auto">{inventoryLabel}</div>
            </div>
            <p className="text-xs mb-2">
              {type === "Treasure Key" && t("basic.treasure.needKey")}
              {type === "Rare Key" && t("rare.treasure.needKey")}
              {type === "Luxury Key" && t("luxury.treasure.needKey")}
              {"."}
            </p>
            <p className="text-xs">
              {t("basic.treasure.getKey")}
              {"."}
            </p>
          </div>
        )}

        {tab === "rewards" && <ChestRewardsList type={type} />}
      </CloseButtonPanel>
    );
  }

  return (
    <CloseButtonPanel
      tabs={tabs}
      currentTab={tab}
      setCurrentTab={setTab}
      onClose={onClose}
    >
      {tab === "chest" && (
        <>
          <div className="p-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-2">
              <Label
                type="default"
                icon={ITEM_DETAILS[type].image}
                className="capitalize"
                secondaryIcon={SUNNYSIDE.icons.confirm}
              >
                {type}
              </Label>
              <div className="ml-auto">{inventoryLabel}</div>
            </div>
            <p className="text-xs mb-2">{t("basic.treasure.congratsKey")}</p>
            <p className="text-xs mb-2">{t("basic.treasure.openChest")}</p>
          </div>
          <Button onClick={open}>{t("open")}</Button>
        </>
      )}

      {tab === "rewards" && <ChestRewardsList type={type} />}
    </CloseButtonPanel>
  );
};
