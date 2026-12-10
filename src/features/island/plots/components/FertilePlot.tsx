import React, {
  useCallback,
  useContext,
  useMemo,
  useState,
  type JSX,
} from "react";

import { CROPS, type CropName } from "features/game/types/crops";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { type GrowthStage, Soil } from "features/island/plots/components/Soil";
import { Bar, ProgressBar } from "components/ui/ProgressBar";

import powerup from "assets/icons/level_up.png";
import locust from "assets/icons/locust.webp";
import sunshower from "assets/icons/sunshower.webp";
import bee from "assets/icons/bee.webp";

import { TimerPopover } from "../../common/TimerPopover";
import classNames from "classnames";
import type { CropFertiliser, CropPlot } from "features/game/types/game";
import { SUNNYSIDE } from "assets/sunnyside";
import { getActiveCalendarEvent } from "features/game/types/calendar";
import type { MachineState } from "features/game/lib/gameMachine";
import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import { CROP_COMPOST } from "features/game/types/composters";
import {
  workAccruedAt,
  type BoostWindow,
} from "features/game/lib/boostWindows";
import { useNodeTimer } from "features/game/lib/useNodeTimer";
import { useNow } from "lib/utils/hooks/useNow";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";
import { hasTimeBasedFeatureAccess } from "lib/flags";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";
import {
  getUnprotectedThreat,
  getWeatherEvents,
} from "features/game/lib/weatherItemCover";
import { getActiveWeather } from "features/game/types/weather";

interface Props {
  cropName?: CropName;
  plot: CropPlot;
  plantedAt?: number;
  fertiliser?: CropFertiliser;
  procAnimation?: JSX.Element;
  touchCount: number;
  showTimers: boolean;
  /** Live windowed speed boosts (e.g. Sparrow Shrine) affecting crop growth. */
  boostWindows: BoostWindow[];
}

const _island = (state: MachineState) => state.context.state.island;
const _calendar = (state: MachineState) => state.context.state.calendar;

/** The weather insect plague is running and nothing covers it. */
const isWeatherPlagueAt = (state: MachineState, now: number) => {
  const game = state.context.state;
  if (!hasTimeBasedFeatureAccess({ featureName: "WEATHER", game, now }))
    return false;

  return !!getUnprotectedThreat({
    game,
    name: "insectPlague",
    events: getWeatherEvents(game),
    now,
  });
};

/** A weather Sun Shower is running. */
const isWeatherSunshowerAt = (state: MachineState, now: number) =>
  getActiveWeather({ weather: state.context.state.weather, now })?.name ===
  "sunshower";

const clampPercentage = (value: number) => Math.min(Math.max(value, 0), 100);

export const getGrowthStage = (
  cropName?: CropName,
  percentage?: number,
): GrowthStage | undefined => {
  if (!cropName || percentage === undefined) return undefined;
  if (percentage >= 100) return "ready";
  if (percentage >= 50) return "almost";
  if (percentage >= 25) return "halfway";
  return "seedling";
};

export const getHarvestMetrics = ({
  cropName,
  plot,
  plantedAt,
}: {
  cropName?: CropName;
  plot: CropPlot;
  plantedAt?: number;
}): {
  harvestSeconds: number;
  startAt: number;
  baseDurationMs: number;
} => {
  const plantedTimestamp = plantedAt ?? plot.crop?.plantedAt ?? 0;

  if (!cropName || !plantedTimestamp) {
    return { harvestSeconds: 0, startAt: 0, baseDurationMs: 0 };
  }

  // A crop with no marker reads as its raw grow time.
  const baseDurationMs =
    (plot.crop?.name === cropName ? plot.crop?.baseDurationMs : undefined) ??
    CROPS[cropName].harvestSeconds * 1000;

  return {
    baseDurationMs,
    harvestSeconds: baseDurationMs / 1000,
    startAt: plantedTimestamp,
  };
};

export const FertilePlot: React.FC<Props> = ({
  cropName,
  plot,
  plantedAt,
  fertiliser,
  procAnimation,
  touchCount,
  showTimers,
  boostWindows,
}) => {
  const { gameService, selectedItem } = useContext(Context);
  // Only treat the player as "applying fertiliser" when the plot is still
  // empty — applying onto an already-fertilised plot is a no-op, so the
  // tooltip should still show in that case.
  const isApplyingFertiliser =
    !!selectedItem && selectedItem in CROP_COMPOST && !fertiliser;

  const island = useSelector(gameService, _island);
  const calendar = useSelector(gameService, _calendar);
  const weatherOn = useTimeBasedFeatureAccess("WEATHER");

  const [showTimerPopover, setShowTimerPopover] = useState(false);
  const { harvestSeconds, startAt, baseDurationMs } = useMemo(
    () => getHarvestMetrics({ cropName, plot, plantedAt }),
    [cropName, plantedAt, plot],
  );
  const {
    now: currentTime,
    readyAt,
    countdownSeconds,
  } = useNodeTimer({
    startedAt: startAt,
    baseDurationMs,
    windows: boostWindows,
    live: startAt > 0,
  });
  const isGrowing = harvestSeconds > 0 ? readyAt > currentTime : false;

  // How grown the crop is — always measured in WORK, which does not drain at
  // wall-clock rate while a boost window is running.
  let growPercentage = 100;
  if (readyAt > 0 && harvestSeconds > 0) {
    // Work banked before a landscaping lift (see placePlot): already done, so
    // it counts toward the displayed progress but not toward the remaining
    // time. Undefined for crops that were never lifted.
    const bankedMs =
      plot.crop?.name === cropName ? (plot.crop?.boostedTime ?? 0) : 0;
    const workDoneMs = workAccruedAt({
      startedAt: startAt,
      at: currentTime,
      windows: boostWindows,
    });
    growPercentage = clampPercentage(
      ((bankedMs + workDoneMs) / (baseDurationMs + bankedMs)) * 100,
    );
  }
  const timeLeft = readyAt > 0 && harvestSeconds > 0 ? countdownSeconds : 0;

  const activeInsectPlague =
    getActiveCalendarEvent({ calendar }) === "insectPlague";
  const isProtected = calendar.insectPlague?.protected;
  // Its own live clock (the node timer's stops once the crop is ready), only
  // running while the Weather flag is on.
  const weatherNow = useNow({
    live: weatherOn,
    intervalMs: PRE_ACTION_TICK_MS,
  });
  const weatherPlague = useSelector(
    gameService,
    useCallback(
      (state: MachineState) => isWeatherPlagueAt(state, weatherNow),
      [weatherNow],
    ),
  );
  const weatherSunshower = useSelector(
    gameService,
    useCallback(
      (state: MachineState) => isWeatherSunshowerAt(state, weatherNow),
      [weatherNow],
    ),
  );
  // Branch on the flag as harvest does: under Weather only the weather
  // plague affects yield, so only it shows.
  const showPlague = weatherOn
    ? weatherPlague
    : activeInsectPlague && !isProtected;
  const stage = getGrowthStage(cropName, growPercentage);

  // Under Weather only the weather Sun Shower speeds crops up, so only it
  // shows.
  const isSunshower = weatherOn
    ? weatherSunshower
    : getActiveCalendarEvent({ calendar }) === "sunshower";

  // Plot status indicators are packed into the four corners clockwise from the
  // top-left so they never overlap regardless of which are active.
  const cornerStyles: React.CSSProperties[] = [
    { top: `${PIXEL_SCALE * -2}px`, left: `${PIXEL_SCALE * 0}px` }, // top-left
    { top: `${PIXEL_SCALE * -2}px`, right: `${PIXEL_SCALE * -2}px` }, // top-right
    { bottom: `${PIXEL_SCALE * 9}px`, right: `${PIXEL_SCALE * 0}px` }, // bottom-right
    { bottom: `${PIXEL_SCALE * 9}px`, left: `${PIXEL_SCALE * 0}px` }, // bottom-left
  ];

  const SPROUT_MIX_ICON = powerup; // yield boost
  const RAPID_ROOT_ICON = SUNNYSIDE.icons.stopwatch; // speed boost

  // Sproutroot Surprise = Sprout Mix (yield) + Rapid Root (speed).
  const fertiliserIcons: string[] =
    fertiliser?.name === "Sprout Mix"
      ? [SPROUT_MIX_ICON]
      : fertiliser?.name === "Rapid Root"
        ? [RAPID_ROOT_ICON]
        : fertiliser?.name === "Sproutroot Surprise"
          ? [SPROUT_MIX_ICON, RAPID_ROOT_ICON]
          : [];

  const weatherIcon = showPlague ? locust : isSunshower ? sunshower : undefined;

  // Each icon is its own entry in priority order and takes the next free
  // corner. Any overflow beyond four shares the last corner.
  const cornerIcons: {
    key: string;
    src: string;
    size: number;
    pulse?: boolean;
  }[] = [
    ...(weatherIcon ? [{ key: "weather", src: weatherIcon, size: 10 }] : []),
    ...(plot.beeSwarm ? [{ key: "bee", src: bee, size: 8 }] : []),
    ...fertiliserIcons.map((src, i) => ({
      key: `fertiliser-${i}`,
      src,
      size: 6,
    })),
  ];

  const cornerBuckets: (typeof cornerIcons)[] = [[], [], [], []];
  cornerIcons.forEach((icon, index) =>
    cornerBuckets[Math.min(index, cornerStyles.length - 1)].push(icon),
  );

  const handleMouseEnter = () => {
    // Suppress the boost/timer popover while the player is applying a crop
    // fertiliser — the tooltip would block the click target and isn't useful
    // to that flow.
    if (isApplyingFertiliser) return;
    // show details if field is growing
    if (isGrowing) {
      // set state to show details
      setShowTimerPopover(true);
    }
  };

  const handleMouseLeave = () => {
    // set state to hide details
    setShowTimerPopover(false);
  };

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="w-full h-full relative"
    >
      <div
        className={classNames("w-full h-full relative", {
          "cursor-pointer hover:img-highlight":
            !stage || stage === "ready" || isApplyingFertiliser,
        })}
      >
        {/* Crop base image */}
        <div
          className="absolute pointer-events-none"
          style={{
            width: `${PIXEL_SCALE * 16}px`,
          }}
        >
          <Soil cropName={cropName} stage={stage} island={island} />
        </div>
      </div>
      {/* Status indicators, packed into corners clockwise from the top-left */}
      {cornerBuckets.map((bucket, index) =>
        bucket.length === 0 ? null : (
          <div
            key={index}
            className="absolute z-20 pointer-events-none flex"
            style={cornerStyles[index]}
          >
            {bucket.map((icon) => (
              <img
                key={icon.key}
                src={icon.src}
                alt=""
                aria-hidden
                className={icon.pulse ? "animate-pulse" : undefined}
                style={{ width: `${PIXEL_SCALE * icon.size}px` }}
              />
            ))}
          </div>
        ),
      )}

      {/* Time popover */}
      {!!cropName && isGrowing && (
        <div
          className="flex justify-center absolute w-full pointer-events-none"
          style={{
            top: `${PIXEL_SCALE * -18}px`,
          }}
        >
          <TimerPopover
            image={ITEM_DETAILS[cropName].image}
            description={getTranslatedItemName(cropName)}
            showPopover={showTimerPopover && !isApplyingFertiliser}
            timeLeft={timeLeft}
          />
        </div>
      )}

      {/* Health bar for collecting rewards */}
      {!!touchCount && (
        <div
          className="absolute pointer-events-none"
          style={{
            top: `${PIXEL_SCALE * 9}px`,
            width: `${PIXEL_SCALE * 15}px`,
          }}
        >
          <Bar percentage={100 - touchCount * 50} type="health" />
        </div>
      )}

      {/* Progress bar for growing crops */}
      {showTimers && isGrowing && (
        <div
          className="absolute pointer-events-none"
          style={{
            top: `${PIXEL_SCALE * 9}px`,
            width: `${PIXEL_SCALE * 15}px`,
          }}
        >
          <ProgressBar
            percentage={growPercentage}
            seconds={timeLeft}
            type="progress"
            formatLength="short"
          />
        </div>
      )}

      {/* Firework animation */}
      {procAnimation}
    </div>
  );
};
