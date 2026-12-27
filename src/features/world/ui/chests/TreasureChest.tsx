import { useSelector } from "@xstate/react";
import { SUNNYSIDE } from "assets/sunnyside";
import { Button } from "components/ui/Button";
import { Label, type LabelType } from "components/ui/Label";
import { Context } from "features/game/GameProvider";
import {
  CloseButtonPanel,
  type PanelTabs,
} from "features/game/components/CloseablePanel";
import { ITEM_DETAILS } from "features/game/types/images";

import React, { useContext, useEffect, useState } from "react";

import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { CHEST_LOOT } from "./ChestRevealing";
import { BoxOpening } from "features/rewardBoxes/BoxOpening";
import { CHEST_SCENES } from "features/rewardBoxes/openings/chest";
import { getBoxPrizes } from "features/rewardBoxes/openings/getBoxPrizes";
import { getObjectEntries } from "lib/object";
import { useNow } from "lib/utils/hooks/useNow";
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

/** Same colour as the light that comes out of the chest. */
const TITLE_TYPES: Record<Keys, LabelType> = {
  "Treasure Key": "default",
  "Rare Key": "success",
  "Luxury Key": "warning",
};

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

  const now = useNow();
  const [isOpening, setIsOpening] = useState(false);

  // Picked once so a save can't reshuffle them.
  const [pool] = useState(() => {
    const loot = CHEST_LOOT(gameState.context.state, now)[type];
    const images = loot.flatMap((reward) =>
      getBoxPrizes(reward, t).map(({ image }) => image),
    );
    return [...new Set(images)];
  });

  // However the chest is closed, the prize on screen has been seen.
  useEffect(
    () => () => {
      if (gameService.getSnapshot().matches("revealed")) {
        gameService.send({ type: "CONTINUE" });
      }
    },
    [gameService],
  );

  const keyCount = gameState.context.state.inventory[type];
  const hasKey = !!keyCount?.gte(1);
  const inventoryLabel = (
    <Label type="default">
      {`${t("inventory")}: ${formatNumber(keyCount ?? 0, { decimalPlaces: 0 })}`}
    </Label>
  );

  const open = () => {
    // Read the latest state: a second tap must not spend a second key.
    if (!gameService.getSnapshot().matches("playing")) return;

    // Keeps the modal open until the prize has been shown.
    setIsLoading?.(true);
    setIsOpening(true);
    playActionSound("chest_open");
    gameService.send({
      type: "REVEAL",
      event: {
        key: type,
        location,
        type: "treasureChest.opened",
        createdAt: new Date(),
      },
    });
  };

  const isRevealed = gameState.matches("revealed");
  const isInReveal = isRevealed || gameState.matches("revealing");

  // A failed open never names a prize, so let go of the modal here instead.
  const hasFailed = isOpening && !isInReveal;
  useEffect(() => {
    if (hasFailed) setIsLoading?.(false);
  }, [hasFailed, setIsLoading]);

  if (isOpening && isInReveal) {
    const { revealed } = gameState.context;

    return (
      <BoxOpening
        title={chestTab.name}
        titleType={TITLE_TYPES[type]}
        image={chestTab.icon}
        scene={CHEST_SCENES[type]}
        pool={pool}
        prizes={
          isRevealed
            ? getBoxPrizes(
                {
                  flower: Number(revealed?.balance ?? 0),
                  coins: revealed?.coins,
                  items: getObjectEntries(revealed?.inventory ?? {}).reduce(
                    (items, [name, amount]) => ({
                      ...items,
                      [name]: Number(amount),
                    }),
                    {},
                  ),
                  wearables: revealed?.wardrobe,
                },
                t,
              )
            : undefined
        }
        isOpened
        onRevealed={() => setIsLoading?.(false)}
        onCollect={onClose}
      />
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
          <Button disabled={!gameState.matches("playing")} onClick={open}>
            {t("open")}
          </Button>
        </>
      )}

      {tab === "rewards" && <ChestRewardsList type={type} />}
    </CloseButtonPanel>
  );
};
