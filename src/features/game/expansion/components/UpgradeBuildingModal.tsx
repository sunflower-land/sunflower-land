import React, { useContext } from "react";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import type { MachineState } from "features/game/lib/gameMachine";
import { Button } from "components/ui/Button";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys } from "lib/object";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import Decimal from "decimal.js-light";
import {
  BUILDING_UPGRADES,
  type BuildingUpgradeCost,
  type UpgradableBuildingType,
  makeUpgradableBuildingKey,
} from "features/game/events/landExpansion/upgradeBuilding";
import { InlineDialogue } from "features/world/ui/TypingMessage";
import powerup from "assets/icons/level_up.png";
import { isCollectibleBuilt } from "features/game/lib/collectibleBuilt";
import { isAnimalBuildingType } from "features/game/types/animals";
import { makeAnimalBuildingKey } from "features/game/lib/animals";
import { getAnimalBuildingCapacity } from "features/game/events/landExpansion/buyAnimal";
import { BARN_IMAGES } from "features/island/buildings/components/building/barn/Barn";
import { PIGPEN_IMAGES } from "features/island/buildings/components/building/pigpen/Pigpen";
import {
  HEN_HOUSE_VARIANTS,
  PET_HOUSE_VARIANTS,
  WATER_WELL_VARIANTS,
} from "features/island/lib/alternateArt";
import { getSupportedPlots } from "features/game/events/landExpansion/plant";
import {
  getTerrariumCapacity,
  getTerrariumIncubatorSlots,
} from "features/game/types/terrariumLevels";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import {
  getCurrentBiome,
  type LandBiomeName,
} from "features/island/biomes/biomes";
import { TimerDisplay } from "features/retreat/components/auctioneer/AuctionDetails";
import { useCountdown } from "lib/utils/hooks/useCountdown";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { playActionSound } from "lib/utils/actionSounds";

interface Props {
  buildingName: UpgradableBuildingType;
  currentLevel: number;
  nextLevel: number;
  show: boolean;
  onClose: () => void;
  onBack?: () => void;
}

const _state = (state: MachineState) => state.context.state;

export const UpgradeBuildingContent: React.FC<
  Omit<Props, "show"> & { show?: boolean }
> = ({ buildingName, currentLevel, nextLevel, show, onClose, onBack }) => {
  const { gameService } = useContext(Context);

  const state = useSelector(gameService, _state);
  const { t } = useAppTranslation();

  const maxLevel = getKeys(BUILDING_UPGRADES[buildingName]).length;
  const isMaxLevel = currentLevel === maxLevel;
  const requirements = BUILDING_UPGRADES[buildingName][nextLevel] as
    | BuildingUpgradeCost
    | undefined;
  const buildingKey = makeUpgradableBuildingKey(buildingName);
  const building = state[buildingKey];
  const upgradeReadyAt = building?.upgradeReadyAt;
  const { totalSeconds: secondsLeft, ...upgradeCountdown } = useCountdown(
    upgradeReadyAt ?? 0,
  );
  const isCurrentlyUpgrading = !!upgradeReadyAt && secondsLeft > 0;

  const upgrade = () => {
    // Pressed again while its modal fades out.
    if (show === false) return;

    gameService.send({ type: "building.upgraded", buildingType: buildingName });
    playActionSound("upgrade");

    onClose();
  };

  const hasRequiredLevel = (requirements: BuildingUpgradeCost) => {
    const playerLevel = getAscensionLevel({
      experience: state.bumpkin.experience ?? 0,
      ascensionLevel: state.island.ascensionLevel ?? 0,
    });

    if (requirements.requiredLevel) {
      return meetsLevelRequirement(playerLevel, requirements.requiredLevel);
    }

    return true;
  };

  const hasRequirements = (requirements: BuildingUpgradeCost) => {
    // Check if player has enough bumpkin level
    if (!hasRequiredLevel(requirements)) {
      return false;
    }

    // Check if player has enough coins
    if (state.coins < requirements.coins) {
      return false;
    }

    // Check if player has enough items
    return getKeys(requirements.items).every((itemName) => {
      const requiredAmount = requirements.items[itemName] ?? new Decimal(0);
      const playerAmount = state.inventory[itemName] ?? new Decimal(0);
      return playerAmount.gte(requiredAmount);
    });
  };

  const currentSupportedPlots = getSupportedPlots({
    wellLevel: currentLevel,
    buildings: state.buildings,
    island: state.island.type,
  });

  const nextSupportedPlots = getSupportedPlots({
    wellLevel: nextLevel,
    buildings: state.buildings,
    island: state.island.type,
  });

  const nextLevelFertility = nextSupportedPlots - currentSupportedPlots;

  const getBuildingIcon = () => {
    if (buildingName === "Hen House") {
      return HEN_HOUSE_VARIANTS[state.season.season][nextLevel];
    }

    if (buildingName === "Water Well") {
      return WATER_WELL_VARIANTS[state.season.season][nextLevel];
    }

    if (buildingName === "Pet House") {
      return PET_HOUSE_VARIANTS[nextLevel];
    }

    if (buildingName === "Aging Shed") {
      // TODO: Add aging shed image
      return ITEM_DETAILS["Aging Shed"].image;
    }

    if (buildingName === "Terrarium") {
      return ITEM_DETAILS.Terrarium.image;
    }

    const biome: LandBiomeName = getCurrentBiome(state.island);

    if (buildingName === "Pigpen") {
      return PIGPEN_IMAGES[biome][state.season.season][nextLevel];
    }

    return BARN_IMAGES[biome][state.season.season][nextLevel];
  };

  const buildingIcon = getBuildingIcon();

  const hasChickenCoopBonus =
    buildingName === "Hen House" &&
    isCollectibleBuilt({ name: "Chicken Coop", game: state });

  const hasBarnBonus =
    buildingName === "Barn" &&
    isCollectibleBuilt({ name: "Barn Blueprint", game: state });

  // The collectible bonus is 5 per building level, so an upgrade adds 5 more of
  // it on top of the base delta. The base delta is per-building: the Pigpen's
  // 3/6/9 table steps by 3, not the shared formula's 5.
  const collectibleBonusIncrease = hasChickenCoopBonus || hasBarnBonus ? 5 : 0;
  const baseCapacityIncrease = isAnimalBuildingType(buildingName)
    ? getAnimalBuildingCapacity(
        makeAnimalBuildingKey(buildingName),
        nextLevel,
      ) -
      getAnimalBuildingCapacity(
        makeAnimalBuildingKey(buildingName),
        nextLevel - 1,
      )
    : 5;
  const capacityIncrease = baseCapacityIncrease + collectibleBonusIncrease;

  const getUpgradeLabel = () => {
    if (buildingName === "Water Well") {
      if (nextLevel === 4) {
        return t("upgrade.unlockAllPlots");
      }
      return t("upgrade.plusPlotFertility", { amount: nextLevelFertility });
    }
    if (buildingName === "Pet House") {
      return t("upgrade.petHouseCapacity");
    }
    if (buildingName === "Aging Shed") {
      return t("upgrade.agingShedCapacity");
    }
    if (buildingName === "Terrarium") {
      return t("upgrade.terrariumCapacity", {
        capacity: getTerrariumCapacity(nextLevel),
        incubatorSlots: getTerrariumIncubatorSlots(nextLevel),
      });
    }
    return t("upgrade.capacityIncrease", { amount: capacityIncrease });
  };

  const upgradeLabel = getUpgradeLabel();
  function getUpgradeMessage(buildingName: UpgradableBuildingType): string {
    const buildingLabel = getTranslatedItemName(buildingName);

    if (buildingName === "Aging Shed")
      return t("upgrade.intro.agingShed", { building: buildingLabel });
    if (buildingName === "Water Well")
      return t("upgrade.intro.water.well", { building: buildingLabel });
    if (buildingName === "Pet House")
      return t("upgrade.intro.pet.house", { building: buildingLabel });
    if (buildingName === "Terrarium")
      return t("upgrade.intro.terrarium", { building: buildingLabel });
    if (buildingName === "Barn")
      return t("upgrade.intro", {
        building: buildingLabel,
        animals: t("upgrade.sheep.cows"),
      });
    if (buildingName === "Pigpen")
      return t("upgrade.intro", {
        building: buildingLabel,
        animals: t("upgrade.pigs"),
      });

    // Hen House
    return t("upgrade.intro", {
      building: buildingLabel,
      animals: t("upgrade.chickens"),
    });
  }

  const upgradeMessage = getUpgradeMessage(buildingName);

  return (
    <>
      {/* Show max level content */}
      {isMaxLevel || !requirements ? (
        <div className="flex flex-col">
          <div className="p-1 mb-2">
            <Label
              type="danger"
              className="ml-1 mb-2"
              icon={SUNNYSIDE.icons.hammer}
            >
              {t("max.level")}
            </Label>
            <InlineDialogue
              message={t("building.isMaxLevel", {
                building: getTranslatedItemName(buildingName),
              })}
            />
          </div>
          <Button onClick={onClose}>{t("close")}</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <InnerPanel className="p-1">
            <div className="flex flex-col items-start">
              <div className="flex items-start gap-2">
                {onBack && (
                  <img
                    src={SUNNYSIDE.icons.arrow_left}
                    className="cursor-pointer flex-shrink-0"
                    onClick={onBack}
                    style={{ width: `${PIXEL_SCALE * 11}px` }}
                    alt="Back"
                  />
                )}
                <Label
                  type="default"
                  icon={SUNNYSIDE.icons.hammer}
                  className="ml-1"
                >
                  {t("upgrade.building", {
                    building: getTranslatedItemName(buildingName),
                  })}
                </Label>
              </div>

              <div className="flex flex-col flex-1 min-w-0">
                {isCurrentlyUpgrading && (
                  <Label
                    type="info"
                    icon={SUNNYSIDE.icons.stopwatch}
                    className="mb-1 ml-1"
                  >
                    <span className="flex items-center gap-1">
                      {t("ready.in")}
                      <TimerDisplay time={upgradeCountdown} />
                    </span>
                  </Label>
                )}
                <p className="text-sm p-1">{upgradeMessage}</p>
              </div>
            </div>
          </InnerPanel>
          <InnerPanel className="flex flex-col w-full">
            <div className="flex flex-wrap justify-between">
              <Label
                type="default"
                icon={SUNNYSIDE.icons.basket}
                className="ml-2 mb-2"
              >
                {t("requirements")}
              </Label>
              {requirements.requiredLevel &&
                !hasRequiredLevel(requirements) && (
                  <Label
                    type="danger"
                    secondaryIcon={SUNNYSIDE.icons.player}
                    className="mr-2 mb-2"
                  >
                    {t("warning.level.required", {
                      lvl: requirements.requiredLevel.level,
                    })}
                  </Label>
                )}
            </div>
            <div className="flex flex-wrap gap-2 w-full">
              {getKeys(requirements.items).map((itemName) => (
                <div key={itemName} className="flex-shrink-0 gap-1">
                  <RequirementLabel
                    type="item"
                    item={itemName}
                    balance={state.inventory[itemName] ?? new Decimal(0)}
                    requirement={requirements.items[itemName] ?? new Decimal(0)}
                  />
                </div>
              ))}
              <div className="flex-shrink-0 gap-1">
                <RequirementLabel
                  type="coins"
                  balance={state.coins}
                  requirement={requirements.coins}
                />
              </div>
            </div>
          </InnerPanel>
          <InnerPanel className="flex flex-wrap justify-between gap-1">
            <Label
              type="default"
              icon={buildingIcon}
              iconWidth={11}
              className={buildingName === "Hen House" ? "ml-2" : "ml-1.5"}
            >
              <span className="pl-1.5">{`${t("upgrade.building.nextLevel")} ${nextLevel}`}</span>
            </Label>
            <Label type="success" secondaryIcon={powerup} className="mr-1">
              {upgradeLabel}
            </Label>
          </InnerPanel>
          <Button
            onClick={upgrade}
            disabled={isCurrentlyUpgrading || !hasRequirements(requirements)}
          >
            {isCurrentlyUpgrading
              ? t("in.progress")
              : t("upgrade.building", {
                  building: getTranslatedItemName(buildingName),
                })}
          </Button>
        </div>
      )}
    </>
  );
};

export const UpgradeBuildingModal: React.FC<Props> = ({
  buildingName,
  currentLevel,
  nextLevel,
  onClose,
  show,
}) => {
  const { t } = useAppTranslation();
  const upgradeTabLabel =
    currentLevel === 0 ? t("saltFarm.unlockTab") : t("upgrade");
  const isMaxLevel =
    currentLevel >= getKeys(BUILDING_UPGRADES[buildingName]).length;

  return (
    <Modal show={show} onHide={onClose}>
      <CloseButtonPanel
        onClose={onClose}
        tabs={[
          {
            id: "upgradeBuilding",
            name: upgradeTabLabel,
            icon: ITEM_DETAILS.Hammer.image,
          },
        ]}
        currentTab="upgradeBuilding"
        container={isMaxLevel ? undefined : OuterPanel}
      >
        <UpgradeBuildingContent
          buildingName={buildingName}
          currentLevel={currentLevel}
          nextLevel={nextLevel}
          show={show}
          onClose={onClose}
        />
      </CloseButtonPanel>
    </Modal>
  );
};
