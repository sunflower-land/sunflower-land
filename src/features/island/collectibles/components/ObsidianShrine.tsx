import React, { useContext, useState } from "react";
import classNames from "classnames";

import { PIXEL_SCALE } from "features/game/lib/constants";
import type { CollectibleProps } from "../Collectible";
import type { PlaceableLocation } from "features/game/types/collectibles";
import { SUNNYSIDE } from "assets/sunnyside";
import { ProgressBar } from "components/ui/ProgressBar";
import { Context } from "features/game/GameProvider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Label } from "components/ui/Label";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import {
  EXPIRY_COOLDOWNS,
  getCollectibleExpiry,
  getCollectiblesAcrossLocations,
} from "features/game/lib/collectibleBuilt";
import { TemporaryCollectibleModal } from "features/game/components/TemporaryCollectibleModal";
import { Modal } from "components/ui/Modal";
import { Button } from "components/ui/Button";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { useSelector } from "@xstate/react";
import type { SeedName } from "features/game/types/seeds";
import type { CropSeedName } from "features/game/types/crops";
import { SEASONAL_SEEDS, SEEDS } from "features/game/types/seeds";
import type { CropName } from "features/game/types/crops";
import {
  CHAPTER_CROP_WEEK_SEED,
  hasChapterCropWeekAccess,
} from "features/game/types/chapterCropWeek";
import { Box } from "components/ui/Box";
import { Decimal } from "decimal.js-light";
import type {
  CropPlot,
  GameState,
  InventoryItemName,
  Reward,
} from "features/game/types/game";
import { secondsToString } from "lib/utils/time";
import { getCropPlotTime } from "features/game/events/landExpansion/plant";
import { projectSeconds } from "features/game/lib/timerDisplay";
import { getSeedBoostWindows } from "features/game/lib/seedBoostWindows";
import { getAvailablePlots } from "features/game/events/landExpansion/bulkPlant";
import {
  bulkHarvest,
  getCropsToHarvest,
} from "features/game/events/landExpansion/bulkHarvest";
import { getReward } from "features/game/events/landExpansion/harvest";
import { getPlotsToFertilise } from "features/game/events/landExpansion/bulkFertilisePlot";
import {
  CROP_COMPOST,
  type CropCompostName,
  FRUIT_COMPOST,
  type FruitCompostName,
  GREENHOUSE_COMPOST,
  type GreenhouseCompostName,
} from "features/game/types/composters";
import { isGreenhouseReady } from "features/game/events/landExpansion/greenhouseReadiness";
import { useCountdown } from "lib/utils/hooks/useCountdown";
import { useNow } from "lib/utils/hooks/useNow";
import { useVisiting } from "lib/utils/visitUtils";
import { RenewPetShrine } from "features/game/components/RenewPetShrine";
import { PET_SHRINE_DIMENSIONS_STYLES } from "./PetShrine";
import { selectGameState, selectVerified } from "features/game/lib/gameMachine";
import { isSeasonedPlayer } from "features/game/lib/seasonedPlayer";
import { ChestReward } from "features/island/common/chest-reward/ChestReward";
import type { FarmActivityName } from "features/game/types/farmActivity";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import { isWearableActive } from "features/game/lib/wearables";

/**
 * Yield is rolled at harvest time (PRNG + AOE), so dry-run the real event and
 * diff the inventory to show exactly what Harvest All will give.
 */
const getCropYields = ({
  state,
  readyCrops,
  now,
  farmId,
}: {
  state: GameState;
  readyCrops: Record<CropName, number>;
  now: number;
  farmId: number;
}): Record<CropName, number> => {
  try {
    const harvested = bulkHarvest({
      state,
      action: { type: "crops.bulkHarvested" },
      createdAt: now,
      farmId,
    });

    return (Object.keys(readyCrops) as CropName[]).reduce(
      (yields, crop) => {
        const before = state.inventory[crop] ?? new Decimal(0);
        const after = harvested.inventory[crop] ?? new Decimal(0);
        yields[crop] = after.sub(before).toNumber();
        return yields;
      },
      {} as Record<CropName, number>,
    );
  } catch {
    // Fall back to the plot count if the dry run fails
    return readyCrops;
  }
};

type AnyCompostName =
  | CropCompostName
  | FruitCompostName
  | GreenhouseCompostName;

const SEED_STORAGE_KEY = "obsidianShrineSeed";
const FERTILISER_STORAGE_KEY = "obsidianShrineFertiliser";

export const ObsidianShrine: React.FC<CollectibleProps> = ({
  createdAt,
  id,
  location,
}) => {
  const { t } = useAppTranslation();
  const { gameService, showTimers, showAnimations } = useContext(Context);
  const { isVisiting } = useVisiting();
  const [showRenewalModal, setShowRenewalModal] = useState(false);
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [show, setShow] = useState(false);
  const [reward, setReward] = useState<Reward>();

  const state = useSelector(gameService, selectGameState);

  // Read the placement so any time bought via `collectible.extended` is included
  // in the countdown rather than the shrine appearing to expire early.
  const placed = getCollectiblesAcrossLocations(state, "Obsidian Shrine").find(
    (collectible) => collectible.id === id,
  );
  const extendedMs = placed?.extendedMs ?? 0;
  const expiresAt = getCollectibleExpiry({
    name: "Obsidian Shrine",
    collectible: placed ?? { createdAt },
  });
  const { totalSeconds: secondsToExpire } = useCountdown(expiresAt);
  const durationSeconds =
    ((EXPIRY_COOLDOWNS["Obsidian Shrine"] ?? 0) + extendedMs) / 1000;
  const percentage = 100 - (secondsToExpire / durationSeconds) * 100;
  const hasExpired = secondsToExpire <= 0;
  const canExtend = !isVisiting && !!placed;

  const now = useNow({ live: !hasExpired, autoEndAt: expiresAt });

  const verified = useSelector(gameService, selectVerified);
  const farmId = useSelector(gameService, (s) => s.context.farmId);
  const isSeasoned = isSeasonedPlayer({ game: state, verified, now });

  const availablePlots = getAvailablePlots(state, now);
  const { readyCrops, readyPlots } = getCropsToHarvest(state, now);
  const hasReadyCrops = Object.keys(readyCrops).length > 0;

  const combinedReward = (() => {
    const rewardItems: Partial<Record<InventoryItemName, Decimal>> = {};
    let coins = 0;
    let hasReward = false;
    const counters: Partial<Record<FarmActivityName, number>> = {};

    Object.values(readyPlots).forEach((plot) => {
      const crop = plot.crop;
      if (!crop) return;

      const activityKey = `${crop.name} Harvested` as FarmActivityName;
      if (counters[activityKey] === undefined) {
        counters[activityKey] = state.farmActivity?.[activityKey] ?? 0;
      }

      let plotReward = crop.reward;
      if (!plotReward) {
        const { reward } = getReward({
          crop: crop.name,
          skills: state.bumpkin?.skills ?? {},
          prngArgs: { farmId, counter: counters[activityKey] ?? 0 },
        });
        plotReward = reward;
      }

      counters[activityKey] = (counters[activityKey] ?? 0) + 1;

      if (!plotReward) return;
      hasReward = true;

      if (plotReward.items) {
        plotReward.items.forEach((item) => {
          const current = rewardItems[item.name] ?? new Decimal(0);
          rewardItems[item.name] = current.add(item.amount);
        });
      }

      if (plotReward.coins) coins += plotReward.coins;
    });

    if (!hasReward) return undefined;

    const items = Object.entries(rewardItems).map(([name, amount]) => ({
      name: name as InventoryItemName,
      amount: amount.toNumber(),
    }));

    const combined: Reward = {};
    if (items.length > 0) combined.items = items;
    if (coins > 0) combined.coins = coins;
    return combined;
  })();

  const cropYields =
    show && hasReadyCrops
      ? getCropYields({ state, readyCrops, now, farmId })
      : readyCrops;

  const doHarvestAll = () => {
    gameService.send({ type: "crops.bulkHarvested" });
  };

  const harvestAll = () => {
    if (!isSeasoned && combinedReward) {
      setReward(combinedReward);
      return;
    }
    doHarvestAll();
  };

  const handleRenewClick = () => setShowRenewalModal(true);
  const shrineDimensions = PET_SHRINE_DIMENSIONS_STYLES["Obsidian Shrine"];

  if (hasExpired) {
    return (
      <>
        <div
          onClick={isVisiting ? undefined : handleRenewClick}
          className="absolute"
          style={{ ...shrineDimensions, bottom: 0 }}
        >
          <img
            src={ITEM_DETAILS["Obsidian Shrine"].image}
            style={{
              ...shrineDimensions,
              bottom: 0,
              filter: "grayscale(100%)",
            }}
            className="absolute cursor-pointer"
            alt={"Obsidian Shrine"}
          />
        </div>
        {showTimers && (
          <div
            className="absolute left-1/2"
            style={{
              width: `${PIXEL_SCALE * 15}px`,
              transform: "translateX(-50%)",
              bottom: `${PIXEL_SCALE * -3}px`,
            }}
          >
            <ProgressBar
              seconds={secondsToExpire}
              formatLength="medium"
              type="error"
              percentage={percentage}
            />
          </div>
        )}
        <div
          className="flex justify-center absolute w-full pointer-events-none z-30"
          style={{
            top: `${PIXEL_SCALE * -20}px`,
          }}
        >
          <img
            src={SUNNYSIDE.icons.expression_alerted}
            className={showAnimations ? "ready" : ""}
            style={{
              width: `${PIXEL_SCALE * 4}px`,
            }}
          />
        </div>
        <RenewPetShrine
          show={showRenewalModal}
          onHide={() => setShowRenewalModal(false)}
          name={"Obsidian Shrine"}
          id={id}
          location={location}
        />
      </>
    );
  }

  const close = () => {
    setShow(false);
    setReward(undefined);
  };

  return (
    <>
      <div
        onClick={isVisiting ? undefined : () => setShow(true)}
        className={classNames("absolute", {
          "cursor-pointer hover:img-highlight": !isVisiting,
        })}
        style={{ ...shrineDimensions, bottom: 0 }}
      >
        <img
          src={ITEM_DETAILS["Obsidian Shrine"].image}
          style={{ ...shrineDimensions, bottom: 0 }}
          className="absolute cursor-pointer"
          alt={"Obsidian Shrine"}
        />
        {showTimers && (
          <div
            className="absolute left-1/2"
            style={{
              width: `${PIXEL_SCALE * 15}px`,
              transform: "translateX(-50%)",
              bottom: `${PIXEL_SCALE * -3}px`,
            }}
          >
            <ProgressBar
              seconds={secondsToExpire}
              formatLength="medium"
              type={"progress"}
              percentage={percentage}
            />
          </div>
        )}
      </div>

      <Modal show={show} onHide={close}>
        <OuterPanel>
          <div className="flex items-center justify-between flex-wrap gap-1 px-1 mb-1">
            <Label type="default" icon={ITEM_DETAILS["Obsidian Shrine"].image}>
              {getTranslatedItemName("Obsidian Shrine")}
            </Label>
            <div className="flex items-center gap-1">
              <Label type="info" secondaryIcon={SUNNYSIDE.icons.stopwatch}>
                {t("time.remaining", {
                  time: secondsToString(secondsToExpire, {
                    length: "medium",
                    isShortFormat: true,
                    removeTrailingZeros: true,
                  }),
                })}
              </Label>
              {canExtend && (
                <Button
                  className="w-auto h-8 px-2 text-xs"
                  onClick={() => setShowExtendModal(true)}
                >
                  {t("extend")}
                </Button>
              )}
            </div>
          </div>

          {reward ? (
            <InnerPanel>
              <ChestReward
                inline
                collectedItem={undefined}
                reward={reward}
                onCollected={(success) => {
                  setReward(undefined);
                  if (success) doHarvestAll();
                }}
                onOpen={() => {
                  // No-op - reward is applied in bulk harvest, this is just for the chest animation
                }}
              />
            </InnerPanel>
          ) : hasReadyCrops ? (
            <HarvestSection
              readyCrops={readyCrops}
              cropYields={cropYields}
              onHarvest={harvestAll}
            />
          ) : availablePlots.length > 0 ? (
            <PlantSection state={state} availablePlots={availablePlots} />
          ) : (
            <FertiliseSection state={state} />
          )}
        </OuterPanel>
      </Modal>

      <TemporaryCollectibleModal
        show={showExtendModal}
        onHide={() => setShowExtendModal(false)}
        name="Obsidian Shrine"
        id={id}
        location={location}
        expiresAt={expiresAt}
        canExtend={canExtend}
      />

      {hasReadyCrops && (
        <img
          src={SUNNYSIDE.icons.expression_alerted}
          className="absolute animate-float z-10 left-4 -top-12"
          style={{
            width: `${PIXEL_SCALE * 4}px`,
          }}
        />
      )}
    </>
  );
};

const SectionHeader: React.FC<{
  icon: string;
  title: string;
  status?: React.ReactNode;
}> = ({ icon, title, status }) => (
  <div className="flex items-center justify-between flex-wrap gap-1 mb-2">
    <Label type="default" icon={icon}>
      {title}
    </Label>
    {status}
  </div>
);

const HarvestSection: React.FC<{
  readyCrops: Record<CropName, number>;
  cropYields: Record<CropName, number>;
  onHarvest: () => void;
}> = ({ readyCrops, cropYields, onHarvest }) => {
  const { t } = useAppTranslation();
  const totalReady = Object.values(readyCrops).reduce((s, n) => s + n, 0);
  const hasReady = totalReady > 0;

  return (
    <InnerPanel>
      <SectionHeader
        icon={SUNNYSIDE.icons.seeds}
        title={t("obsidianShrine.section.harvest")}
        status={
          <Label type={hasReady ? "success" : "default"}>
            {t("obsidianShrine.crops.ready", { count: totalReady })}
          </Label>
        }
      />
      {hasReady ? (
        <>
          <div className="flex flex-wrap gap-1">
            {Object.entries(readyCrops).map(([crop, count]) => (
              <Box
                key={crop}
                image={ITEM_DETAILS[crop as CropName].image}
                count={new Decimal(cropYields[crop as CropName] ?? count)}
              />
            ))}
          </div>
          <Button onClick={onHarvest} className="mt-2">
            {t("obsidianShrine.harvest")}
          </Button>
        </>
      ) : (
        <p className="text-xs px-1 py-2">{t("obsidianShrine.noCrops")}</p>
      )}
    </InnerPanel>
  );
};

/**
 * The grow time to show for the seed about to be bulk-planted. A live speed
 * window isn't folded into `getCropPlotTime`, so project it the way the other
 * pre-action panels do: the real "plant now → ready in X", which credits only
 * the part of the grow the booster still covers.
 */
const getPlantTime = ({
  selectedSeed,
  state,
  createdAt,
}: {
  selectedSeed: CropSeedName;
  state: GameState;
  createdAt: number;
}) => {
  const yields = SEEDS[selectedSeed as SeedName].yield;

  const { time } = getCropPlotTime({
    crop: yields as CropName,
    game: state,
    createdAt,
  });

  return projectSeconds({
    seconds: time,
    windows: getSeedBoostWindows(state, selectedSeed),
    at: createdAt,
  });
};

const PlantSection: React.FC<{
  state: GameState;
  availablePlots: [string, CropPlot][];
}> = ({ state, availablePlots }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const now = useNow({ live: true });

  const [selectedSeed, setSelectedSeed] = useState<CropSeedName | null>(
    () => localStorage.getItem(SEED_STORAGE_KEY) as CropSeedName | null,
  );

  const seasonalSeeds = SEASONAL_SEEDS[state.season.season].filter(
    (seed) => SEEDS[seed].plantingSpot === "Crop Plot",
  ) as CropSeedName[];

  // Include the limited-time Chapter Crop Week seed (Crystal Leaf) while the event
  // is active (admin testers get early access), even though it is not part of
  // the current season.
  const plantableSeeds: CropSeedName[] = hasChapterCropWeekAccess(state, now)
    ? [...seasonalSeeds, CHAPTER_CROP_WEEK_SEED as CropSeedName]
    : seasonalSeeds;

  const availableSeeds = plantableSeeds.reduce(
    (acc, seed) => {
      const amount = state.inventory[seed] ?? new Decimal(0);
      if (amount.greaterThan(0)) {
        acc[seed] = amount.toNumber();
      }
      return acc;
    },
    {} as Record<CropSeedName, number>,
  );

  const effectiveSeed: CropSeedName | null =
    selectedSeed && selectedSeed in availableSeeds
      ? selectedSeed
      : ((Object.keys(availableSeeds)[0] as CropSeedName | undefined) ?? null);

  const plantSeconds = effectiveSeed
    ? getPlantTime({
        selectedSeed: effectiveSeed,
        state,
        createdAt: now,
      })
    : undefined;

  const selectSeed = (seed: CropSeedName) => {
    localStorage.setItem(SEED_STORAGE_KEY, seed);
    setSelectedSeed(seed);
  };

  const plantAll = () => {
    if (!effectiveSeed) return;

    gameService.send({
      type: "seeds.bulkPlanted",
      seed: effectiveSeed,
    });
    const updatedState = gameService.getSnapshot();

    const remainingPlots = getAvailablePlots(updatedState.context.state, now);
    if (remainingPlots.length === 0) {
      const game = updatedState.context.state;
      const hasWings =
        isWearableActive({ game, name: "Angel Wings" }) ||
        isWearableActive({ game, name: "Devil Wings" });
      if (hasWings) gameService.send({ type: "SAVE" });
    }
  };

  const hasSeeds = Object.keys(availableSeeds).length > 0;
  const plotsCount = availablePlots.length;

  return (
    <InnerPanel>
      <SectionHeader
        icon={SUNNYSIDE.icons.plant}
        title={t("obsidianShrine.section.plant")}
        status={
          <Label type={plotsCount > 0 ? "info" : "default"}>
            {t("obsidianShrine.plots.empty", { count: plotsCount })}
          </Label>
        }
      />

      {!hasSeeds ? (
        <p className="text-xs px-1 py-2">{t("obsidianShrine.noSeeds")}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1">
            {Object.entries(availableSeeds).map(([seed, count]) => (
              <Box
                key={seed}
                image={
                  ITEM_DETAILS[SEEDS[seed as SeedName]?.yield as CropName]
                    ?.image
                }
                onClick={() => selectSeed(seed as CropSeedName)}
                isSelected={effectiveSeed === seed}
                count={new Decimal(count)}
              />
            ))}
          </div>
          {effectiveSeed && plantSeconds !== undefined && (
            <div className="flex flex-wrap justify-between gap-1 my-2 px-1">
              <Label
                type="default"
                icon={
                  ITEM_DETAILS[SEEDS[effectiveSeed].yield as CropName]?.image
                }
              >
                {getTranslatedItemName(effectiveSeed)}
              </Label>
              <Label type="info" secondaryIcon={SUNNYSIDE.icons.stopwatch}>
                {secondsToString(plantSeconds, {
                  length: "medium",
                  removeTrailingZeros: true,
                })}
              </Label>
            </div>
          )}
          <Button
            onClick={plantAll}
            disabled={!effectiveSeed || plotsCount === 0}
            className="mt-2"
          >
            {plotsCount === 0
              ? t("obsidianShrine.noPlots")
              : effectiveSeed
                ? t("obsidianShrine.plant", {
                    seed: getTranslatedItemName(effectiveSeed),
                  })
                : t("obsidianShrine.selectSeed")}
          </Button>
        </>
      )}
    </InnerPanel>
  );
};

const getOwnedFertilisers = (state: GameState): AnyCompostName[] => {
  const all: AnyCompostName[] = [
    ...(Object.keys(CROP_COMPOST) as CropCompostName[]),
    ...(Object.keys(FRUIT_COMPOST) as FruitCompostName[]),
    ...(Object.keys(GREENHOUSE_COMPOST) as GreenhouseCompostName[]),
  ];
  return all.filter((name) =>
    (state.inventory[name] ?? new Decimal(0)).greaterThan(0),
  );
};

const getEligibleGreenhousePotIds = (
  state: GameState,
  now: number,
): number[] => {
  return Object.entries(state.greenhouse.pots)
    .filter(([, pot]) => {
      if (!pot || pot.fertiliser) return false;
      if (isGreenhouseReady(now, pot, state)) {
        return false;
      }
      return true;
    })
    .map(([id]) => Number(id));
};

const getEligibleCount = (
  state: GameState,
  fertiliser: AnyCompostName,
  now: number,
): number => {
  if (fertiliser in CROP_COMPOST) {
    return getPlotsToFertilise(state, now).length;
  }
  if (fertiliser in GREENHOUSE_COMPOST) {
    return getEligibleGreenhousePotIds(state, now).length;
  }
  return Object.values(state.fruitPatches).filter((patch) => !patch.fertiliser)
    .length;
};

const FertiliseSection: React.FC<{
  state: GameState;
}> = ({ state }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const now = useNow({ live: true });

  const [selectedFertiliser, setSelectedFertiliser] =
    useState<AnyCompostName | null>(
      () =>
        localStorage.getItem(FERTILISER_STORAGE_KEY) as AnyCompostName | null,
    );

  const ownedFertilisers = getOwnedFertilisers(state);

  const effectiveFertiliser: AnyCompostName | null =
    selectedFertiliser && ownedFertilisers.includes(selectedFertiliser)
      ? selectedFertiliser
      : (ownedFertilisers[0] ?? null);

  const selectFertiliser = (name: AnyCompostName) => {
    localStorage.setItem(FERTILISER_STORAGE_KEY, name);
    setSelectedFertiliser(name);
  };

  const eligibleCount = effectiveFertiliser
    ? getEligibleCount(state, effectiveFertiliser, now)
    : 0;
  const ownedCount = effectiveFertiliser
    ? (state.inventory[effectiveFertiliser] ?? new Decimal(0)).toNumber()
    : 0;

  const applyAll = () => {
    if (!effectiveFertiliser || eligibleCount === 0 || ownedCount === 0) return;

    if (effectiveFertiliser in CROP_COMPOST) {
      gameService.send({
        type: "plots.bulkFertilised",
        fertiliser: effectiveFertiliser as CropCompostName,
      });
    } else if (effectiveFertiliser in GREENHOUSE_COMPOST) {
      let remaining = ownedCount;
      for (const id of getEligibleGreenhousePotIds(state, now)) {
        if (remaining === 0) break;
        gameService.send({
          type: "greenhouse.fertilised",
          id,
          fertiliser: effectiveFertiliser as GreenhouseCompostName,
        });
        remaining -= 1;
      }
    } else {
      let remaining = ownedCount;
      for (const [id, patch] of Object.entries(state.fruitPatches)) {
        if (remaining === 0) break;
        if (!patch.fertiliser) {
          gameService.send({
            type: "fruitPatch.fertilised",
            patchID: id,
            fertiliser: effectiveFertiliser as FruitCompostName,
          });
          remaining -= 1;
        }
      }
    }
  };

  const hasFertilisers = ownedFertilisers.length > 0;

  const buffs =
    effectiveFertiliser &&
    COLLECTIBLE_BUFF_LABELS[effectiveFertiliser]?.(state);

  const buttonLabel = !effectiveFertiliser
    ? t("obsidianShrine.selectFertiliser")
    : eligibleCount === 0 && effectiveFertiliser in CROP_COMPOST
      ? t("obsidianShrine.noEligiblePlots")
      : eligibleCount === 0 && effectiveFertiliser in FRUIT_COMPOST
        ? t("obsidianShrine.noEligiblePatches")
        : eligibleCount === 0 && effectiveFertiliser in GREENHOUSE_COMPOST
          ? t("obsidianShrine.noEligiblePots")
          : t("obsidianShrine.fertilise");

  return (
    <InnerPanel>
      <SectionHeader
        icon={ITEM_DETAILS["Sprout Mix"].image}
        title={t("obsidianShrine.section.fertilise")}
        status={
          effectiveFertiliser ? (
            <Label type={eligibleCount > 0 ? "info" : "default"}>
              {t("obsidianShrine.eligible", { count: eligibleCount })}
            </Label>
          ) : undefined
        }
      />

      {!hasFertilisers ? (
        <p className="text-xs px-1 py-2">{t("obsidianShrine.noFertilisers")}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1">
            {ownedFertilisers.map((name) => (
              <Box
                key={name}
                image={ITEM_DETAILS[name].image}
                onClick={() => selectFertiliser(name)}
                isSelected={effectiveFertiliser === name}
                count={state.inventory[name] ?? new Decimal(0)}
              />
            ))}
          </div>
          {effectiveFertiliser && (
            <div className="flex flex-wrap gap-1 my-2 px-1">
              <Label
                type="default"
                icon={ITEM_DETAILS[effectiveFertiliser].image}
              >
                {effectiveFertiliser}
              </Label>
              {buffs?.map((buff, index) => (
                <Label
                  key={`${effectiveFertiliser}-${index}`}
                  type={buff.labelType}
                  icon={buff.boostTypeIcon}
                  secondaryIcon={buff.boostedItemIcon}
                >
                  {buff.shortDescription}
                </Label>
              ))}
            </div>
          )}

          <Button
            onClick={applyAll}
            disabled={
              !effectiveFertiliser || eligibleCount === 0 || ownedCount === 0
            }
            className="mt-2"
          >
            {buttonLabel}
          </Button>
        </>
      )}
    </InnerPanel>
  );
};

/**
 * The active shrine's bulk-actions modal, extracted so the Phaser farm can
 * host it (same countdown label, harvest-all chest flow, and plant/fertilise
 * sections as the DOM component above).
 */
export const ObsidianShrineModal: React.FC<{
  show: boolean;
  onClose: () => void;
  createdAt: number;
  /** The placement — needed to read and buy extensions. */
  id?: string;
  location?: PlaceableLocation;
}> = ({ show, onClose, createdAt, id, location }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const { isVisiting } = useVisiting();
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [reward, setReward] = useState<Reward>();

  const state = useSelector(gameService, selectGameState);

  // Read the placement so any time bought via `collectible.extended` is included
  // in the countdown rather than the shrine appearing to expire early.
  const placed = getCollectiblesAcrossLocations(state, "Obsidian Shrine").find(
    (collectible) => collectible.id === id,
  );
  const expiresAt = getCollectibleExpiry({
    name: "Obsidian Shrine",
    collectible: placed ?? { createdAt },
  });
  const { totalSeconds: secondsToExpire } = useCountdown(expiresAt);
  const canExtend = !isVisiting && !!placed && !!id && !!location;
  const now = useNow({ live: secondsToExpire > 0, autoEndAt: expiresAt });

  const verified = useSelector(gameService, selectVerified);
  const farmId = useSelector(gameService, (s) => s.context.farmId);
  const isSeasoned = isSeasonedPlayer({ game: state, verified, now });

  const availablePlots = getAvailablePlots(state, now);
  const { readyCrops, readyPlots } = getCropsToHarvest(state, now);
  const hasReadyCrops = Object.keys(readyCrops).length > 0;

  const combinedReward = (() => {
    const rewardItems: Partial<Record<InventoryItemName, Decimal>> = {};
    let coins = 0;
    let hasReward = false;
    const counters: Partial<Record<FarmActivityName, number>> = {};

    Object.values(readyPlots).forEach((plot) => {
      const crop = plot.crop;
      if (!crop) return;

      const activityKey = `${crop.name} Harvested` as FarmActivityName;
      if (counters[activityKey] === undefined) {
        counters[activityKey] = state.farmActivity?.[activityKey] ?? 0;
      }

      let plotReward = crop.reward;
      if (!plotReward) {
        const { reward: generated } = getReward({
          crop: crop.name,
          skills: state.bumpkin?.skills ?? {},
          prngArgs: { farmId, counter: counters[activityKey] ?? 0 },
        });
        plotReward = generated;
      }

      counters[activityKey] = (counters[activityKey] ?? 0) + 1;

      if (!plotReward) return;
      hasReward = true;

      if (plotReward.items) {
        plotReward.items.forEach((item) => {
          const current = rewardItems[item.name] ?? new Decimal(0);
          rewardItems[item.name] = current.add(item.amount);
        });
      }

      if (plotReward.coins) coins += plotReward.coins;
    });

    if (!hasReward) return undefined;

    const items = Object.entries(rewardItems).map(([name, amount]) => ({
      name: name as InventoryItemName,
      amount: amount.toNumber(),
    }));

    const combined: Reward = {};
    if (items.length > 0) combined.items = items;
    if (coins > 0) combined.coins = coins;
    return combined;
  })();

  const cropYields =
    show && hasReadyCrops
      ? getCropYields({ state, readyCrops, now, farmId })
      : readyCrops;

  const doHarvestAll = () => {
    gameService.send({ type: "crops.bulkHarvested" });
  };

  const harvestAll = () => {
    if (!isSeasoned && combinedReward) {
      setReward(combinedReward);
      return;
    }
    doHarvestAll();
  };

  const close = () => {
    setReward(undefined);
    onClose();
  };

  return (
    <>
      <Modal show={show} onHide={close}>
        <OuterPanel>
          <div className="flex items-center justify-between flex-wrap gap-1 px-1 mb-1">
            <Label type="default" icon={ITEM_DETAILS["Obsidian Shrine"].image}>
              {getTranslatedItemName("Obsidian Shrine")}
            </Label>
            <div className="flex items-center gap-1">
              <Label type="info" secondaryIcon={SUNNYSIDE.icons.stopwatch}>
                {t("time.remaining", {
                  time: secondsToString(secondsToExpire, {
                    length: "medium",
                    isShortFormat: true,
                    removeTrailingZeros: true,
                  }),
                })}
              </Label>
              {canExtend && (
                <Button
                  className="w-auto h-8 px-2 text-xs"
                  onClick={() => setShowExtendModal(true)}
                >
                  {t("extend")}
                </Button>
              )}
            </div>
          </div>

          {reward ? (
            <InnerPanel>
              <ChestReward
                inline
                collectedItem={undefined}
                reward={reward}
                onCollected={(success) => {
                  setReward(undefined);
                  if (success) doHarvestAll();
                }}
                onOpen={() => {
                  // No-op - reward is applied in bulk harvest
                }}
              />
            </InnerPanel>
          ) : hasReadyCrops ? (
            <HarvestSection
              readyCrops={readyCrops}
              cropYields={cropYields}
              onHarvest={harvestAll}
            />
          ) : availablePlots.length > 0 ? (
            <PlantSection state={state} availablePlots={availablePlots} />
          ) : (
            <FertiliseSection state={state} />
          )}
        </OuterPanel>
      </Modal>

      {canExtend && (
        <TemporaryCollectibleModal
          show={showExtendModal}
          onHide={() => setShowExtendModal(false)}
          name="Obsidian Shrine"
          id={id}
          location={location}
          expiresAt={expiresAt}
          canExtend={canExtend}
        />
      )}
    </>
  );
};
