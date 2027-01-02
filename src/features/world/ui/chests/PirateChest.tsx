import { useNow } from "lib/utils/hooks/useNow";
import { useSelector } from "@xstate/react";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { Context } from "features/game/GameProvider";
import React, { useContext, useEffect, useState } from "react";

import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Button } from "components/ui/Button";
import { secondsTillReset, secondsToString } from "lib/utils/time";
import { isWearableActive } from "features/game/lib/wearables";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { ITEM_DETAILS } from "features/game/types/images";
import { NPC_WEARABLES } from "lib/npcs";
import { Modal } from "components/ui/Modal";
import { ChestRewardsList } from "components/ui/ChestRewardsList";
import rewardsIcon from "assets/icons/stock.webp";
import type { PanelTabs } from "features/game/components/CloseablePanel";
import type { MachineState } from "features/game/lib/gameMachine";
import { playActionSound } from "lib/utils/actionSounds";
import { PIRATE_CHEST_REWARDS } from "features/game/types/chests";
import { BoxOpening } from "features/rewardBoxes/BoxOpening";
import { PIRATE_CHEST_SCENE } from "features/rewardBoxes/openings/chest";
import { getBoxPrizes } from "features/rewardBoxes/openings/getBoxPrizes";
import { getObjectEntries } from "lib/object";
import pirateChest from "public/world/pirate_chest.webp";

const _farm = (state: MachineState) => state.context.state;
const _canOpen = (state: MachineState) => state.matches("playing");
const _revealed = (state: MachineState) => state.context.revealed;
const _revealPhase = (state: MachineState) => {
  if (state.matches("revealing")) return "revealing";
  if (state.matches("revealed")) return "revealed";
  return undefined;
};

const PirateChestContent: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _farm);
  const canOpen = useSelector(gameService, _canOpen);

  const piratePotionEquipped = isWearableActive({
    game: state,
    name: "Pirate Potion",
  });

  const openedAt = state.pumpkinPlaza.pirateChest?.openedAt ?? 0;
  const now = useNow();
  const hasOpened =
    !!openedAt &&
    new Date(openedAt).toISOString().substring(0, 10) ===
      new Date(now).toISOString().substring(0, 10);

  if (!piratePotionEquipped) {
    return (
      <>
        <div className="p-1">
          <Label type="danger" className="mb-1">
            {t("missing.pirate.potion")}
          </Label>
          <p className="mb-1 ml-1 text-left">
            {t("npcDialogues.oldSalty.missingPotion1")}
          </p>
          <p className="text-xs ml-1 text-left">
            {t("npcDialogues.oldSalty.missingPotion2")}
          </p>
        </div>
        <Button
          className="mt-2"
          onClick={onOpen}
          disabled={!piratePotionEquipped}
        >
          {t("open")}
        </Button>
      </>
    );
  }

  if (hasOpened) {
    return (
      <>
        <div className="p-1">
          <div className="flex gap-1 mb-1 flex-col md:justify-between md:flex-row">
            <Label
              type="success"
              className="md:mb-0"
              secondaryIcon={SUNNYSIDE.icons.confirm}
            >
              {t("pirate.chest.opened")}
            </Label>
            <Label
              className="text-right"
              type="info"
              icon={SUNNYSIDE.icons.stopwatch}
            >
              {t("comeBackIn.time", {
                timeToReset: secondsToString(secondsTillReset(), {
                  length: "short",
                }),
              })}
            </Label>
          </div>
          <p className="mb-1 ml-1 text-left">
            {t("npcDialogues.oldSalty.chestOpened1")}
          </p>
          <p className="text-xs mb-1 ml-1 text-left">
            {t("npcDialogues.oldSalty.chestOpened2")}
          </p>
        </div>
        <Button className="mt-2" onClick={onOpen} disabled={hasOpened}>
          {t("open")}
        </Button>
      </>
    );
  }

  return (
    <>
      <div className="p-1">
        <Label
          type="success"
          className="mb-1 capitalize"
          secondaryIcon={SUNNYSIDE.icons.confirm}
        >
          {t("pirate.potion.equipped")}
        </Label>
        <p className="mb-1 ml-1 text-left">
          {t("npcDialogues.oldSalty.chestUnopened1")}
        </p>
        <p className="text-xs mb-1 ml-1 text-left">
          {t("npcDialogues.oldSalty.chestUnopened2")}
        </p>
      </div>
      <Button className="mt-2" onClick={onOpen} disabled={!canOpen}>
        {t("open")}
      </Button>
    </>
  );
};

interface Props {
  onClose: () => void;
  setIsLoading?: (isLoading: boolean) => void;
  show: boolean;
}

export const PirateChestModal: React.FC<Props> = ({
  onClose,
  setIsLoading,
  show,
}) => {
  const { t } = useAppTranslation();

  const [isOpening, setIsOpening] = useState(false);
  const { gameService } = useContext(Context);
  const revealPhase = useSelector(gameService, _revealPhase);
  const revealed = useSelector(gameService, _revealed);
  const [pool] = useState(() => {
    const images = PIRATE_CHEST_REWARDS.flatMap((reward) =>
      getBoxPrizes(reward, t).map(({ image }) => image),
    );
    return [...new Set(images)];
  });

  useEffect(() => {
    const subscription = gameService.subscribe((snapshot) => {
      if (!snapshot.matches("error")) return;
      setIsOpening(false);
      setIsLoading?.(false);
    });
    return () => subscription.unsubscribe();
  }, [gameService, setIsLoading]);

  const open = () => {
    if (!gameService.getSnapshot().matches("playing")) return;

    setIsLoading?.(true);
    setIsOpening(true);
    playActionSound("chest_open");
    gameService.send({
      type: "REVEAL",
      event: { type: "pirateChest.opened", createdAt: new Date() },
    });
  };

  type Tab = "chest" | "rewards";
  const [tab, setTab] = useState<Tab>("chest");

  const chestTab: PanelTabs<Tab> = {
    id: "chest",
    icon: ITEM_DETAILS["Pirate Bounty"].image,
    name: t("pirate.chest"),
  };
  const rewardsTab: PanelTabs<Tab> = {
    id: "rewards",
    icon: rewardsIcon,
    name: t("chestRewardsList.rewardsTitle"),
  };

  const isOpeningVisible = isOpening && !!revealPhase;

  if (isOpeningVisible) {
    return (
      <Modal show={show}>
        <BoxOpening
          title={chestTab.name}
          image={pirateChest}
          scene={PIRATE_CHEST_SCENE}
          pool={pool}
          prizes={
            revealPhase === "revealed"
              ? getBoxPrizes(
                  {
                    flower: Number(revealed?.balance ?? 0),
                    coins: revealed?.coins,
                    items: Object.fromEntries(
                      getObjectEntries(revealed?.inventory ?? {}).map(
                        ([name, amount]) => [name, Number(amount)],
                      ),
                    ),
                    wearables: revealed?.wardrobe,
                  },
                  t,
                )
              : undefined
          }
          isOpened
          onCollect={() => {
            gameService.send({ type: "CONTINUE" });
            setIsOpening(false);
            setIsLoading?.(false);
          }}
        />
      </Modal>
    );
  }

  return (
    <Modal onHide={onClose} show={show}>
      <CloseButtonPanel
        onClose={onClose}
        tabs={[chestTab, rewardsTab]}
        currentTab={tab}
        setCurrentTab={setTab}
        bumpkinParts={NPC_WEARABLES["old salty"]}
        className="pt-1"
      >
        {tab === "chest" && <PirateChestContent onOpen={open} />}
        {tab === "rewards" && <ChestRewardsList type="Pirate Chest" />}
      </CloseButtonPanel>
    </Modal>
  );
};
