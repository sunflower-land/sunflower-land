import React, { useContext, useState } from "react";

import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import { Label } from "components/ui/Label";
import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";
import { SUNNYSIDE } from "assets/sunnyside";
import flowerBed from "assets/flowers/flower_bed_modal.png";
import { PIXEL_SCALE } from "features/game/lib/constants";
import classNames from "classnames";
import {
  FLOWERS,
  FLOWER_CROSS_BREED_AMOUNTS,
  FLOWER_CROSS_BREED_DETAILS,
  FLOWER_SEEDS,
  type FlowerCrossBreedName,
  type FlowerName,
  type FlowerSeedName,
} from "features/game/types/flowers";
import { getKeys } from "lib/object";
import { Context } from "features/game/GameProvider";
import { SquareIcon } from "components/ui/SquareIcon";
import { secondsToString } from "lib/utils/time";
import { getFlowerTime } from "features/game/events/landExpansion/plantFlower";
import { useNow } from "lib/utils/hooks/useNow";
import { playActionSound } from "lib/utils/actionSounds";
import type { GameState } from "features/game/types/game";
import {
  getPreActionDisplay,
  PRE_ACTION_TICK_MS,
} from "features/game/lib/timerDisplay";
import { getSeedBoostWindows } from "features/game/lib/seedBoostWindows";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { SEASONAL_SEEDS } from "features/game/types/seeds";
import { SEASON_ICONS } from "../buildings/components/building/market/SeasonalSeeds";
import { useSelector } from "@xstate/react";
import { useSound } from "lib/utils/hooks/useSound";

const isFlower = (name: FlowerCrossBreedName): name is FlowerName =>
  name in FLOWERS;

interface Props {
  id: string;
  onClose: () => void;
  /** Pre-fill both slots, e.g. from a recipe on the Recipes tab. */
  initialSeed?: FlowerSeedName;
  initialCrossbreed?: FlowerCrossBreedName;
  /** Called with what was planted, e.g. to remember it for the next bed. */
  onPlant?: (seed: FlowerSeedName, crossbreed: FlowerCrossBreedName) => void;
}

/**
 * The grow time to show for a seed the player is considering. A live speed
 * window isn't folded into `getFlowerTime`, so project the real "plant now →
 * ready in X" (which credits only the part of the grow the Blossom Hourglass
 * still covers).
 */
const useFlowerSeedTime = (state: GameState, seed?: FlowerSeedName) => {
  const now = useNow({ live: true, intervalMs: PRE_ACTION_TICK_MS });

  if (!seed) return { displaySeconds: 0 };

  return getPreActionDisplay({
    seconds: getFlowerTime(seed, state).seconds,
    baseSeconds: FLOWER_SEEDS[seed].plantSeconds,
    namedBoostCount: getFlowerTime(seed, state).boostsUsed.length,
    windows: getSeedBoostWindows(state, seed),
    at: now,
  });
};

export const FlowerBedContent: React.FC<Props> = ({
  id,
  onClose,
  initialSeed,
  initialCrossbreed,
  onPlant,
}) => {
  const { t } = useAppTranslation();
  const button = useSound("button");
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, (state) => state.context.state);
  const { inventory, flowers } = state;

  const [selecting, setSelecting] = useState<"seed" | "crossbreed" | null>(
    initialSeed ? "crossbreed" : "seed",
  );
  const [seed, setSeed] = useState<FlowerSeedName | undefined>(initialSeed);

  const [crossbreed, setCrossBreed] = useState<
    FlowerCrossBreedName | undefined
  >(initialCrossbreed);
  const selectedSeedTime = useFlowerSeedTime(state, seed);

  const selectSeed = (name: FlowerSeedName) => {
    setSeed(name);
    const hasSelectedSeed = inventory[name]?.gte(1);

    if (!crossbreed && hasSelectedSeed) setSelecting("crossbreed");
    if (crossbreed && !FLOWER_CROSS_BREED_AMOUNTS[name][crossbreed]) {
      if (hasSelectedSeed) setSelecting("crossbreed");
      setCrossBreed(undefined);
    }
  };

  const selectCrossBreed = (name: FlowerCrossBreedName) => {
    setCrossBreed(name);
    if (!seed) setSelecting("seed");
  };

  const handleBack = () => {
    setSelecting("seed");
    setSeed(undefined);
    setCrossBreed(undefined);
  };

  const plant = () => {
    gameService.send({
      type: "flower.planted",
      id,
      seed: seed as FlowerSeedName,
      crossbreed: crossbreed as FlowerCrossBreedName,
    });
    playActionSound("plant");
    onPlant?.(seed as FlowerSeedName, crossbreed as FlowerCrossBreedName);
    onClose();
  };

  const seedFlowers = getKeys(FLOWERS).filter(
    (flowerName) => FLOWERS[flowerName].seed === seed,
  );
  const resultFlower =
    crossbreed &&
    seedFlowers.find((seedFlower) =>
      (flowers.discovered[seedFlower] ?? []).includes(crossbreed),
    );

  const hasSeedRequirements = !!(seed && inventory[seed]?.gte(1));

  const hasCrossbreedRequirements = !!(
    crossbreed &&
    seed &&
    inventory[crossbreed]?.gte(
      FLOWER_CROSS_BREED_AMOUNTS[seed][crossbreed] ?? 0,
    )
  );

  const seasons = (flowerSeed: FlowerSeedName) =>
    getKeys(SEASONAL_SEEDS).filter((season) =>
      SEASONAL_SEEDS[season].find((seed) => seed === flowerSeed),
    );

  const isInSeason = (flowerSeed: FlowerSeedName) =>
    seasons(flowerSeed).includes(state.season.season);

  return (
    <>
      <div className="p-2">
        <div
          className="flex items-center"
          style={{ height: `${PIXEL_SCALE * 11}px` }}
        >
          {selecting === "crossbreed" && (
            <div className="">
              <img
                src={SUNNYSIDE.icons.arrow_left}
                className="cursor-pointer"
                alt="back"
                style={{
                  width: `${PIXEL_SCALE * 11}px`,
                  marginRight: `${PIXEL_SCALE * 4}px`,
                }}
                onClick={handleBack}
              />
            </div>
          )}
          <div className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
            {seed && crossbreed && (
              <div className="flex items-center justify-center">
                <img
                  src={
                    resultFlower
                      ? ITEM_DETAILS[resultFlower].image
                      : SUNNYSIDE.icons.search
                  }
                  className="h-4 mr-1"
                />
                <span className="text-xs">
                  {resultFlower
                    ? getTranslatedItemName(resultFlower)
                    : t("flowerBedContent.unknownCombination")}
                </span>
              </div>
            )}
            {!(seed && crossbreed) && (
              <div className="flex items-center justify-center">
                <img
                  src={SUNNYSIDE.icons.expression_confused}
                  className="h-4 mr-1"
                />
                <span className="text-xs">
                  {t("flowerBedContent.select.combination")}
                </span>
              </div>
            )}
          </div>
        </div>
        {seed && (
          <div
            className="flex items-center"
            style={{ height: `${PIXEL_SCALE * 11}px` }}
          >
            <div className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
              <div className="flex items-center justify-center">
                <Label
                  icon={SUNNYSIDE.icons.stopwatch}
                  type="info"
                  className="whitespace-nowrap"
                >
                  {secondsToString(selectedSeedTime.displaySeconds, {
                    length: "medium",
                  })}
                </Label>
              </div>
            </div>
          </div>
        )}
        <div
          className="relative mx-auto w-full mt-2"
          style={{ width: `${PIXEL_SCALE * 80}px` }}
        >
          <img src={flowerBed} className="w-full" />

          <div
            className={classNames(
              "absolute z-40 cursor-pointer bg-green-800 border-t-4 border-green-900 rounded-md",
              {},
            )}
            onClick={() => {
              button.play();
              setSelecting("seed");
            }}
            style={{
              height: `${PIXEL_SCALE * 16}px`,
              width: `${PIXEL_SCALE * 16}px`,
              top: `${PIXEL_SCALE * 6}px`,
              left: `${PIXEL_SCALE * 12}px`,
            }}
          >
            {seed && (
              <div className="h-full w-full flex justify-center items-center">
                <SquareIcon
                  icon={ITEM_DETAILS[seed].image}
                  width={14}
                  className="mb-1"
                />
              </div>
            )}
            {selecting === "seed" && (
              <img
                src={SUNNYSIDE.ui.select_box}
                className="w-full absolute inset-0 -top-1"
              />
            )}
          </div>

          <div
            className="absolute z-40 cursor-pointer bg-green-800 border-t-4 border-green-900 rounded-md"
            onClick={() => {
              button.play();
              setSelecting("crossbreed");
            }}
            style={{
              height: `${PIXEL_SCALE * 16}px`,
              width: `${PIXEL_SCALE * 16}px`,
              top: `${PIXEL_SCALE * 6}px`,
              right: `${PIXEL_SCALE * 12}px`,
            }}
          >
            {crossbreed && (
              <div className="h-full w-full flex justify-center items-center">
                <SquareIcon
                  icon={ITEM_DETAILS[crossbreed].image}
                  width={9}
                  className="mb-1"
                />
              </div>
            )}
            {selecting === "crossbreed" && (
              <img
                src={SUNNYSIDE.ui.select_box}
                className="w-full  absolute inset-0 -top-1"
              />
            )}
          </div>
        </div>

        {selecting === "seed" && (
          <>
            <Label type="default" className="mb-1">
              {t("flowerBedContent.select.seed")}
            </Label>
            <div className="flex flex-wrap">
              {getKeys(FLOWER_SEEDS)
                .sort((a, b) => Number(isInSeason(b)) - Number(isInSeason(a)))
                .map((name) => (
                  <Box
                    image={ITEM_DETAILS[name].image}
                    count={inventory[name]}
                    onClick={() => selectSeed(name)}
                    key={name}
                    isSelected={seed === name}
                    disabled={!isInSeason(name)}
                    secondaryImage={
                      seasons(name).length < 4
                        ? SEASON_ICONS[seasons(name)[0]]
                        : undefined
                    }
                  />
                ))}
            </div>
            {seed && (
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <Label type="default" icon={ITEM_DETAILS[seed].image}>
                    {getTranslatedItemName(seed)}
                  </Label>
                  {hasSeedRequirements ? (
                    <Label type={"info"} icon={SUNNYSIDE.icons.stopwatch}>
                      {secondsToString(selectedSeedTime.displaySeconds, {
                        length: "medium",
                      })}
                    </Label>
                  ) : (
                    <Label type={"danger"}>
                      {t("flowerBedContent.required", {
                        amount: 1,
                        item: getTranslatedItemName(seed),
                      })}
                    </Label>
                  )}
                </div>
                <p className="text-xs">{FLOWER_SEEDS[seed].description}</p>
              </div>
            )}
          </>
        )}

        {selecting === "crossbreed" && seed && (
          <>
            <div className="flex flex-wrap items-center gap-x-1 gap-y-1 mb-1">
              <Label type="default" icon={ITEM_DETAILS[seed].image}>
                {getTranslatedItemName(seed)}
              </Label>
              <span className="text-xs">{"+"}</span>
              <Label type="default">
                {t("flowerBedContent.select.crossbreed")}
              </Label>
            </div>
            <div className="flex flex-wrap mb-2">
              {getKeys(FLOWER_CROSS_BREED_AMOUNTS[seed])
                .filter(
                  (name) =>
                    !isFlower(name) ||
                    !!state.farmActivity[`${name} Harvested`] ||
                    !!state.inventory[name],
                )
                .map((name) => (
                  <Box
                    image={ITEM_DETAILS[name].image}
                    count={inventory[name]}
                    onClick={() => selectCrossBreed(name)}
                    key={name}
                    isSelected={crossbreed === name}
                  />
                ))}
            </div>
            {crossbreed && (
              <div>
                <div className="flex justify-between items-center mb-1">
                  <Label type="default" icon={ITEM_DETAILS[crossbreed].image}>
                    {getTranslatedItemName(crossbreed)}
                  </Label>
                  <Label
                    type={!hasCrossbreedRequirements ? "danger" : "default"}
                  >
                    {t("flowerBedContent.required", {
                      amount: FLOWER_CROSS_BREED_AMOUNTS[seed][crossbreed] ?? 0,
                      item: getTranslatedItemName(crossbreed),
                    })}
                  </Label>
                </div>
                <p className="text-xs mt-1">
                  {FLOWER_CROSS_BREED_DETAILS[crossbreed]}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      <Button
        disabled={
          !seed ||
          !crossbreed ||
          !hasCrossbreedRequirements ||
          !hasSeedRequirements
        }
        onClick={() => plant()}
      >
        {t("plant")}{" "}
        {resultFlower ? getTranslatedItemName(resultFlower) : t("crops.flower")}
      </Button>
    </>
  );
};
