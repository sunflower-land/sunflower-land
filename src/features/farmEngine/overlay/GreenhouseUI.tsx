import React, { useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";

import { QuickSelect } from "features/greenhouse/QuickSelect";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { GreenHouseCropSeedName } from "features/game/types/crops";
import { getOilUsage } from "features/game/events/landExpansion/plantGreenhouse";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { getGreenhouseReadyAt } from "features/game/events/landExpansion/greenhouseReadiness";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import { TimerPopover } from "features/island/common/TimerPopover";
import { useNow } from "lib/utils/hooks/useNow";
import type {
  GameBridge,
  PotTimerRequest,
  QuickSelectRequest,
} from "../bridge/GameBridge";
import { useWorldAnchor } from "../bridge/useWorldAnchor";
import { GREENHOUSE_COMPOST } from "features/game/types/composters";
import { useFadeIn, useLingering } from "./useFade";
import { playSound } from "../core/sounds";

/**
 * Greenhouse overlay chrome [greenhouse/GreenhousePot.tsx]: the quick-select
 * seed discs over an empty pot when no plantable seed is selected. The pots,
 * oil machine and their clicks are Phaser; this hosts the one React widget.
 */

const GreenhouseQuickSelect: React.FC<{
  bridge: GameBridge;
  anchorId: string;
  potId: string;
}> = ({ bridge, anchorId, potId }) => {
  const { t } = useAppTranslation();
  const rect = useWorldAnchor(anchorId);
  if (!rect?.visible) return null;

  const boxCss = 28 * PIXEL_SCALE; // the pot box the DOM anchors against

  return (
    <div
      className="absolute pointer-events-auto"
      style={{
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: 0,
        height: 0,
        transform: `scale(${rect.width / boxCss})`,
        transformOrigin: "0 0",
      }}
    >
      {/* [GreenhousePot.tsx] discs float above the pot: top-[-200%] left-1/2 */}
      <div
        className="flex absolute z-40 shadow-md"
        style={{ top: `${-boxCss * 2}px`, left: `${boxCss / 2}px` }}
      >
        <QuickSelect
          options={[
            { name: "Grape Seed", icon: "Grape", showSecondaryImage: true },
            { name: "Rice Seed", icon: "Rice", showSecondaryImage: true },
            { name: "Olive Seed", icon: "Olive", showSecondaryImage: true },
          ]}
          onClose={() => bridge.quickSelect.set(null)}
          onSelected={(seed) => {
            // [GreenhousePot.tsx plantSeed] the oil guard also applies here;
            // an insufficient-oil pick closes the picker, and the next pot
            // click surfaces the oil warning.
            const game = bridge.select((state) => state.context.state);
            const { usage } = getOilUsage({
              seed: seed as GreenHouseCropSeedName,
              game,
            });
            if (usage <= game.greenhouse.oil) {
              bridge.dispatch("greenhouse.planted", {
                id: Number(potId),
                seed: seed as GreenHouseCropSeedName,
              });
              playSound("plant");
            }
            bridge.quickSelect.set(null);
          }}
          type={t("quickSelect.greenhouseSeeds")}
          showExpanded
        />
      </div>
    </div>
  );
};

const _state = (state: MachineState) => state.context.state;

/** [GreenhousePot.tsx] the growing crop's TimerPopover, shown 2s on click. */
const GreenhousePotTimer: React.FC<{
  anchorId: string;
  potId: number;
  show: boolean;
}> = ({ anchorId, potId, show }) => {
  const { gameService, selectedItem } = useContext(Context);
  const game = useSelector(gameService, _state);
  const now = useNow({ live: true });
  const rect = useWorldAnchor(anchorId);
  const pot = game.greenhouse.pots[potId];
  // [GreenhousePot.tsx] hidden while a fertiliser could go on this pot.
  const canApplyFertiliser =
    !!selectedItem && selectedItem in GREENHOUSE_COMPOST && !pot?.fertiliser;
  // [GreenhousePot.tsx] Transition + TimerPopover opacity: fades in and out.
  const visible = useFadeIn(show && !canApplyFertiliser);
  if (!rect?.visible || !pot?.plant) return null;

  const boxCss = 28 * PIXEL_SCALE;
  const readyAt = getGreenhouseReadyAt(pot.plant, game, pot.fertiliser);
  const secondsLeft = Math.max(Math.ceil((readyAt - now) / 1000), 0);

  return (
    <div
      className="absolute pointer-events-none"
      style={{
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: 0,
        height: 0,
        transform: `scale(${rect.width / boxCss})`,
        transformOrigin: "0 0",
      }}
    >
      {/* [GreenhousePot.tsx] top-0 left-[90%], 200px wide */}
      <div
        className="flex top-0 absolute z-40 shadow-md w-[200px]"
        style={{ left: `${boxCss * 0.9}px` }}
      >
        <TimerPopover
          image={ITEM_DETAILS[pot.plant.name].image}
          description={getTranslatedItemName(pot.plant.name)}
          showPopover={visible}
          timeLeft={secondsLeft}
        />
      </div>
    </div>
  );
};

export const GreenhouseUI: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const [request, setRequest] = useState<QuickSelectRequest>(
    bridge.quickSelect.get(),
  );
  useEffect(() => bridge.quickSelect.subscribe(setRequest), [bridge]);
  const [potTimer, setPotTimer] = useState<PotTimerRequest>(
    bridge.potTimer.get(),
  );
  useEffect(() => bridge.potTimer.subscribe(setPotTimer), [bridge]);
  // The last request stays mounted for the fade-out.
  const shownTimer = useLingering(potTimer ?? undefined);

  return (
    <>
      {request && (
        <GreenhouseQuickSelect
          bridge={bridge}
          anchorId={request.anchorId}
          potId={request.patchId}
        />
      )}
      {shownTimer.value && (
        <GreenhousePotTimer
          key={shownTimer.value.potId}
          anchorId={shownTimer.value.anchorId}
          potId={shownTimer.value.potId}
          show={shownTimer.active}
        />
      )}
    </>
  );
};
