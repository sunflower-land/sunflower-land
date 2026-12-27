import React, { useContext, useEffect, useState } from "react";
import {
  isPetNFT,
  type Pet,
  type PetNFT,
  type PetType,
  getPetType,
  PET_CATEGORIES,
  getPetLevel,
  type PetResourceName,
} from "features/game/types/pets";
import { Modal } from "components/ui/Modal";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { Label } from "components/ui/Label";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { ITEM_DETAILS } from "features/game/types/images";

import { ResizableBar } from "components/ui/ProgressBar";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Button } from "components/ui/Button";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { useSelector } from "@xstate/react";
import type { CookableName } from "features/game/types/consumables";
import { ResetFoodRequests } from "./ResetFoodRequests";
import { PetFeed } from "./PetFeed";
import { PetFetch } from "./PetFetch";
import { ModalOverlay } from "components/ui/ModalOverlay";
import { ChestRewardsList } from "components/ui/ChestRewardsList";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { PetTypeFed } from "./PetTypeFed";
import { getPetImage } from "./lib/petShared";
import classNames from "classnames";

import levelUp from "assets/icons/level_up.png";
import xpIcon from "assets/icons/xp.png";
import { Checkbox } from "components/ui/Checkbox";
import { PetGuide, PetGuideButton } from "features/pets/petGuide/PetGuide";
import { getObjectEntries } from "lib/object";
import {
  getPetCategoryLabel,
  getPetTraitLabel,
  getPetTypeLabel,
} from "./lib/petLabels";
import { useNow } from "lib/utils/hooks/useNow";
import { isWearableActive } from "features/game/lib/wearables";
import { getPetFoodRequests } from "features/game/events/pets/feedPet";
import * as Auth from "features/auth/lib/Provider";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { playActionSound } from "lib/utils/actionSounds";

interface Props {
  show: boolean;
  onClose: () => void;
  data: Pet | PetNFT;
  isNeglected: boolean;
  isTypeFed?: boolean;
  petType?: PetType;
}

const _inventory = (state: MachineState) => state.context.state.inventory;
const _authToken = (state: AuthMachineState) =>
  state.context.user.rawToken as string;

export const PetModal: React.FC<Props> = ({
  show,
  onClose,
  data,
  isTypeFed,
}) => {
  const { gameService } = useContext(Context);
  const { authService } = useContext(Auth.Context);
  const { t } = useAppTranslation();
  const [display, setDisplay] = useState<
    "feeding" | "fetching" | "resetting" | "typeFed" | "guide"
  >(() => {
    if (isTypeFed) {
      return "typeFed";
    }
    return "feeding";
  });
  const [previousDisplay, setPreviousDisplay] = useState<
    "feeding" | "fetching" | "resetting"
  >("feeding");
  const [showRewards, setShowRewards] = useState(false);
  const now = useNow({ live: true });

  useEffect(() => {
    if (show) {
      queueMicrotask(() =>
        setDisplay(() => {
          if (isTypeFed) {
            return "typeFed";
          }
          return "feeding";
        }),
      );
    }
  }, [show, isTypeFed]);

  const inventory = useSelector(gameService, _inventory);
  const authToken = useSelector(authService, _authToken);

  const isNFTPet = isPetNFT(data);
  const petId = isNFTPet ? data.id : data?.name;

  const handleFeed = (food: CookableName) => {
    gameService.send({ type: "pet.fed", petId, food });
    playActionSound("feed");
    const state = gameService.getSnapshot();

    const hasVictoriaApron = isWearableActive({
      game: state.context.state,
      name: "Victoria's Apron",
    });
    if (hasVictoriaApron) {
      const petData =
        typeof petId === "number"
          ? state.context.state.pets?.nfts?.[petId]
          : state.context.state.pets?.common?.[petId];
      if (petData) {
        const requests = getPetFoodRequests(
          petData,
          getPetLevel(petData.experience).level,
        );
        const fedRequests = petData.requests.foodFed;
        if (requests.every((request) => fedRequests?.includes(request))) {
          gameService.send({ type: "SAVE" });
        }
      }
    }
  };

  const handlePetFetch = (fetch: PetResourceName) => {
    gameService.send({ type: "pet.fetched", petId, fetch });
    playActionSound("pickup_item");
  };

  const handleResetRequests = () => {
    gameService.send({
      type: "reset.petRequests",
      effect: { type: "reset.petRequests", petId },
      authToken,
    });
    const sub = gameService.subscribe((state) => {
      if (state.matches("resettingPetRequests")) return;
      sub.unsubscribe();
      if (state.matches("resettingPetRequestsSuccess"))
        playActionSound("confirm");
    });
  };

  const image = getPetImage("happy", petId);
  const type = getPetType(data) as PetType;
  const petCategory = PET_CATEGORIES[type];
  const { level, percentage, currentProgress, experienceBetweenLevels } =
    getPetLevel(data.experience);
  const todayDate = new Date(now).toISOString().split("T")[0];

  return (
    <Modal show={show} onHide={onClose}>
      <OuterPanel className="flex flex-col gap-1">
        <div className="flex items-center p-1 justify-between">
          <div className="flex flex-row gap-2 items-center">
            <Label type="default">
              <span className="text-sm px-0.5 pb-0.5">{data.name}</span>
            </Label>
            {isNFTPet && (
              <div className="flex flex-row gap-2 items-center">
                <Checkbox
                  checked={!!data.walking}
                  onChange={() => {
                    gameService.send({ type: "pet.walked", petId });
                    if (!data.walking) playActionSound("pet");
                  }}
                />
                <p className="text-xs">{t("pets.follow")}</p>
              </div>
            )}
          </div>
          <div className="flex flex-row gap-2 items-center justify-end">
            {display !== "guide" && (
              <PetGuideButton
                onShow={() => {
                  if (
                    display === "feeding" ||
                    display === "fetching" ||
                    display === "resetting"
                  ) {
                    setPreviousDisplay(display);
                  }
                  setDisplay("guide");
                }}
              />
            )}
            <img
              onClick={onClose}
              src={SUNNYSIDE.icons.close}
              alt={data.name}
              style={{
                width: `${PIXEL_SCALE * 11}px`,
              }}
            />
          </div>
        </div>
        {/* Pet Information Panel */}
        <InnerPanel>
          <div className="flex px-4 py-3 gap-4 w-full items-center">
            <div className="flex flex-col justify-center w-1/4 items-center gap-2">
              <img
                src={image}
                alt={data.name}
                className={classNames("object-contain", {
                  "w-16": !isNFTPet,
                  "w-24": isNFTPet,
                })}
              />
            </div>
            <div className="flex flex-col w-2/3">
              {/* Pet Type and Categories */}
              <div className="flex flex-wrap gap-1 mb-2">
                <Label type="info" className="text-xs">
                  {getPetTypeLabel(type)}
                </Label>
                <Label type="chill" className="text-xs">
                  {getPetCategoryLabel(petCategory.primary)}
                </Label>
                {petCategory.secondary && (
                  <Label type="formula" className="text-xs">
                    {getPetCategoryLabel(petCategory.secondary)}
                  </Label>
                )}
                {petCategory.tertiary && (
                  <Label type="vibrant" className="text-xs">
                    {getPetCategoryLabel(petCategory.tertiary)}
                  </Label>
                )}
                {isNFTPet &&
                  data.traits &&
                  getObjectEntries(data.traits).map(([key, value]) =>
                    key === "type" ? null : (
                      <Label type="default" className="text-xs" key={key}>
                        {getPetTraitLabel(key, value)}
                      </Label>
                    ),
                  )}
              </div>

              {/* Level and Experience */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <img src={levelUp} className="w-4" />
                  <span className="ml-1 text-xs">
                    {t("pets.level", { level })}
                  </span>
                </div>
                {/* Energy */}
                <div className="flex items-center gap-2 text-xs mb-1">
                  <img src={SUNNYSIDE.icons.lightning} className="h-5" />
                  <span>{t("pets.energy", { energy: data.energy })}</span>
                </div>
              </div>
              <div className="flex flex-row gap-2 items-center">
                <img src={xpIcon} className="w-5" />
                <ResizableBar
                  percentage={percentage}
                  type="progress"
                  outerDimensions={{ width: 30, height: 7 }}
                />
                <span className="text-xs mb-1">
                  {t("pets.xp", {
                    currentProgress,
                    experienceBetweenLevels: experienceBetweenLevels,
                  })}
                </span>
              </div>
            </div>
          </div>
        </InnerPanel>

        {/* Feeding & Fetching UI */}
        {(display === "feeding" || display === "fetching") && (
          <div className="flex flex-col gap-1">
            <div className="flex flex-row gap-1.5 my-1">
              <Button
                className="h-10"
                disabled={display === "feeding"}
                onClick={() => setDisplay("feeding")}
              >
                {t("pets.feed")}
              </Button>
              <Button
                className="h-10"
                disabled={display === "fetching"}
                onClick={() => setDisplay("fetching")}
              >
                {t("pets.fetch")}
              </Button>
            </div>
            {display === "feeding" && (
              <PetFeed
                data={data}
                onFeed={handleFeed}
                onResetClick={() => setDisplay("resetting")}
              />
            )}
            {display === "fetching" && (
              <PetFetch
                data={data}
                onShowRewards={() => setShowRewards(true)}
                onFetch={handlePetFetch}
              />
            )}
          </div>
        )}
        {/* Resetting Food Requests UI */}
        {display === "resetting" && (
          <ResetFoodRequests
            petData={data}
            inventory={inventory}
            todayDate={todayDate}
            handleResetRequests={handleResetRequests}
            onAcknowledged={() => {
              gameService.send({ type: "CONTINUE" });
            }}
            onBack={() => setDisplay("feeding")}
          />
        )}
        {/* Type Fed UI */}
        {display === "typeFed" && <PetTypeFed type={type} onClose={onClose} />}
        {display === "guide" && (
          <PetGuide onClose={() => setDisplay(previousDisplay)} />
        )}
      </OuterPanel>
      <ModalOverlay
        show={showRewards}
        onBackdropClick={() => setShowRewards(false)}
      >
        <CloseButtonPanel
          onClose={() => setShowRewards(false)}
          title={t("pets.rewardsList")}
        >
          <ChestRewardsList
            type="Fossil Shell"
            chestDescription={[
              {
                text: t("pets.rewardsListDescription"),
                icon: ITEM_DETAILS["Fossil Shell"].image,
              },
              {
                text: t("pets.rewardsListDescriptionTwo"),
                icon: SUNNYSIDE.icons.lightning,
              },
            ]}
          />
        </CloseButtonPanel>
      </ModalOverlay>
    </Modal>
  );
};
