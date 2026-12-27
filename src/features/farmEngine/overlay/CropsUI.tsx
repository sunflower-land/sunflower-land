import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { InnerPanel } from "components/ui/Panel";
import {
  getAffectedWeather,
  isPlotFertile,
} from "features/game/events/landExpansion/plant";
import React, { useContext, useEffect, useMemo, useState } from "react";
import { useSelector } from "@xstate/react";

import { TimerPopover } from "features/island/common/TimerPopover";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { CropPlot, GameState } from "features/game/types/game";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import { useFadeIn, useLingering } from "./useFade";
import { CROP_COMPOST } from "features/game/types/composters";
import {
  getCropFertiliserWindows,
  getCropPlotBoostWindows,
} from "features/game/lib/boostWindows";
import { useNodeTimer } from "features/game/lib/useNodeTimer";
import { getHarvestMetrics } from "features/island/plots/components/FertilePlot";
import type { GameBridge, HoveredEntity } from "../bridge/GameBridge";
import { cropAnchorId } from "../entities/crops/CropRenderer";
import { useWorldAnchor } from "../bridge/useWorldAnchor";

/**
 * The hover TimerPopover for growing crops — the only crop UI left in React
 * (game-layer content lives in CropRenderer). Positioned over the Phaser
 * plots via their per-plot anchors; the inner div is scaled by the user zoom
 * so the DOM component keeps its native PIXEL_SCALE sizing.
 */

const TILE_CSS = 16 * PIXEL_SCALE;

const _state = (state: MachineState) => state.context.state;

/** Anchor-scaled wrapper: children lay out in DOM CSS px over one tile. */
const PlotAnchored: React.FC<
  React.PropsWithChildren<{ id: string; pointerEvents?: boolean }>
> = ({ id, pointerEvents = false, children }) => {
  const rect = useWorldAnchor(cropAnchorId(id));
  if (!rect || !rect.visible) return null;

  return (
    <div
      className={`absolute ${pointerEvents ? "pointer-events-auto" : "pointer-events-none"}`}
      style={{
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: 0,
        height: 0,
        transform: `scale(${rect.width / TILE_CSS})`,
        transformOrigin: "0 0",
      }}
    >
      <div
        className="absolute"
        style={{ width: `${TILE_CSS}px`, height: `${TILE_CSS}px` }}
      >
        {children}
      </div>
    </div>
  );
};

const PlotStatus: React.FC<{
  id: string;
  plot: CropPlot;
  game: GameState;
  hovered: boolean;
}> = ({ id, plot, game, hovered }) => {
  const { selectedItem } = useContext(Context);
  const { t } = useAppTranslation();
  const crop = plot.crop;
  const fertiliser = plot.fertiliser;
  const windows = useMemo(
    () => [
      ...getCropPlotBoostWindows(game),
      ...getCropFertiliserWindows(fertiliser),
    ],
    [game, fertiliser],
  );

  const metrics = useMemo(
    () =>
      getHarvestMetrics({
        cropName: crop?.name,
        plot,
        plantedAt: crop?.plantedAt,
      }),
    [crop, plot],
  );

  const { now, readyAt, countdownSeconds } = useNodeTimer({
    startedAt: metrics.startAt,
    baseDurationMs: metrics.baseDurationMs,
    windows,
    live: metrics.startAt > 0,
  });
  const isApplyingFertiliser =
    !!selectedItem && selectedItem in CROP_COMPOST && !fertiliser;
  // [FertilePlot.tsx] the TimerPopover fades in and out with the hover.
  const popoverVisible = useFadeIn(hovered && !isApplyingFertiliser);
  // [Plot.tsx] fertility first: a dry plot is NonFertilePlot, whatever it
  // holds and whatever the weather.
  const fertile = isPlotFertile({
    plotIndex: id,
    crops: game.crops,
    wellLevel: game.waterWell.level,
    buildings: game.buildings,
    upgradeReadyAt: game.waterWell.upgradeReadyAt ?? 0,
    createdAt: now,
    island: game.island.type,
  });
  if (!fertile) {
    if (!hovered) return null;
    // [NonFertilePlot.tsx] the water-well warning.
    const hasWaterWellPlaced = (game.buildings["Water Well"]?.length ?? 0) > 0;
    const hasWaterWellInInventory = game.inventory["Water Well"]?.gt(0);
    return (
      <PlotAnchored id={id}>
        <div
          className="flex justify-center absolute w-full pointer-events-none"
          style={{ top: `${PIXEL_SCALE * -14}px` }}
        >
          <InnerPanel className="absolute whitespace-nowrap w-fit z-50">
            <div className="text-xxs mx-1 p-1">
              <span>
                {t(
                  hasWaterWellPlaced
                    ? "statements.upgrade.water.well"
                    : hasWaterWellInInventory
                      ? "statements.water.well.needed.three"
                      : "statements.water.well.needed.one",
                )}
              </span>
            </div>
          </InnerPanel>
        </div>
      </PlotAnchored>
    );
  }

  const weather = getAffectedWeather({ id, game, createdAt: now });

  // [TornadoPlot/TsunamiPlot/GreatFreezePlot] hover warning.
  if (
    weather === "tornado" ||
    weather === "tsunami" ||
    weather === "greatFreeze"
  ) {
    if (!hovered) return null;
    const text =
      weather === "tornado"
        ? t("tornado.crops.destroyed")
        : weather === "tsunami"
          ? t("tsunami.crops.destroyed")
          : t("greatFreeze.crops.frozen");
    return (
      <PlotAnchored id={id}>
        <div
          className="flex justify-center absolute w-full pointer-events-none"
          style={{ top: `${PIXEL_SCALE * -14}px` }}
        >
          <InnerPanel className="absolute whitespace-nowrap w-fit z-50">
            <div className="text-xxs mx-1 p-1">
              <span>{text}</span>
            </div>
          </InnerPanel>
        </div>
      </PlotAnchored>
    );
  }

  if (!crop) return null;

  const isGrowing = metrics.harvestSeconds > 0 && readyAt > now;
  if (!isGrowing) return null;

  return (
    <PlotAnchored id={id}>
      <div
        className="flex justify-center absolute w-full"
        style={{ top: `${PIXEL_SCALE * -18}px` }}
      >
        <TimerPopover
          image={ITEM_DETAILS[crop.name].image}
          description={getTranslatedItemName(crop.name)}
          showPopover={popoverVisible}
          timeLeft={countdownSeconds}
        />
      </div>
    </PlotAnchored>
  );
};

/**
 * The one plot under the pointer. Everything this overlay shows for a crop is
 * a hover popover, so only the hovered plot is mounted.
 *
 * The first version mounted a PlotStatus for EVERY planted plot: each one
 * rebuilt its boost windows on every game-state change, ran its own live
 * timer, and — while growing — subscribed to its world anchor, so a farm of
 * 99 growing crops re-rendered 99 React components on every pan pointermove
 * and after every harvest, all to draw nothing.
 */
const HoveredPlot: React.FC<{ id: string; hovered: boolean }> = ({
  id,
  hovered,
}) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  const plot = state.crops[id];
  if (!plot) return null;
  return <PlotStatus id={id} plot={plot} game={state} hovered={hovered} />;
};

export const CropsUI: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const [hovered, setHovered] = useState<HoveredEntity>(bridge.hover.get());
  useEffect(() => bridge.hover.subscribe(setHovered), [bridge]);

  // The last hovered plot stays mounted for the fade-out.
  const shown = useLingering(hovered?.type === "crop" ? hovered.id : undefined);
  if (shown.value === undefined) return null;
  // Keyed so the timer state never carries over between plots.
  return (
    <HoveredPlot key={shown.value} id={shown.value} hovered={shown.active} />
  );
};
