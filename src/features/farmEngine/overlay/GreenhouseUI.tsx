import React, { useCallback, useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";
import { Transition } from "@headlessui/react";
import barrelIcon from "assets/resources/oil_barrel.webp";
import { Label } from "components/ui/Label";

import { QuickSelect } from "features/greenhouse/QuickSelect";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { GreenHouseCropSeedName } from "features/game/types/crops";
import type { InventoryItemName } from "features/game/types/game";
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
import { playActionSound } from "lib/utils/actionSounds";
import {
  flashPotOilWarning,
  type GameBridge,
  type PotOilWarning,
  type PotTimerRequest,
  type QuickSelectRequest,
} from "../bridge/GameBridge";
import { useWorldAnchor } from "../bridge/useWorldAnchor";
import { useLastShown } from "./useLastShown";
import { GREENHOUSE_COMPOST } from "features/game/types/composters";
import { useFadeIn, useLingering } from "./useFade";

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
  const rect = useWorldAnchor(anchorId);
  if (!rect?.visible) return null;

  const boxCss = 28 * PIXEL_SCALE; // the pot box the DOM anchors against
  // The pot box's height at that scale: the pot image drawn 28 wide.
  const heightCss = (rect.height * boxCss) / rect.width;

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
      {/* [GreenhousePot.tsx] discs float above the pot: top-[-200%] of the
          pot's box (the anchor: its art drawn 28 wide), left-1/2. */}
      <div
        className="flex absolute z-40 shadow-md"
        style={{ top: `${-heightCss * 2}px`, left: `${boxCss / 2}px` }}
      >
        <GreenhouseSeedPicker
          bridge={bridge}
          potId={potId}
          anchorId={anchorId}
        />
      </div>
    </div>
  );
};

/**
 * [GreenhousePot.tsx Oil Warning] the danger label with the barrel icon,
 * -top-4 left-[80%] of the pot box.
 */
const GreenhouseOilWarning: React.FC<{
  warning: NonNullable<PotOilWarning>;
}> = ({ warning }) => {
  const { t } = useAppTranslation();
  const rect = useWorldAnchor(warning.anchorId);
  if (!rect?.visible) return null;

  const boxCss = 28 * PIXEL_SCALE;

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
      <div
        className="flex -top-4 absolute z-40 shadow-md w-auto"
        style={{ left: `${boxCss * 0.8}px` }}
      >
        <Label type="danger" icon={barrelIcon} className="whitespace-nowrap">
          {`${warning.oilRequired} ${t("greenhouse.oilRequired")}`}
        </Label>
      </div>
    </div>
  );
};

const GREENHOUSE_SEED_OPTIONS: {
  name: InventoryItemName;
  icon: InventoryItemName;
  showSecondaryImage: boolean;
}[] = [
  { name: "Grape Seed", icon: "Grape", showSecondaryImage: true },
  { name: "Rice Seed", icon: "Rice", showSecondaryImage: true },
  { name: "Olive Seed", icon: "Olive", showSecondaryImage: true },
];

/**
 * The picker itself, memoised apart from the anchor wrapper above, which
 * re-renders on every camera frame: a fresh `onClose` each frame made
 * QuickSelect re-bind its document listener per frame while panning.
 */
const SeedPicker: React.FC<{
  bridge: GameBridge;
  potId: string;
  anchorId: string;
}> = ({ bridge, potId, anchorId }) => {
  const { t } = useAppTranslation();
  const onClose = useCallback(() => bridge.quickSelect.set(null), [bridge]);
  const onSelected = useCallback(
    (seed: InventoryItemName) => {
      // [GreenhousePot.tsx plantSeed] the oil guard also applies here: an
      // insufficient-oil pick shows the oil warning.
      const game = bridge.select((state) => state.context.state);
      const { usage } = getOilUsage({
        seed: seed as GreenHouseCropSeedName,
        game,
      });
      if (usage > game.greenhouse.oil) {
        flashPotOilWarning(bridge, anchorId, usage);
        playActionSound("refuse");
      } else {
        bridge.dispatch({
          type: "greenhouse.planted",
          id: Number(potId),
          seed: seed as GreenHouseCropSeedName,
        });
        playActionSound("plant");
      }
      bridge.quickSelect.set(null);
    },
    [bridge, potId, anchorId],
  );
  return (
    <QuickSelect
      options={GREENHOUSE_SEED_OPTIONS}
      onClose={onClose}
      onSelected={onSelected}
      type={t("quickSelect.greenhouseSeeds")}
      showExpanded
    />
  );
};
const GreenhouseSeedPicker = React.memo(SeedPicker);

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
  const [oilWarning, setOilWarning] = useState<PotOilWarning>(
    bridge.potOilWarning.get(),
  );
  useEffect(() => bridge.potOilWarning.subscribe(setOilWarning), [bridge]);

  // Kept through the fade-out.
  const shownRequest = useLastShown(request);
  const shownOilWarning = useLastShown(oilWarning);
  // The last request stays mounted for the fade-out.
  const shownTimer = useLingering(potTimer ?? undefined);

  return (
    <>
      {/* [GreenhousePot.tsx Quick Select] fades in and out over 300ms. */}
      <Transition
        appear={true}
        show={!!request}
        enter="transition-opacity duration-300"
        enterFrom="opacity-0"
        enterTo="opacity-100"
        leave="transition-opacity duration-300"
        leaveFrom="opacity-100"
        leaveTo="opacity-0"
        as="div"
      >
        {shownRequest && (
          <GreenhouseQuickSelect
            bridge={bridge}
            anchorId={shownRequest.anchorId}
            potId={shownRequest.patchId}
          />
        )}
      </Transition>
      {/* [GreenhousePot.tsx Oil Warning] 200ms in, 100ms out. */}
      <Transition
        appear={true}
        show={!!oilWarning}
        enter="transition-opacity transition-transform duration-200"
        enterFrom="opacity-0"
        enterTo="opacity-100"
        leave="transition-opacity duration-100"
        leaveFrom="opacity-100"
        leaveTo="opacity-0"
        as="div"
      >
        {shownOilWarning && <GreenhouseOilWarning warning={shownOilWarning} />}
      </Transition>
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
