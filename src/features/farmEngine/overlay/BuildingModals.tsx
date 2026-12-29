import React, { useContext, useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { useActorRef, useSelector } from "@xstate/react";

import tornadoIcon from "assets/icons/tornado.webp";
import tsunamiIcon from "assets/icons/tsunami.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import lightning from "assets/icons/lightning.png";
import { Label } from "components/ui/Label";
import { ITEM_DETAILS } from "features/game/types/images";
import { useCountdown } from "lib/utils/hooks/useCountdown";
import { secondsToString } from "lib/utils/time";
import { CROP_SHORTAGE_HOURS } from "features/game/expansion/lib/boosts";
import { RenewCollectible } from "features/game/components/RenewCollectible";
import type { InventoryRenewableCollectibleName } from "features/game/lib/renewableCollectibles";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { COOKABLES, type CookableName } from "features/game/types/consumables";
import type {
  BuildingProduct,
  CompostBuilding,
  CropMachineBuilding,
  GameState,
} from "features/game/types/game";
import { CROPS } from "features/game/types/crops";
import { getKeys } from "lib/object";
import { playActionSound } from "lib/utils/actionSounds";
import type { BuildingName } from "features/game/types/buildings";
import type { CollectibleName } from "features/game/types/craftables";
import type { ComposterName } from "features/game/types/composters";
import type { ProcessedResource } from "features/game/types/processedFood";
import type { AddSeedsInput } from "features/game/events/landExpansion/supplyCropMachine";
import { getBuildingBumpkinLevelRequired } from "features/game/expansion/lib/buildingRequirements";
import {
  isBuildingUpgradable,
  makeUpgradableBuildingKey,
} from "features/game/events/landExpansion/upgradeBuilding";
import { Constructing } from "features/island/buildings/components/building/Building";
import { Building as CollectibleConstructingPanel } from "features/island/collectibles/Collectible";
import { FirePitModal } from "features/island/buildings/components/building/firePit/FirePitModal";
import { KitchenModal } from "features/island/buildings/components/building/kitchen/KitchenModal";
import { BakeryModal } from "features/island/buildings/components/building/bakery/BakeryModal";
import { DeliModal } from "features/island/buildings/components/building/deli/DeliModal";
import { SmoothieShackModal } from "features/island/buildings/components/building/smoothieShack/SmoothieShackModal";
import { ShopItems } from "features/island/buildings/components/building/market/ShopItems";
import { needsFirstSeedPurchase } from "features/island/buildings/components/building/market/lib/onboarding";
import {
  needsFirstCook,
  TUTORIAL_RECIPE,
} from "features/island/buildings/components/building/firePit/lib/onboarding";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { WorkbenchModal } from "features/island/buildings/components/building/workBench/components/WorkbenchModal";
import { ComposterModal } from "features/island/buildings/components/building/composters/ComposterModal";
import { CraftingBoxModalContent } from "features/island/buildings/components/building/craftingBox/components/CraftingBoxModalContent";
import { FishMarketModal } from "features/island/buildings/components/building/fishMarket/FishMarketModal";
import { AgingShedModal } from "features/island/buildings/components/building/agingShed/AgingShedModal";
import { TerrariumOverlay } from "features/terrarium/TerrariumOverlay";
import { CropMachineModal } from "features/island/buildings/components/building/cropMachine/CropMachineModal";
import {
  cropStateMachine,
  findGrowingCropPackIndex,
  hasReadyCrops,
  isCropPackReady,
  useCropMachineLiveNow,
  type Context as CropMachineContext,
  type MachineInterpreter as CropMachineInterpreter,
} from "features/island/buildings/components/building/cropMachine/lib/cropMachine";
import {
  getResolvedCropMachineQueue,
  useCropMachineView,
} from "features/island/buildings/components/building/cropMachine/lib/cropMachineView";
import { getCropMachineBoostWindows } from "features/game/lib/boostWindows";
import { UpgradeBuildingModal } from "features/game/expansion/components/UpgradeBuildingModal";
import { WeatherAffectedModal } from "features/island/plots/components/AffectedModal";
import { useCookingState } from "features/island/buildings/lib/useCookingState";
import { useProcessingState } from "features/island/buildings/lib/useProcessingState";
import { useNow } from "lib/utils/hooks/useNow";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";
import { useCloseWhenRenewed } from "./useCloseWhenRenewed";
import {
  MODAL_EXIT_MS,
  useCloseWhenMissing,
  useKeptRequests,
  useStateWhileShown,
} from "./keptModals";
import type { PlaceableLocation } from "features/game/types/collectibles";
import { getCollectiblesAcrossLocations } from "features/game/lib/collectibleBuilt";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { gameAnalytics } from "lib/gameAnalytics";
import type { CookingBuilding } from "../entities/buildings/buildingArt";
import type { FarmModalRequest } from "../bridge/GameBridge";

/**
 * The React halves of building clicks [BuildingModals hosted by FarmModals]:
 * Phaser's BuildingRenderer detects the click, these host the SAME modal
 * components the DOM buildings mount locally.
 *
 * Deferred parity gaps: Market's crop-shortage / special-event sale labels
 * over the shop modal; the water well's auto-opening constructing modal on
 * the upgrade edge (opens on click here).
 */

// [Market.tsx:37-47]
const hasSoldCropsBefore = (farmActivity: GameState["farmActivity"]) =>
  !!getKeys(CROPS).find((crop) =>
    getKeys(farmActivity).includes(`${crop} Sold`),
  );

/** The shared props of the five cooking modals [FirePitModal.tsx:42-51]. */
type CookingModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onCook: (name: CookableName) => void;
  cooking?: BuildingProduct;
  itemInProgress?: CookableName;
  buildingId: string;
  queue: BuildingProduct[];
  readyRecipes: BuildingProduct[];
};

const COOKING_MODALS: Record<CookingBuilding, React.FC<CookingModalProps>> = {
  "Fire Pit": FirePitModal,
  Kitchen: KitchenModal,
  Bakery: BakeryModal,
  Deli: DeliModal,
  "Smoothie Shack": SmoothieShackModal,
};

/**
 * [Market.tsx] crop-shortage 2x-sale countdown + special-event boost labels
 * pinned to the shop modal's top-right.
 */
const _createdAt = (s: MachineState) => s.context.state.createdAt;
const _currentEvents = (s: MachineState) =>
  s.context.state.specialEvents.current;

const MarketSaleLabels: React.FC = () => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const createdAt = useSelector(gameService, _createdAt);
  // Live: an event's window opens and closes while the shop is open.
  const now = useNow({ live: true, intervalMs: PRE_ACTION_TICK_MS });
  const currentEvents = useSelector(gameService, _currentEvents);
  const specialEvents = Object.entries(currentEvents)
    .filter(([, event]) => !!event?.isEligible)
    .filter(([, event]) => (event?.endAt ?? Infinity) > now)
    .filter(([, event]) => (event?.startAt ?? 0) < now);
  const { totalSeconds: cropShortageSecondsLeft } = useCountdown(
    createdAt + CROP_SHORTAGE_HOURS * 60 * 60 * 1000,
  );
  const isCropShortage = cropShortageSecondsLeft > 0;
  const specialEventDetails = specialEvents[0];
  const boostItem = getKeys(specialEventDetails?.[1]?.bonus ?? {})[0];
  const boostAmount =
    specialEventDetails?.[1]?.bonus?.[boostItem]?.saleMultiplier;

  return (
    <>
      {isCropShortage && (
        <Label
          icon={SUNNYSIDE.icons.stopwatch}
          type="vibrant"
          className="absolute right-0 -top-7 shadow-md"
          style={{ wordSpacing: 0 }}
        >
          {`${t("2x.sale")}: ${t("vipExpiry.timeLeft", {
            time: secondsToString(cropShortageSecondsLeft, {
              length: "medium",
            }),
          })}`}
        </Label>
      )}
      {boostItem && (
        <div className="flex justify-between">
          <Label
            icon={boostItem ? ITEM_DETAILS[boostItem].image : undefined}
            secondaryIcon={lightning}
            type="vibrant"
            className="absolute right-0 -top-7 shadow-md"
          >
            {`${boostAmount}x ${boostItem} ${t("sale")}`}
          </Label>
        </div>
      )}
    </>
  );
};

// Narrow selectors for the host itself, which stays mounted while any farm
// modal is open: a whole-state subscription re-rendered every building modal
// branch on each craft, cook or sale.
const _hasSoldCropsBefore = (state: MachineState) =>
  hasSoldCropsBefore(state.context.state.farmActivity);
const _needsFirstSeedPurchase = (state: MachineState) =>
  needsFirstSeedPurchase(state.context.state);
const _tornadoStartedAt = (state: MachineState) =>
  state.context.state.calendar.tornado?.startedAt ?? 0;
const _tsunamiStartedAt = (state: MachineState) =>
  state.context.state.calendar.tsunami?.startedAt ?? 0;

/** [TimeWarpTotem.tsx / Hourglass.tsx] closes once renewed or removed. */
const RenewCollectibleHost: React.FC<{
  show: boolean;
  name: InventoryRenewableCollectibleName;
  id: string;
  location?: PlaceableLocation;
  onClose: () => void;
}> = ({ show, name, id, location = "farm", onClose }) => {
  useCloseWhenRenewed({ name, id, kind: "expired", onClose, active: show });
  return (
    <RenewCollectible
      show={show}
      onHide={onClose}
      name={name}
      id={id}
      location={location}
    />
  );
};

type HostData = Record<string, unknown>;
const _byBuildingId = (data: HostData) => String(data.buildingId);
const _byName = (data: HostData) => String(data.name);
const _byNameAndId = (data: HostData) => `${data.name}#${data.id}`;

export const BuildingModals: React.FC<{
  open: FarmModalRequest | undefined;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { gameService } = useContext(Context);
  const hasSoldBefore = useSelector(gameService, _hasSoldCropsBefore);
  const showBuyHelper = useSelector(gameService, _needsFirstSeedPurchase);
  const tornadoStartedAt = useSelector(gameService, _tornadoStartedAt);
  const tsunamiStartedAt = useSelector(gameService, _tsunamiStartedAt);
  const { t } = useAppTranslation();

  const data = (open?.data ?? {}) as HostData;

  // [FirePit.tsx & siblings, Composter.tsx, FishMarket.tsx, CropMachine.tsx,
  // WaterWell.tsx] one always-mounted modal per building instance.
  const cooking = useKeptRequests<HostData>(open, "cooking", _byBuildingId);
  const composters = useKeptRequests<HostData>(open, "composter", _byName);
  const fishMarkets = useKeptRequests<HostData>(
    open,
    "fishMarket",
    _byBuildingId,
  );
  const cropMachines = useKeptRequests<HostData>(
    open,
    "cropMachine",
    _byBuildingId,
  );
  const waterWell = useKeptRequests<HostData>(open, "waterWell");
  const destroyed = useKeptRequests<HostData>(open, "buildingDestroyed");
  // [Building.tsx InProgressBuilding / Collectible.tsx InProgressCollectible
  // / TimeWarpTotem.tsx] these live in components that unmount once built or
  // renewed: they fade out, then start fresh next time.
  const buildingConstructing = useKeptRequests<HostData>(
    open,
    "buildingConstructing",
    _byNameAndId,
    MODAL_EXIT_MS,
  );
  const collectibleConstructing = useKeptRequests<HostData>(
    open,
    "collectibleConstructing",
    _byNameAndId,
    MODAL_EXIT_MS,
  );
  const renewCollectible = useKeptRequests<HostData>(
    open,
    "renewCollectible",
    _byNameAndId,
    MODAL_EXIT_MS,
  );

  return (
    <>
      {cooking.map(({ key, data, show }) => (
        <CookingModalHost
          key={key}
          show={show}
          building={data.building as CookingBuilding}
          buildingId={data.buildingId as string}
          onClose={onClose}
        />
      ))}

      {/* [Market.tsx] */}
      <Modal show={open?.name === "market"} onHide={onClose}>
        <ShopItems
          onClose={onClose}
          hasSoldBefore={hasSoldBefore}
          showBuyHelper={showBuyHelper}
          showBuyTabHelper={showBuyHelper}
        />
        <MarketSaleLabels />
      </Modal>

      {/* [WorkBench.tsx] mounted only while open so the default tab resets */}
      {open?.name === "workbench" && <WorkbenchModal show onClose={onClose} />}

      {waterWell.map(({ key, show }) => (
        <WaterWellModalHost key={key} show={show} onClose={onClose} />
      ))}

      {composters.map(({ key, data, show }) => (
        <ComposterModalHost
          key={key}
          show={show}
          name={data.name as ComposterName}
          onClose={onClose}
        />
      ))}

      {/* [CraftingBox.tsx] */}
      <Modal show={open?.name === "craftingBox"} onHide={onClose}>
        <CraftingBoxModalContent onClose={onClose} />
      </Modal>

      {fishMarkets.map(({ key, data, show }) => (
        <FishMarketModalHost
          key={key}
          show={show}
          buildingId={data.buildingId as string}
          onClose={onClose}
        />
      ))}

      {/* [AgingShed.tsx] */}
      <AgingShedModal isOpen={open?.name === "agingShed"} onClose={onClose} />

      {/* Drawn in Phaser, over the HUD [TerrariumScene.ts] */}
      {open?.name === "terrarium" && <TerrariumOverlay onClose={onClose} />}

      {cropMachines.map(({ key, data, show }) => (
        <CropMachineModalHost
          key={key}
          show={show}
          buildingId={data.buildingId as string}
          onClose={onClose}
        />
      ))}

      {buildingConstructing.map(({ key, data, show }) => (
        <ConstructingModalHost
          key={key}
          show={show}
          name={data.name as BuildingName}
          id={data.id as string}
          onClose={onClose}
        />
      ))}

      {collectibleConstructing.map(({ key, data, show }) => (
        <CollectibleConstructingHost
          key={key}
          show={show}
          name={data.name as CollectibleName}
          id={data.id as string}
          onClose={onClose}
        />
      ))}

      {/* [TimeWarpTotem.tsx / Hourglass.tsx] expired boost with a replacement */}
      {renewCollectible.map(({ key, data, show }) => (
        <RenewCollectibleHost
          key={key}
          show={show}
          name={data.name as InventoryRenewableCollectibleName}
          id={data.id as string}
          location={data.location as PlaceableLocation | undefined}
          onClose={onClose}
        />
      ))}

      {destroyed.map(({ key, data: destroyedData, show }) => (
        <WeatherAffectedModal
          key={key}
          showModal={show}
          setShowModal={(next) => !next && onClose()}
          icon={destroyedData.event === "tornado" ? tornadoIcon : tsunamiIcon}
          title={t(destroyedData.event as "tornado" | "tsunami")}
          description={t(
            `${destroyedData.event as "tornado" | "tsunami"}.building.destroyed.description`,
          )}
          startedAt={
            destroyedData.event === "tornado"
              ? tornadoStartedAt
              : tsunamiStartedAt
          }
        />
      ))}

      {/* [BuildingImageWrapper] level-lock panel */}
      {/* [BuildingImageWrapper] no onHide: only the panel's close button
          dismisses the lock warning, not the backdrop or Escape. */}
      <Modal show={open?.name === "buildingLevelLocked"}>
        {open?.name === "buildingLevelLocked" && (
          <CloseButtonPanel onClose={onClose}>
            <div className="p-2 flex flex-col items-center">
              <img src={SUNNYSIDE.icons.lock} className="w-20 my-2" />
              <p className="text-sm">
                {`${data.name} requires Bumpkin level ${
                  getBuildingBumpkinLevelRequired(data.name as BuildingName)
                    .level
                } to use.`}
              </p>
            </div>
          </CloseButtonPanel>
        )}
      </Modal>
    </>
  );
};

/** [FirePit.tsx & siblings] shared cook flow around the five exported modals. */
const CookingModalHost: React.FC<{
  show: boolean;
  building: CookingBuilding;
  buildingId: string;
  onClose: () => void;
}> = ({ show, building, buildingId, onClose }) => {
  const { gameService } = useContext(Context);
  const { openModal } = useContext(ModalContext);
  const state = useStateWhileShown(show);
  const entry = state.buildings[building]?.find((b) => b.id === buildingId);
  const { cooking, queuedRecipes, readyRecipes } = useCookingState(
    entry ?? {},
    building,
  );

  const CookingModal = COOKING_MODALS[building];
  // [FirePit.tsx:65-68] only a cookable in progress preselects its recipe.
  const itemInProgress =
    cooking?.name && cooking.name in COOKABLES
      ? (cooking.name as CookableName)
      : undefined;

  const handleCook = (item: CookableName) => {
    gameService.send({
      type: "recipe.cooked",
      item,
      buildingId,
      // Client-generated so the local reducer and the server agree on the id
      // when the event is replayed [FirePit.tsx & siblings].
      recipeId: uuidv4().slice(0, 8),
    });
    playActionSound("cook_start");

    // [FirePit.tsx handleCook] the tutorial's first meal.
    if (building !== "Fire Pit") return;

    if (item === "Rhubarb Tart" && !state.farmActivity["Rhubarb Tart Cooked"]) {
      gameAnalytics.trackMilestone({ event: "Tutorial:Cooked:Completed" });
    }

    // The first tart is on the fire, so Bruce mentions the shortcut. `state`
    // is the render's snapshot, i.e. the farm before this cook.
    if (item === TUTORIAL_RECIPE && needsFirstCook(state)) {
      openModal("FIREPIT_SPEEDUP");
    }
  };

  return (
    <CookingModal
      isOpen={show}
      onClose={onClose}
      onCook={handleCook}
      cooking={cooking}
      itemInProgress={itemInProgress}
      buildingId={buildingId}
      queue={queuedRecipes}
      readyRecipes={readyRecipes}
    />
  );
};

/** [WaterWell.tsx] upgrade modal, or the constructing panel mid-upgrade. */
const WaterWellModalHost: React.FC<{
  show: boolean;
  onClose: () => void;
}> = ({ show, onClose }) => {
  const { gameService } = useContext(Context);
  const state = useStateWhileShown(show);
  const { level, upgradeReadyAt, upgradedAt } = state.waterWell;
  const now = useNow({ live: true, autoEndAt: upgradeReadyAt ?? 0 });

  const isUpgrading = (upgradeReadyAt ?? 0) > now;
  const currentLevel = isUpgrading ? level - 1 : level;

  const handleSpeedUp = (
    cost: number,
    paymentMethod: "gems" | "coins" = "gems",
  ) => {
    gameService.send({
      type: "upgrade.spedUp",
      name: "Water Well",
      paymentMethod,
    });
    playActionSound("speed_up");
    gameAnalytics.trackSink({
      currency: paymentMethod === "coins" ? "Coins" : "Gem",
      amount: cost,
      item: "Instant Build",
      type: "Fee",
    });
    onClose();
  };

  // [WaterWell.tsx:34-53,80-102] both modals stay mounted. A click opens
  // the one that matches the well; starting an upgrade swaps the upgrade
  // modal for the constructing one, which closes when the upgrade lands.
  const [openedAs, setOpenedAs] = useState<"upgrade" | "constructing">(
    isUpgrading ? "constructing" : "upgrade",
  );
  const [wasShown, setWasShown] = useState(show);
  if (show !== wasShown) {
    setWasShown(show);
    if (show) setOpenedAs(isUpgrading ? "constructing" : "upgrade");
  }
  if (show && openedAs === "upgrade" && isUpgrading) {
    setOpenedAs("constructing");
  }
  const upgradeEnded = show && openedAs === "constructing" && !isUpgrading;
  useEffect(() => {
    if (upgradeEnded) onClose();
  }, [upgradeEnded, onClose]);

  return (
    <>
      <UpgradeBuildingModal
        buildingName="Water Well"
        currentLevel={currentLevel}
        nextLevel={Math.min(currentLevel + 1, 4)}
        show={show && openedAs === "upgrade"}
        onClose={onClose}
      />
      <Modal
        show={show && openedAs === "constructing" && isUpgrading}
        onHide={onClose}
      >
        <CloseButtonPanel onClose={onClose}>
          <Constructing
            name="Water Well"
            readyAt={upgradeReadyAt ?? 0}
            createdAt={upgradedAt ?? 0}
            state={state}
            onClose={onClose}
            onInstantBuilt={handleSpeedUp}
          />
        </CloseButtonPanel>
      </Modal>
    </>
  );
};

/** [Composter.tsx] start/collect handlers around the exported modal. */
const ComposterModalHost: React.FC<{
  show: boolean;
  name: ComposterName;
  onClose: () => void;
}> = ({ show, name, onClose }) => {
  const { gameService } = useContext(Context);
  const state = useStateWhileShown(show);
  const composter = state.buildings[name]?.[0] as CompostBuilding | undefined;
  const [, setRender] = useState(0);
  // [Composter.tsx] the DOM mounts ComposterModal long before it opens, with
  // showModal false, and the modal picks its first tab once, on mount — so
  // players land on the composter, not the guide. Mount hidden and open on
  // the next frame to get the same first tab; it then stays mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const shown = mounted && show;

  useCloseWhenMissing(show, !!composter, onClose);

  if (!composter) return null;

  const startComposter = () => {
    // The DOM delays 200ms to simulate the lid closing.
    setTimeout(() => {
      gameService.send({
        type: "composter.started",
        buildingId: composter.id,
        building: name,
      });
      playActionSound("compost_start");
    }, 200);
  };

  const handleCollect = () => {
    gameService.send({
      type: "compost.collected",
      buildingId: composter.id,
      building: name,
    });
    playActionSound("compost_collect");
    const next = gameService.getSnapshot();
    if (
      name === "Compost Bin" &&
      next.context.state.farmActivity["Compost Bin Collected"] === 1
    ) {
      gameAnalytics.trackMilestone({ event: "Tutorial:Composting:Completed" });
    }
  };

  return (
    <ComposterModal
      composterName={name}
      showModal={shown}
      setShowModal={(show) => !show && onClose()}
      startComposter={startComposter}
      readyAt={composter.producing?.readyAt}
      onCollect={handleCollect}
      onBoost={() => setRender((r) => r + 1)}
    />
  );
};

/** [FishMarket.tsx] process/collect/speed-up handlers around the modal. */
const FishMarketModalHost: React.FC<{
  show: boolean;
  buildingId: string;
  onClose: () => void;
}> = ({ show, buildingId, onClose }) => {
  const { gameService } = useContext(Context);
  const state = useStateWhileShown(show);
  const entry = state.buildings["Fish Market"]?.find(
    (b) => b.id === buildingId,
  );
  const { processing, queued, ready } = useProcessingState(entry ?? {});

  return (
    <FishMarketModal
      isOpen={show}
      buildingId={buildingId}
      onClose={onClose}
      onProcess={(item: ProcessedResource) => {
        gameService.send({
          type: "processedResource.processed",
          item,
          buildingId,
          buildingName: "Fish Market",
        });
        playActionSound("craft_start");
      }}
      onCollect={() => {
        gameService.send({
          type: "processedResource.collected",
          buildingId,
          buildingName: "Fish Market",
        });
        playActionSound("craft_collect");
      }}
      onInstantProcess={(_cost, paymentMethod = "gems") => {
        gameService.send({
          type: "processing.spedUp",
          buildingId,
          buildingName: "Fish Market",
          paymentMethod,
        });
        playActionSound("speed_up");
      }}
      processing={processing}
      queue={queued ?? []}
      ready={ready}
    />
  );
};

/** [CropMachine.tsx] the local crop machine interpreter, modal-scoped. */
const CropMachineModalHost: React.FC<{
  show: boolean;
  buildingId: string;
  onClose: () => void;
}> = ({ show, buildingId, onClose }) => {
  const { gameService } = useContext(Context);
  const state = useStateWhileShown(show);
  const cropMachine = state.buildings["Crop Machine"]?.find(
    (machine) => machine.id === buildingId,
  ) as CropMachineBuilding | undefined;
  // [CropMachine.tsx] resolved queue: derived timings on a windowed machine.
  const { queue, windowed, windows } = useCropMachineView(cropMachine);
  const now = useCropMachineLiveNow(queue, { enabled: show });

  const cropMachineContext: CropMachineContext = {
    growingCropPackIndex: findGrowingCropPackIndex(queue, now),
    queue,
    unallocatedOilTime: cropMachine?.unallocatedOilTime ?? 0,
    canHarvest: hasReadyCrops(queue, now),
  };

  const cropMachineService = useActorRef(cropStateMachine, {
    input: cropMachineContext,
  }) as unknown as CropMachineInterpreter;

  // [CropMachine.tsx] a windowed queue can change with no crop-machine event
  // (boost placed/expired mid-grow) — push the re-derived queue to the service.
  const syncedQueue = useRef(queue);
  useEffect(() => {
    if (syncedQueue.current === queue) return;
    syncedQueue.current = queue;

    cropMachineService.send({
      type: "SUPPLY_MACHINE",
      updatedQueue: queue,
      updatedUnallocatedOilTime: cropMachine?.unallocatedOilTime ?? 0,
    });
  }, [queue, cropMachineService, cropMachine?.unallocatedOilTime]);

  const syncMachine = (type: "SUPPLY_MACHINE" | "HARVEST_CROPS") => {
    const machines = gameService.getSnapshot().context.state.buildings[
      "Crop Machine"
    ] as CropMachineBuilding[] | undefined;
    const updated = machines?.find((machine) => machine.id === buildingId);
    if (!updated) return;
    cropMachineService.send({
      type,
      updatedQueue: updated.queue ?? [],
      updatedUnallocatedOilTime: updated.unallocatedOilTime ?? 0,
    });
  };

  // [CropMachine.tsx handleHarvestAll] harvest every ready pack, one event
  // each; readiness comes from the resolved queue, same as the modal.
  const handleHarvestAll = () => {
    let harvested = false;
    for (let i = 0; i < 100; i++) {
      const game = gameService.getSnapshot().context.state;
      const machine = (
        game.buildings["Crop Machine"] as CropMachineBuilding[] | undefined
      )?.find((m) => m.id === buildingId);
      const resolvedQueue = machine
        ? getResolvedCropMachineQueue(machine, getCropMachineBoostWindows(game))
        : [];

      // Resolved packs map 1:1 onto the stored queue, so indices line up.
      const packIndex = resolvedQueue.findIndex((pack) =>
        // The modal's live clock [useCropMachineLiveNow].
        isCropPackReady(pack, now),
      );
      if (packIndex < 0) break;

      gameService.send({
        type: "cropMachine.harvested",
        packIndex,
        machineId: buildingId,
      });
      harvested = true;
    }

    if (harvested) playActionSound("craft_collect");
    syncMachine("HARVEST_CROPS");
  };

  const growingCropPackIndex = findGrowingCropPackIndex(queue, now);

  useCloseWhenMissing(show, !!cropMachine, onClose);

  if (!cropMachine) return null;

  return (
    <CropMachineModal
      show={show}
      queue={queue}
      unallocatedOilTime={cropMachine.unallocatedOilTime ?? 0}
      machine={cropMachine}
      windowed={windowed}
      windows={windows}
      onHarvestAll={handleHarvestAll}
      growingCropPackIndex={
        growingCropPackIndex === -1 ? undefined : growingCropPackIndex
      }
      service={cropMachineService}
      onClose={onClose}
      onAddSeeds={(seeds: AddSeedsInput) => {
        gameService.send({
          type: "cropMachine.supplied",
          seeds,
          machineId: buildingId,
        });
        playActionSound("craft_start");
        syncMachine("SUPPLY_MACHINE");
      }}
      onHarvestPack={(packIndex: number) => {
        gameService.send({
          type: "cropMachine.harvested",
          packIndex,
          machineId: buildingId,
        });
        playActionSound("craft_collect");
        syncMachine("HARVEST_CROPS");
      }}
      onRemovePack={(packIndex: number) => {
        gameService.send({
          type: "cropMachine.packRemoved",
          packIndex,
          machineId: buildingId,
        });
        playActionSound("pickup_item");
        syncMachine("SUPPLY_MACHINE");
      }}
      onAddOil={(oil: number) => {
        gameService.send({
          type: "cropMachine.oilSupplied",
          oil,
          machineId: buildingId,
        });
        playActionSound("oil");
        syncMachine("SUPPLY_MACHINE");
      }}
    />
  );
};

/** [Building.tsx InProgressBuilding] the constructing panel + speed-up. */
const ConstructingModalHost: React.FC<{
  show: boolean;
  name: BuildingName;
  id: string;
  onClose: () => void;
}> = ({ show, name, id, onClose }) => {
  const { gameService, showAnimations } = useContext(Context);
  const state = useStateWhileShown(show);
  const building = state.buildings[name]?.find((b) => b.id === id);

  const isUpgradable =
    isBuildingUpgradable(name) &&
    (state[makeUpgradableBuildingKey(name)]?.level ?? 1) > 1;

  const onSpeedUp = (
    cost: number,
    paymentMethod: "gems" | "coins" = "gems",
  ) => {
    if (isUpgradable) {
      gameService.send({ type: "upgrade.spedUp", name, paymentMethod });
    } else {
      gameService.send({ type: "building.spedUp", name, id, paymentMethod });
    }
    playActionSound("speed_up");
    gameAnalytics.trackSink({
      currency: paymentMethod === "coins" ? "Coins" : "Gem",
      amount: cost,
      item: "Instant Build",
      type: "Fee",
    });
    onClose();
    if (showAnimations) {
      void import("canvas-confetti").then((confetti) => confetti.default());
    }
  };

  useCloseWhenMissing(show, !!building, onClose);

  if (!building) return null;

  return (
    <Modal show={show} onHide={onClose}>
      <CloseButtonPanel onClose={onClose}>
        <Constructing
          name={name}
          createdAt={building.createdAt ?? 0}
          readyAt={building.readyAt ?? 0}
          onClose={onClose}
          onInstantBuilt={onSpeedUp}
          state={state}
        />
      </CloseButtonPanel>
    </Modal>
  );
};

/** [Collectible.tsx InProgressCollectible] speed-up panel for placing SFTs. */
const CollectibleConstructingHost: React.FC<{
  show: boolean;
  name: CollectibleName;
  id: string;
  onClose: () => void;
}> = ({ show, name, id, onClose }) => {
  const { gameService, showAnimations } = useContext(Context);
  const state = useStateWhileShown(show);
  // [Home.tsx] collectibles under construction can stand on any surface;
  // collectible.spedUp looks them up the same way.
  const item = getCollectiblesAcrossLocations(state, name).find(
    (placed) => placed.id === id,
  );

  const onSpeedUp = (
    cost: number,
    paymentMethod: "gems" | "coins" = "gems",
  ) => {
    gameService.send({ type: "collectible.spedUp", name, id, paymentMethod });
    playActionSound("speed_up");
    gameAnalytics.trackSink({
      currency: paymentMethod === "coins" ? "Coins" : "Gem",
      amount: cost,
      item: "Instant Build",
      type: "Fee",
    });
    onClose();
    if (showAnimations) {
      void import("canvas-confetti").then((confetti) => confetti.default());
    }
  };

  useCloseWhenMissing(show, !!item, onClose);

  if (!item) return null;

  return (
    <Modal show={show} onHide={onClose}>
      <CloseButtonPanel onClose={onClose}>
        <CollectibleConstructingPanel
          name={name}
          createdAt={item.createdAt ?? 0}
          readyAt={item.readyAt ?? 0}
          onClose={onClose}
          onInstantBuilt={onSpeedUp}
        />
      </CloseButtonPanel>
    </Modal>
  );
};
