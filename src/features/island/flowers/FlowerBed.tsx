import React, { useContext, useEffect, useRef, useState } from "react";

import { PIXEL_SCALE } from "features/game/lib/constants";
import { Modal } from "components/ui/Modal";
import { FlowerBedModal } from "./FlowerBedModal";
import { Context } from "features/game/GameProvider";
import { ProgressBar } from "components/ui/ProgressBar";
import { useSelector } from "@xstate/react";
import {
  FLOWERS,
  FLOWER_SEEDS,
  type FlowerName,
  type FlowerGrowthStage,
} from "features/game/types/flowers";
import { TimerPopover } from "../common/TimerPopover";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import { getItemDescription } from "features/game/lib/getItemDescription";
import { NPC_WEARABLES } from "lib/npcs";
import { Label } from "components/ui/Label";
import { SUNNYSIDE } from "assets/sunnyside";
import { SpeakingText } from "features/game/components/SpeakingModal";
import { Button } from "components/ui/Button";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { translate } from "lib/i18n/translate";
import { FLOWER_VARIANTS } from "../lib/alternateArt";
import { getCurrentBiome } from "../biomes/biomes";

import chest from "assets/icons/chest.png";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import Decimal from "decimal.js-light";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { calculateInstaGrowCost } from "features/game/events/landExpansion/instaGrowFlower";
import { Panel } from "components/ui/Panel";
import { secondsToString } from "lib/utils/time";
import { playActionSound } from "lib/utils/actionSounds";
import type { PlantedFlower } from "features/game/types/game";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  areBoostWindowsEqual,
  getFlowerBoostWindows,
} from "features/game/lib/boostWindows";
import { useNodeTimer } from "features/game/lib/useNodeTimer";
import { requestFlowerHarvest } from "features/game/actions/requestFlowerHarvest";

interface Props {
  id: string;
}

const FlowerCongratulations: React.FC<{ flowerName: FlowerName }> = ({
  flowerName,
}) => (
  <div
    id="congratulations"
    className="absolute -top-1 left-1/2 -translate-x-1/2 h-36 w-40 pointer-events-none"
  >
    {Array.from({ length: 7 }).map((_, i) => (
      <img
        key={`flower-${i + 1}`}
        src={ITEM_DETAILS[flowerName].image}
        alt="Flower"
        // Steal bee animations
        className={`absolute left-1/2 -translate-x-1/2 swarm-bee-${i + 1}`}
        style={{
          width: `${PIXEL_SCALE * 7}px`,
        }}
      />
    ))}
  </div>
);

const getGrowthStage = (
  growPercentage: number,
  dirty: boolean,
): FlowerGrowthStage => {
  // It's possible with boosts that the initial growth stage is not sprout.
  // Always render a sprout if the flower is dirt (i.e. data not from backend).
  if (dirty) return "sprout";

  return growPercentage >= 100
    ? "ready"
    : growPercentage >= 66
      ? "almost"
      : growPercentage >= 44
        ? "halfway"
        : "sprout";
};

const _flowers = (state: MachineState) => state.context.state.flowers;
const _biome = (state: MachineState) =>
  getCurrentBiome(state.context.state.island);
const _season = (state: MachineState) => state.context.state.season.season;

export const FlowerBed: React.FC<Props> = ({ id }) => {
  const { gameService } = useContext(Context);

  const flowers = useSelector(gameService, _flowers);
  const biome = useSelector(gameService, _biome);
  const season = useSelector(gameService, _season);

  const [showPlantModal, setShowPlantModal] = useState(false);

  const flowerBed = flowers.flowerBeds[id];

  if (!flowerBed.flower) {
    return (
      <>
        <div
          className="relative w-full h-full hover:img-highlight cursor-pointer"
          onClick={() => setShowPlantModal(true)}
        >
          <img
            src={FLOWER_VARIANTS(biome, season, "Red Pansy", "flower_bed")}
            className="absolute"
            style={{
              width: `${PIXEL_SCALE * 48}px`,
              bottom: 0,
            }}
          />
        </div>
        <Modal show={showPlantModal} onHide={() => setShowPlantModal(false)}>
          <FlowerBedModal id={id} onClose={() => setShowPlantModal(false)} />
        </Modal>
      </>
    );
  }

  const flower = flowerBed.flower;

  return <Flower flower={flower} id={id} />;
};

const _farmActivity = (state: MachineState) => state.context.state.farmActivity;
const _inventory = (state: MachineState) => state.context.state.inventory;
const _bumpkin = (state: MachineState) => state.context.state.bumpkin;
const _collectibles = (state: MachineState) => state.context.state.collectibles;
const _gameState = (state: MachineState) => state.context.state;
const _flowerBoostWindows = (state: MachineState) =>
  getFlowerBoostWindows(state.context.state);

const Flower: React.FC<{ flower: PlantedFlower; id: string }> = ({
  flower,
  id,
}) => {
  const { gameService, showTimers } = useContext(Context);
  const { t } = useAppTranslation();

  const [confirmHarvest, setConfirmHarvest] = useState<() => void>();
  const harvestLifetime = useRef<AbortController>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    harvestLifetime.current = controller;
    return () => controller.abort();
  }, []);
  const [showPopover, setShowPopover] = useState(false);
  const [showInstaGrowModal, setShowInstaGrowModal] = useState(false);

  const nodeRef = useRef<HTMLDivElement>(null);

  const farmActivity = useSelector(gameService, _farmActivity);
  const biome = useSelector(gameService, _biome);
  const season = useSelector(gameService, _season);
  const bumpkin = useSelector(gameService, _bumpkin);
  const collectibles = useSelector(gameService, _collectibles);
  // Live windowed flower-growth speed boosts (Blossom Hourglass, Moth Shrine).
  // Only re-renders when the windows actually change, so the countdown reacts to
  // boosters placed/expired mid-grow.
  const flowerBoostWindows = useSelector(
    gameService,
    _flowerBoostWindows,
    areBoostWindowsEqual,
  );

  const growSeconds = FLOWER_SEEDS[FLOWERS[flower.name].seed].plantSeconds;
  const growTimeMs = growSeconds * 1000;

  const baseDurationMs = flower.baseDurationMs ?? growTimeMs;
  const startedAt = flower.plantedAt;

  // `secondsLeft` is the remaining WORK: it drives the growth stage and the
  // progress fill — work does not drain at wall-clock rate while a boost window
  // is running. `countdownSeconds` is the reading shown. Insta-grow is priced
  // from `readyAt - now`, as instaGrowFlower charges, which also counts weather
  // that has not begun.
  const {
    now,
    readyAt,
    workLeftSeconds: secondsLeft,
    countdownSeconds,
  } = useNodeTimer({
    startedAt,
    baseDurationMs,
    windows: flowerBoostWindows,
  });
  // `boostedTime` is pre-lift banked WORK, folded into the denominator so the bar
  // retains its fill across a landscaping lift instead of snapping backward.
  const totalSeconds = (baseDurationMs + (flower.boostedTime ?? 0)) / 1000;
  // Guard the zero-duration case (an insta-grown windowed flower has
  // baseDurationMs === 0): 0 / 0 would be NaN, which makes getGrowthStage fall
  // through to "sprout" for a flower that is actually ready.
  const growPercentage =
    totalSeconds <= 0
      ? 100
      : 100 - (Math.max(secondsLeft, 0) / totalSeconds) * 100;

  const isGrowing = secondsLeft > 0;

  const popoverVisible = showPopover && isGrowing && !flower.dirty;

  // Elevate the tile's MapPlacement ancestor while the popover is visible so it
  // renders above sibling flower beds / decorations. Each MapPlacement is its
  // own depth-sorted stacking context, so the inner z-50 popover would otherwise
  // be painted over by later-rendered tiles. Mirrors MovableComponent's
  // selection elevation; the original z-index is restored on hide.
  useEffect(() => {
    if (!popoverVisible) return;
    const mapPlacement = nodeRef.current?.closest<HTMLElement>(
      "[data-map-placement]",
    );
    if (!mapPlacement) return;
    const originalZIndex = mapPlacement.style.zIndex;
    mapPlacement.style.zIndex = "10000";
    return () => {
      mapPlacement.style.zIndex = originalZIndex;
    };
  }, [popoverVisible]);

  const stage = getGrowthStage(growPercentage, !!flower.dirty);

  const hasHarvestedBefore = !!farmActivity[`${flower.name} Harvested`];

  const handlePlotClick = () => {
    if (isGrowing) {
      setShowInstaGrowModal(true);
      return;
    }

    const lifetime = harvestLifetime.current;
    if (!lifetime) return;
    void requestFlowerHarvest(
      gameService,
      id,
      (confirm) => setConfirmHarvest(() => confirm),
      lifetime.signal,
    );
  };

  const handleCongratulationsClose = () => {
    setConfirmHarvest(undefined);
    confirmHarvest?.();
  };

  const closeInstaGrowModal = () => setShowInstaGrowModal(false);
  return (
    <>
      <div
        ref={nodeRef}
        className="relative w-full h-full cursor-pointer hover:img-highlight"
        onClick={handlePlotClick}
        onMouseEnter={() => setShowPopover(true)}
        onMouseLeave={() => setShowPopover(false)}
      >
        <img
          src={FLOWER_VARIANTS(biome, season, flower.name, stage)}
          className="absolute"
          style={{
            width: `${PIXEL_SCALE * 48}px`,
            bottom: 0,
          }}
        />
        {flower && isGrowing && !flower.dirty && (
          <div
            className="flex justify-center absolute w-full pointer-events-none"
            style={{
              top: `${PIXEL_SCALE * -18}px`,
            }}
          >
            <TimerPopover
              image={
                hasHarvestedBefore
                  ? ITEM_DETAILS[flower.name].image
                  : SUNNYSIDE.icons.search
              }
              description={
                hasHarvestedBefore
                  ? getTranslatedItemName(flower.name)
                  : t("unknown")
              }
              showPopover={showPopover}
              timeLeft={countdownSeconds}
            />
          </div>
        )}

        {showTimers && isGrowing && (
          <div
            className="absolute"
            style={{
              bottom: `${PIXEL_SCALE * 3}px`,
              left: `${PIXEL_SCALE * 16}px`,
              width: `${PIXEL_SCALE * 16}px`,
            }}
          >
            <ProgressBar
              percentage={growPercentage}
              seconds={!flower.dirty ? countdownSeconds : undefined}
              type="progress"
              formatLength="short"
            />
          </div>
        )}
      </div>

      <Modal show={!!confirmHarvest}>
        <FlowerCongratulationsPanel
          flower={flower}
          onClose={handleCongratulationsClose}
        />
      </Modal>

      <Modal show={showInstaGrowModal} onHide={closeInstaGrowModal}>
        <FlowerInstaGrowPanel
          id={id}
          flower={flower}
          countdownSeconds={Math.max((readyAt - now) / 1000, 0)}
          onClose={closeInstaGrowModal}
        />
      </Modal>
    </>
  );
};

/**
 * The discovery / mutant-reward pages shown before a first (or rewarded)
 * flower harvest. Exported for the Phaser farm [farmEngine FarmModals].
 * `onClose` is the OK press; the caller harvests.
 */
export const FlowerCongratulationsPanel: React.FC<{
  flower: PlantedFlower;
  onClose: () => void;
}> = ({ flower, onClose }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const gameState = useSelector(gameService, _gameState);
  const [congratulationsPage, setCongratulationsPage] = useState(0);

  const hasHarvestedBefore =
    !!gameState.farmActivity[`${flower.name} Harvested`];
  const reward = flower.reward;

  return (
    <Panel className="relative space-y-1" bumpkinParts={NPC_WEARABLES.poppy}>
      {congratulationsPage === 0 && (
        <SpeakingText
          message={[
            {
              text: getCongratulationsMessage({
                isNewFlower: !hasHarvestedBefore,
                isMutantFlower: !!reward,
              }),
            },
          ]}
          onClose={() => setCongratulationsPage(1)}
        />
      )}
      {congratulationsPage === 1 && (
        <div className="flex flex-col justify-center items-center space-y-2">
          {!hasHarvestedBefore && (
            <div className="flex flex-col justify-center items-center">
              <Label type="warning" icon={SUNNYSIDE.icons.search}>
                {t("new.species")}
              </Label>
              <span className="text-sm mb-2">{flower.name}</span>
              <img
                src={ITEM_DETAILS[flower.name]?.image}
                className="h-12 mb-2"
              />
              <span className="text-xs text-center mb-2">
                {ITEM_DETAILS[flower.name].description}
              </span>
            </div>
          )}
          {!!reward && (
            <div className="flex flex-col justify-center items-center">
              <Label type="warning" icon={chest}>
                {t("reward")}
              </Label>
              {(reward.items ?? []).map((item) => {
                const boost = COLLECTIBLE_BUFF_LABELS[item.name]?.(gameState);

                return (
                  <>
                    <span className="text-sm mb-2">{item.name}</span>
                    <img
                      src={ITEM_DETAILS[item.name]?.image}
                      className="h-12 mb-2"
                    />
                    <span className="text-xs text-center mb-2">
                      {getItemDescription({
                        item: item.name,
                        game: gameState,
                      })}
                    </span>
                    {boost && (
                      <div className="flex flex-col gap-1">
                        {boost.map(
                          (
                            {
                              labelType,
                              boostTypeIcon,
                              boostedItemIcon,
                              shortDescription,
                            },
                            index,
                          ) => (
                            <Label
                              key={index}
                              type={labelType}
                              icon={boostTypeIcon}
                              secondaryIcon={boostedItemIcon}
                              className="mb-1"
                            >
                              {shortDescription}
                            </Label>
                          ),
                        )}
                      </div>
                    )}
                  </>
                );
              })}
            </div>
          )}
          <Button onClick={onClose}>{t("ok")}</Button>
        </div>
      )}
      <FlowerCongratulations flowerName={flower.name} />
    </Panel>
  );
};

/**
 * Insta-grow a growing flower with Obsidian, priced from the wall-clock
 * countdown. Exported for the Phaser farm [farmEngine FarmModals].
 */
export const FlowerInstaGrowPanel: React.FC<{
  id: string;
  flower: PlantedFlower;
  countdownSeconds: number;
  onClose: () => void;
}> = ({ id, flower, countdownSeconds, onClose }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const farmActivity = useSelector(gameService, _farmActivity);
  const inventory = useSelector(gameService, _inventory);
  const [showConfirm, setShowConfirm] = useState(false);

  const hasHarvestedBefore = !!farmActivity[`${flower.name} Harvested`];
  const instaGrowCost = calculateInstaGrowCost(countdownSeconds);
  const playerObsidian = inventory.Obsidian ?? new Decimal(0);

  const closeInstaGrowModal = () => {
    setShowConfirm(false);
    onClose();
  };

  const handleInstaGrow = () => {
    gameService.send({
      type: "flower.instaGrown",
      id,
    });
    playActionSound("speed_up");
    closeInstaGrowModal();
  };

  return (
    <CloseButtonPanel
      onClose={closeInstaGrowModal}
      bumpkinParts={NPC_WEARABLES["poppy"]}
    >
      <div className="p-1 flex flex-col gap-1">
        <div className="flex flex-col gap-1 sm:flex-row sm:gap-2">
          <Label type="vibrant">{t("instaGrow")}</Label>
          <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
            {t("instaGrow.timeRemaining", {
              time: secondsToString(countdownSeconds, { length: "medium" }),
            })}
          </Label>
        </div>
        <p className="text-sm my-1 pl-0.5">
          {t("instaGrow.description", {
            project: hasHarvestedBefore ? flower.name : "flower",
          })}
        </p>
        <div className="flex justify-start">
          <RequirementLabel
            item="Obsidian"
            requirement={instaGrowCost}
            type="item"
            balance={playerObsidian}
          />
        </div>
      </div>
      {showConfirm ? (
        <div className="flex justify-between gap-1">
          <Button onClick={() => setShowConfirm(false)}>{t("cancel")}</Button>
          <Button
            onClick={handleInstaGrow}
            disabled={!playerObsidian.gte(instaGrowCost)}
          >
            {t("confirm")}
          </Button>
        </div>
      ) : (
        <Button
          onClick={() => setShowConfirm(true)}
          disabled={!playerObsidian.gte(instaGrowCost)}
        >
          {t("instaGrow")}
        </Button>
      )}
    </CloseButtonPanel>
  );
};

const getCongratulationsMessage = ({
  isNewFlower,
  isMutantFlower,
}: {
  isNewFlower: boolean;
  isMutantFlower: boolean;
}) => {
  // It's possible to discover a new flower, and a mutant in the same pull.
  // In this case, we want to show a message for both.
  if (isNewFlower && isMutantFlower)
    return translate("flowerBed.newSpecies.superLucky");

  if (isMutantFlower) return translate("flowerBed.newSpecies.mutant");

  return translate("flowerBed.newSpecies.discovered");
};
