import { requestFlowerHarvest } from "features/game/actions/requestFlowerHarvest";
import type { GameState } from "features/game/types/game";
import { TemporaryCollectibleModal } from "features/game/components/TemporaryCollectibleModal";
import {
  getCollectibleExpiry,
  getCollectiblesAcrossLocations,
  type TemporaryCollectibleName,
} from "features/game/lib/collectibleBuilt";
import { ProjectModal } from "features/island/collectibles/components/Monument";
import type {
  MonumentName,
  VillageProjectName,
} from "features/game/types/monuments";
import { ProjectDetails } from "features/island/collectibles/components/Project";
import type { PlaceableLocation } from "features/game/types/collectibles";
import { useVisiting } from "lib/utils/visitUtils";
import { playActionSound } from "lib/utils/actionSounds";
import React, {
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useSelector } from "@xstate/react";
import { Transition } from "@headlessui/react";
import confetti from "canvas-confetti";

import snorklerBumpkin from "assets/npcs/snorkel_bumpkin.png";
import sharkBumpkin from "assets/npcs/shark.png";
import { SUNNYSIDE } from "assets/sunnyside";

import { Modal } from "components/ui/Modal";
import {
  DiscordNewsPreloader,
  LetterBoxModals,
} from "features/farming/mail/LetterBox";
import { SaltSculptureModal } from "features/island/collectibles/components/SaltSculpture";
import { RevealModals } from "./RevealModals";
import {
  useCloseWhenExpired,
  useCloseWhenRenewed,
} from "./useCloseWhenRenewed";
import { WeatherPlotModal, type WeatherPlotEvent } from "./WeatherPlotModal";
import { RenewPetShrine } from "features/game/components/RenewPetShrine";
import { BulkShrineModal } from "features/game/components/BulkShrineModal";
import { getShrineKey } from "features/game/lib/bulkShrines";
import { BumpkinPainting } from "features/home/components/BumpkinPainting";
import { WardrobeWearables } from "features/home/components/WardrobeWearables";
import { SleepingAnimalModal } from "features/barn/components/SleepingAnimalModal";
import { OuterPanel } from "components/ui/Panel";
import { GreenhouseOilModal } from "features/greenhouse/GreenhouseOilModal";
import { LockedAnimalModal } from "features/barn/components/LockedAnimalModal";
import { resolveAnimal } from "features/game/lib/animals";
import { MutantAnimalModal } from "features/farming/animals/components/MutantAnimalModal";
import type { AnimalBuildingKey, MutantAnimal } from "features/game/types/game";
import { PlayerModal } from "features/social/PlayerModal";
import { Discovery } from "features/social/Discovery";
import { Context as AuthContext } from "features/auth/lib/Provider";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { hasFeatureAccess } from "lib/flags";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";
import { RenewWeatherCollectible } from "features/game/components/RenewWeatherCollectible";
import { RenewWeatherItem } from "features/game/components/RenewWeatherItem";
import { UpgradeWildflowerLure } from "features/game/components/UpgradeWildflowerLure";
import type { WeatherItemName } from "features/game/types/weatherItems";
import {
  getWeatherItemStatus,
  WeatherItemStatusLabel,
} from "features/island/collectibles/components/WeatherItem";
import { CommunityBinModal } from "features/island/collectibles/components/communityBin/CommunityBinModal";
import {
  CommunityBinVisitorDialog,
  useCommunityBinVisitorView,
} from "features/island/collectibles/components/communityBin/CommunityBin";
import { isCommunityBinPlaced } from "features/game/types/communityBin";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";
import type { WeatherShopItem } from "features/game/types/calendar";
import { RemoveKuebikoModal } from "features/island/collectibles/RemoveKuebikoModal";
import { FishermanPuzzle } from "features/island/fisherman/FishingPuzzle";
import { BedContent } from "features/island/collectibles/components/Bed";
import type { BedName } from "features/game/types/game";
import { RemoveHungryCaterpillarModal } from "features/island/collectibles/RemoveHungryCaterpillarModal";
import { ObsidianShrineModal } from "features/island/collectibles/components/ObsidianShrine";
import type { PetShrineName } from "features/game/types/pets";
import { Panel } from "components/ui/Panel";
import { Label } from "components/ui/Label";
import { Button } from "components/ui/Button";
import { Box } from "components/ui/Box";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Loading } from "features/auth/components";
import {
  Expanding,
  ExpansionRequirements,
} from "components/ui/layouts/ExpansionRequirements";
import { SpecialEventModalContent } from "features/world/ui/SpecialEventModalContent";
import { PeteHelp } from "features/game/expansion/components/PeteHelp";
import { Guide } from "features/helios/components/hayseedHank/components/Guide";
import type { GuidePath } from "features/helios/components/hayseedHank/lib/guide";
import {
  IslandUpgraderModal,
  UPGRADE_DESCRIPTIONS,
  UPGRADE_MESSAGES,
  UPGRADE_PREVIEW,
} from "features/game/expansion/components/IslandUpgrader";
import { expansionRequirements } from "features/game/events/landExpansion/expandLand";
import { loadLayouts } from "features/game/actions/loadLayouts";
import {
  applyLayoutEffect,
  createLayoutEffect,
  flushPendingActions,
} from "features/game/actions/layoutEffects";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { PIXEL_SCALE, type StockableName } from "features/game/lib/constants";
import type {
  Bumpkin,
  ExpansionRequirements as IExpansionRequirements,
  AscensionIslandType,
  SavedLayout,
} from "features/game/types/game";
import { ASCENSION_ISLANDS, getIslandName } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { CROP_LIFECYCLE } from "features/island/plots/lib/plant";
import { NPC_WEARABLES } from "lib/npcs";
import { gameAnalytics } from "lib/gameAnalytics";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { translate } from "lib/i18n/translate";
import { useNow } from "lib/utils/hooks/useNow";
import type { FarmModalRequest, GameBridge } from "../bridge/GameBridge";
import {
  getRestockLists,
  getShipmentAmount,
  isRestockBoatVisible,
} from "../lib/restock";
import { SeasonalSeed } from "features/island/plots/components/SeasonalSeed";
import type { SeedName } from "features/game/types/seeds";
import { LavaPitModalContent } from "features/game/expansion/components/lavaPit/LavaPitModalContent";
import { FlowerBedModal } from "features/island/flowers/FlowerBedModal";
import { UpgradeSaltFarmModalPanel } from "features/game/expansion/components/salt/UpgradeSaltFarmModalPanel";
import { FishermanModal } from "features/island/fisherman/FishermanModal";
import { WaterTrapModal } from "features/island/fisherman/WaterTrapModal";
import { CrustaceanCaught } from "features/island/fisherman/CrustaceanCaught";
import {
  BeehiveLevel,
  claimFishingCatch,
  FishermanCaught,
  rememberDifficultCatch,
  FlowerCongratulations,
  FlowerInstaGrow,
} from "./farmModalContents";
import lightning from "assets/icons/lightning.png";
import { SpeakingText } from "features/game/components/SpeakingModal";
import { BeeSwarm } from "features/game/expansion/components/resources/beehive/BeeSwarm";
import { calculateSwarmBoost } from "features/game/events/landExpansion/harvestBeehive";
import { formatNumber } from "lib/utils/formatNumber";
import { BuildingModals } from "./BuildingModals";
import { CharacterModals } from "./CharacterModals";
import { CollectibleModals } from "./CollectibleModals";
import {
  MODAL_EXIT_MS,
  useCloseWhenMissing,
  useKeptRequests,
  useStateWhileShown,
} from "./keptModals";

/**
 * The React half of every in-world interaction: Phaser renders the sprite and
 * detects the click; the modal that opens lives here, one per FarmModalName.
 * Content mirrors the DOM components it replaces (named in each section) —
 * those components are deleted with the React farm at the flag flip.
 */

/**
 * [TimeWarpTotem.tsx / SuperTotem.tsx / Hourglass.tsx / PetShrine.tsx] the
 * detail view an ACTIVE booster opens: what it boosts, time left, and the
 * option to extend it.
 */
const TemporaryCollectibleHost: React.FC<{
  show: boolean;
  data: {
    name: TemporaryCollectibleName;
    id: string;
    location: PlaceableLocation;
  };
  onClose: () => void;
  onBulkRenew: () => void;
}> = ({ show, data, onClose, onBulkRenew }) => {
  const game = useStateWhileShown(show);
  const { isVisiting } = useVisiting();
  useCloseWhenExpired({ name: data.name, id: data.id, onClose, active: show });
  const placed = getCollectiblesAcrossLocations(game, data.name).find(
    (collectible) => collectible.id === data.id,
  );
  useCloseWhenMissing(show, !!placed, onClose);
  if (!placed) return null;
  return (
    <TemporaryCollectibleModal
      show={show}
      onHide={onClose}
      name={data.name}
      id={data.id}
      location={data.location}
      expiresAt={getCollectibleExpiry({
        name: data.name,
        collectible: placed,
      })}
      canExtend={!isVisiting}
      onBulkRenew={onBulkRenew}
    />
  );
};

/** [ObsidianShrine.tsx] the active shrine's bulk actions, until it expires. */
const ObsidianShrineHost: React.FC<{
  show: boolean;
  data: { id: string; createdAt: number; location?: PlaceableLocation };
  onClose: () => void;
  onBulkRenew: () => void;
}> = ({ show, data, onClose, onBulkRenew }) => {
  useCloseWhenExpired({
    name: "Obsidian Shrine",
    id: data.id,
    onClose,
    active: show,
  });
  return (
    <ObsidianShrineModal
      show={show}
      onClose={onClose}
      createdAt={data.createdAt}
      id={data.id}
      location={data.location ?? "farm"}
      onBulkRenew={onBulkRenew}
    />
  );
};

/** [WeatherProtection.tsx] renew a spent shield; closes once it's fresh. */
const RenewWeatherHost: React.FC<{
  show: boolean;
  name: WeatherShopItem;
  id: string;
  location?: PlaceableLocation;
  onClose: () => void;
}> = ({ show, name, id, location = "farm", onClose }) => {
  useCloseWhenRenewed({ name, id, kind: "used", onClose, active: show });
  return (
    <RenewWeatherCollectible
      show={show}
      onHide={onClose}
      name={name}
      id={id}
      location={location}
    />
  );
};

/** [WeatherItem.tsx] an unused Wildflower Lure's upgrade window. */
const UpgradeLureHost: React.FC<{
  id: string;
  location?: PlaceableLocation;
  onClose: () => void;
}> = ({ id, location = "farm", onClose }) => {
  const { gameService } = useContext(Context);
  const now = useNow({ live: true, intervalMs: PRE_ACTION_TICK_MS });
  const status = useSelector(
    gameService,
    useCallback(
      (state: MachineState) =>
        getWeatherItemStatus({
          game: state.context.state,
          name: "Wildflower Lure",
          id,
          now,
        }),
      [id, now],
    ),
  );
  return (
    <UpgradeWildflowerLure
      show
      onHide={onClose}
      id={id}
      location={location}
      status={
        <WeatherItemStatusLabel
          name="Wildflower Lure"
          status={status}
          canRenew={false}
        />
      }
    />
  );
};

const _binVisitorEnabled = (state: MachineState) =>
  state.matches("visiting") &&
  !!state.context.visitorState &&
  hasFeatureAccess(state.context.visitorState, "BUDDIES") &&
  hasFeatureAccess(state.context.state, "BUDDIES") &&
  isCommunityBinPlaced(state.context.state);

/**
 * [CommunityBin.tsx VisitorBin] fetches the visited farm's bin and hands the
 * art state and progress to the Phaser renderer.
 */
const CommunityBinHost: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const { gameService } = useContext(Context);
  const enabled = useSelector(gameService, _binVisitorEnabled);
  const view = useCommunityBinVisitorView({ enabled });
  const closed = view?.closed;
  const percentage = view?.percentage;

  useEffect(() => {
    bridge.communityBin.set(
      enabled && closed !== undefined && percentage !== undefined
        ? { closed, percentage }
        : null,
    );
  }, [bridge, enabled, closed, percentage]);

  return null;
};

/** [PetShrine.tsx / ObsidianShrine.tsx] closes once renewed or removed. */
const RenewPetShrineHost: React.FC<{
  show: boolean;
  name: PetShrineName | "Obsidian Shrine";
  id: string;
  location?: PlaceableLocation;
  onClose: () => void;
  onBulkRenew: () => void;
}> = ({ show, name, id, location = "farm", onClose, onBulkRenew }) => {
  useCloseWhenRenewed({ name, id, kind: "expired", onClose, active: show });
  return (
    <RenewPetShrine
      show={show}
      onHide={onClose}
      name={name}
      id={id}
      location={location}
      onBulkRenew={onBulkRenew}
    />
  );
};

/**
 * [SaltNodePlaceholder.tsx] the upgrade panel lives in the placeholder for
 * the next salt node, which unmounts once the upgrade lands; close then.
 */
const _saltFarmLevel = (state: MachineState) =>
  state.context.state.saltFarm?.level;

const UpgradeSaltFarmHost: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const level = useSelector(gameService, _saltFarmLevel);
  const [openedAt] = useState(level);
  useEffect(() => {
    if (level !== openedAt) onClose();
  }, [level, openedAt, onClose]);
  return <UpgradeSaltFarmModalPanel onClose={onClose} />;
};

const _unlockingFarmhand = (s: MachineState) => s.matches("unlockingFarmhand");
const _unlockingFarmhandSuccess = (s: MachineState) =>
  s.matches("unlockingFarmhandSuccess");
const _latestFarmhand = (s: MachineState) => {
  const farmHands = Object.values(s.context.state.farmHands.bumpkins);
  return farmHands[farmHands.length - 1]?.equipped;
};

/** [Bed.tsx] the unlock-farmhand modal against the UNCHANGED machine. */
const BedFarmhandHost: React.FC<{
  show: boolean;
  name: BedName;
  onClose: () => void;
}> = ({ show, name, onClose }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const unlockingFarmhand = useSelector(gameService, _unlockingFarmhand);
  const unlockingFarmhandSuccess = useSelector(
    gameService,
    _unlockingFarmhandSuccess,
  );
  const latestFarmhand = useSelector(gameService, _latestFarmhand);
  const isFarmhandUnlocking = unlockingFarmhand || unlockingFarmhandSuccess;

  return (
    <Modal
      show={show}
      onHide={isFarmhandUnlocking ? undefined : onClose}
      backdrop={isFarmhandUnlocking ? "static" : true}
    >
      <CloseButtonPanel
        onClose={isFarmhandUnlocking ? undefined : onClose}
        title={isFarmhandUnlocking ? undefined : t("unlock.farmhand")}
      >
        <BedContent
          name={name}
          handleContinue={() => {
            gameService.send({ type: "CONTINUE" });
            onClose();
          }}
          unlockingFarmhand={unlockingFarmhand}
          unlockingFarmhandSuccess={unlockingFarmhandSuccess}
          unlockFarmhand={() => {
            gameService.send({
              type: "farmHand.unlocked",
              effect: { type: "farmHand.unlocked" },
            });
            const sub = gameService.subscribe((s) => {
              if (s.matches("unlockingFarmhand")) return;
              sub.unsubscribe();
              if (s.matches("unlockingFarmhandSuccess"))
                playActionSound("unlock");
            });
          }}
          latestFarmhand={latestFarmhand}
        />
      </CloseButtonPanel>
    </Modal>
  );
};

// One shared empty value: a fresh {} per call re-rendered the host on every
// machine transition while maps was unset.
const NO_MAPS: NonNullable<GameState["fishing"]["wharf"]["maps"]> = {};
const _wharfMaps = (state: MachineState) =>
  state.context.state.fishing.wharf.maps ?? NO_MAPS;

/** [FishermanNPC.tsx] the map-piece puzzle gate before reeling in. */
const FishingChallengeHost: React.FC<{
  show: boolean;
  bridge: GameBridge;
  onDone: () => void;
  onMissed?: () => void;
  onClose: () => void;
}> = ({ show, bridge, onDone, onMissed, onClose }) => {
  const { gameService } = useContext(Context);
  const maps = useSelector(gameService, _wharfMaps);
  // [FishermanNPC.tsx reelIn] note the hard catches before the puzzle runs.
  useState(() =>
    rememberDifficultCatch(
      gameService.getSnapshot().context.state.fishing.wharf.caught ?? {},
    ),
  );
  return (
    <Modal show={show}>
      <Panel>
        <FishermanPuzzle
          onCatch={() => {
            onClose();
            onDone();
          }}
          onMiss={() => {
            // [FishermanNPC.tsx onChallengeLost] keep easy fish, mark
            // difficult fish as missed, play the caught clip and show what
            // was caught straight away.
            onMissed?.();
            bridge.dispatch({ type: "map.missed" } as never);
            playActionSound("fish_escape");
            bridge.dispatch({ type: "SAVE" } as never);
            bridge.farmModal.open("fisherman", { caught: true });
          }}
          onRetry={() => bridge.dispatch({ type: "fish.retried" } as never)}
          maps={maps}
        />
      </Panel>
    </Modal>
  );
};

/**
 * [PlayerNPC.tsx] PlayerModal + Discovery, wired to auth + airdrop access.
 * Memoised: it takes no props, and the shell above re-renders on every modal
 * open/close.
 */
const _rawToken = (state: AuthMachineState) =>
  state.context.user.rawToken ?? "";
const _loggedInFarmId = (state: MachineState) =>
  state.context.visitorId ?? state.context.farmId;
const _hasAirdropAccess = (state: MachineState) =>
  hasFeatureAccess(
    state.context.visitorState ?? state.context.state,
    "AIRDROP_PLAYER",
  );

const PlayerModalHost: React.FC = React.memo(function PlayerModalHost() {
  const { gameService } = useContext(Context);
  const { authService } = useContext(AuthContext);
  const token = useSelector(authService, _rawToken);
  const loggedInFarmId = useSelector(gameService, _loggedInFarmId);
  const hasAirdropAccess = useSelector(gameService, _hasAirdropAccess);
  return (
    <>
      <PlayerModal
        loggedInFarmId={loggedInFarmId}
        token={token}
        hasAirdropAccess={hasAirdropAccess}
      />
      <Discovery />
    </>
  );
});

/** [MovableComponent] removal side-effect warnings; confirm sends REMOVE. */
const RemoveWarningHost: React.FC<{
  bridge: GameBridge;
  data: {
    name: "Kuebiko" | "Hungry Caterpillar";
    id: string;
    action: string;
    /** [MovableComponent] the surface the item stands on. */
    location?: PlaceableLocation;
  };
  onClose: () => void;
}> = ({ bridge, data, onClose }) => {
  const onRemove = () => {
    bridge.landscaping.send({
      type: "REMOVE",
      event: data.action as never,
      id: data.id,
      name: data.name,
      location: data.location ?? "farm",
    });
    playActionSound("pickup_item");
    onClose();
  };
  if (data.name === "Kuebiko") {
    return <RemoveKuebikoModal onClose={onClose} onRemove={onRemove} />;
  }
  return <RemoveHungryCaterpillarModal onClose={onClose} onRemove={onRemove} />;
};

const _state = (state: MachineState) => state.context.state;

// Narrow, module-scope selectors for the always-mounted body: it must not
// re-render on every game event while some unrelated modal is open.
const _islandType = (state: MachineState) => state.context.state.island.type;
const _ascensionLevel = (state: MachineState) =>
  state.context.state.island.ascensionLevel ?? 0;
const _laTomatina = (state: MachineState) =>
  state.context.state.specialEvents.current["La Tomatina"];
const _season = (state: MachineState) => state.context.state.season.season;
const _bumpkin = (state: MachineState) => state.context.state.bumpkin;
const _restockVisible = (state: MachineState) =>
  isRestockBoatVisible(state.context.state);
const _waterWellBuilt = (state: MachineState) =>
  (state.context.state.buildings["Water Well"] ?? []).length > 0;
const _hasWaterWell = (state: MachineState) =>
  !!state.context.state.inventory["Water Well"]?.gte(1);

/** [RestockBoat.tsx] the shipment list + Replenish. */
const RestockBoatHost: React.FC<{ show: boolean; onClose: () => void }> = ({
  show,
  onClose,
}) => {
  const { t } = useAppTranslation();
  const { gameService, showAnimations } = useContext(Context);
  const visible = useSelector(gameService, _restockVisible);
  const state = useStateWhileShown(show);
  // One shipment per open: a second click before the unmount below lands
  // would send a second (rejected) restock.
  const sent = useRef(false);
  useEffect(() => {
    if (show) sent.current = false;
  }, [show]);
  // [RestockBoat.tsx] the boat AND its modal unmount at once once the
  // shipment has landed - no exit fade over an emptied list.
  if (!visible) return null;

  const { tools: restockTools, seeds: restockSeeds } = getRestockLists(state);

  return (
    <Modal show={show} onHide={onClose}>
      <CloseButtonPanel
        bumpkinParts={NPC_WEARABLES["pumpkin' pete"]}
        onClose={onClose}
      >
        <div className="p-1">
          <Label type="default" className="mb-2">
            {t("gems.shipment.arrived")}
          </Label>
          <p className="text-sm mb-2">{t("gems.shipment.success")}</p>
          <p className="text-sm mb-2">{t("gems.shipment.shops")}</p>
        </div>
        <div className="mt-1 h-auto overflow-y-auto overflow-x-hidden scrollable pl-1">
          {restockTools.length > 0 && (
            <Label
              icon={ITEM_DETAILS.Axe.image}
              type="default"
              className="ml-2 mb-1"
            >
              {t("tools")}
            </Label>
          )}
          <div className="flex flex-wrap mb-2">
            {restockTools.map(([item, amount]) => (
              <Box
                key={item}
                count={getShipmentAmount(
                  state,
                  item as StockableName,
                  amount as number,
                )}
                image={ITEM_DETAILS[item as StockableName].image}
              />
            ))}
          </div>
          {restockSeeds.length > 0 && (
            <Label
              icon={CROP_LIFECYCLE["Basic Biome"].Sunflower.seed}
              type="default"
              className="ml-2 mb-1"
            >
              {t("seeds")}
            </Label>
          )}
          <div className="flex flex-wrap mb-2">
            {restockSeeds.map(([item, amount]) => (
              <Box
                key={item}
                count={getShipmentAmount(
                  state,
                  item as StockableName,
                  amount as number,
                )}
                image={ITEM_DETAILS[item as StockableName].image}
              />
            ))}
          </div>
        </div>
        <Button
          onClick={() => {
            if (sent.current) return;
            sent.current = true;
            gameService.send({ type: "shipment.restocked" });
            playActionSound("buy");
            if (showAnimations) confetti();
            onClose();
          }}
        >
          {t("gems.replenish")}
        </Button>
      </CloseButtonPanel>
    </Modal>
  );
};

/** [UpcomingExpansion.tsx] the requirements modal. */
const ExpansionRequirementsHost: React.FC<{
  show: boolean;
  onClose: () => void;
}> = ({ show, onClose }) => {
  const state = useStateWhileShown(show);
  // The host stays mounted, so the clock restarts on each open instead of
  // freezing at its first mount.
  const now = useNow({ live: show, intervalMs: 60_000 });
  const { requirements, baseTimeSeconds, timeBoostsUsed } =
    expansionRequirements({ game: state, now });
  return (
    <Modal show={show} onHide={onClose}>
      <CloseButtonPanel
        bumpkinParts={NPC_WEARABLES.grimbly}
        onClose={onClose}
        container={OuterPanel}
      >
        {requirements && (
          <ExpansionRequirements
            state={state}
            inventory={state.inventory}
            coins={state.coins}
            bumpkin={state.bumpkin as Bumpkin}
            details={{ description: translate("landscape.expansion.one") }}
            onClose={onClose}
            requirements={requirements as IExpansionRequirements}
            baseTimeSeconds={baseTimeSeconds}
            timeBoostsUsed={timeBoostsUsed}
          />
        )}
      </CloseButtonPanel>
    </Modal>
  );
};

/** [Pontoon.tsx] speed up the expansion under construction. */
const PontoonHost: React.FC<{ show: boolean; onClose: () => void }> = ({
  show,
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const state = useStateWhileShown(show);
  // [Pontoon.tsx] the DOM modal goes with the pontoon; close the request
  // too, or the world's input gate stays shut.
  useCloseWhenMissing(show, !!state.expansionConstruction, onClose);
  return (
    <Modal show={show && !!state.expansionConstruction} onHide={onClose}>
      <Panel>
        {state.expansionConstruction && (
          <Expanding
            onClose={onClose}
            state={state}
            readyAt={state.expansionConstruction.readyAt}
            onInstantExpanded={(cost, paymentMethod = "gems") => {
              gameService.send({ type: "expansion.spedUp", paymentMethod });
              playActionSound("speed_up");
              gameAnalytics.trackSink({
                currency: paymentMethod === "coins" ? "Coins" : "Gem",
                amount: cost,
                item: "Instant Expand",
                type: "Fee",
              });
              onClose();
            }}
          />
        )}
      </Panel>
    </Modal>
  );
};

/** [Beehive.tsx] the swarm bonus, worked out only while it is showing. */
const BeehiveSwarmHost: React.FC<{ show: boolean; onClose: () => void }> = ({
  show,
  onClose,
}) => {
  const { t } = useAppTranslation();
  const state = useStateWhileShown(show);
  return (
    <Modal show={show} onHide={onClose}>
      <Panel className="relative space-y-1" bumpkinParts={NPC_WEARABLES.stevie}>
        <Label type="vibrant" icon={lightning}>
          {t("beehive.beeSwarm")}
        </Label>
        <SpeakingText
          message={[
            {
              text: t("beehive.pollinationCelebration", {
                amount: formatNumber(calculateSwarmBoost(0, state)),
              }),
            },
          ]}
          onClose={onClose}
        />
        <BeeSwarm />
      </Panel>
    </Modal>
  );
};

/** [Cow.tsx] sleeping / locked animal details. */
const AnimalInfoHost: React.FC<{
  building: AnimalBuildingKey;
  id: string;
  locked: boolean;
  onClose: () => void;
}> = ({ building, id, locked, onClose }) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  const stored = state[building].animals[id];
  // [Cow.tsx] the DOM modal goes with its animal; close the request too, or
  // the world's input gate stays shut.
  useCloseWhenMissing(true, !!stored, onClose);
  if (!stored) return null;
  // [Cow.tsx] the modal gets the animal with its live windowed wake time,
  // not the stored (possibly stale) awakeAt.
  const animal = resolveAnimal(stored, state);
  return (
    <CloseButtonPanel container={OuterPanel} onClose={onClose}>
      {locked ? (
        <LockedAnimalModal animal={animal} />
      ) : (
        <SleepingAnimalModal
          id={id}
          animal={animal}
          awakeAt={animal.awakeAt}
          onClose={onClose}
        />
      )}
    </CloseButtonPanel>
  );
};

/** [Monument.tsx] a completed monument's boost details. */
const ProjectCompleteHost: React.FC<{
  project: MonumentName;
  onClose: () => void;
}> = ({ project, onClose }) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  return (
    <ProjectModal
      project={project}
      onClose={onClose}
      state={state}
      cheers={state.socialFarming.villageProjects[project]?.cheers ?? 0}
    />
  );
};

/** [WaterTrapSpot.tsx] place a trap. */
const WaterTrapHost: React.FC<{ trapId: string; onClose: () => void }> = ({
  trapId,
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const waterTrap = useSelector(
    gameService,
    (state: MachineState) =>
      state.context.state.crabTraps.trapSpots?.[trapId]?.waterTrap,
  );
  return (
    <WaterTrapModal
      waterTrap={waterTrap ?? undefined}
      onPlace={(trapType, chum) => {
        gameService.send({
          type: "waterTrap.placed",
          trapId,
          waterTrap: trapType,
          chum,
        });
        playActionSound("place_item");
        gameService.send({ type: "SAVE" });
        onClose();
      }}
      onClose={onClose}
    />
  );
};

/** [NonFertilePlot.tsx] the water well warning. */
const NonFertilePlotContent: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const wellBuilt = useSelector(gameService, _waterWellBuilt);
  const hasWell = useSelector(gameService, _hasWaterWell);
  return (
    <CloseButtonPanel title={t("statements.crop.water")} onClose={onClose}>
      <div className="p-2">
        {t(
          wellBuilt
            ? "statements.upgrade.water.well"
            : hasWell
              ? "statements.water.well.needed.three"
              : "statements.water.well.needed.one",
        )}
        <img
          src={SUNNYSIDE.building.well}
          alt="well"
          width={PIXEL_SCALE * 25}
          className="mx-auto mt-4 mb-2"
        />
      </div>
    </CloseButtonPanel>
  );
};

/**
 * Host for every in-world modal. The shell tracks which modal is open; the
 * body mounts on the first open and then stays mounted, like the DOM farm's
 * modals inside each component: closing plays the close sound and exit fade,
 * and tabs/selections survive a reopen.
 *
 * The body holds ~40 <Modal>s. It reads only narrow slices; the modals
 * that need the whole state (restock, expansion requirements, the swarm
 * bonus...) read it in their own hosts, and only while they show
 * [useStateWhileShown], so a closed body does not re-render on every
 * harvest, chop and plant.
 */
export const FarmModals: React.FC<{
  bridge: GameBridge;
  /** Fires when any farm modal opens/closes, so the engine can gate input. */
  onOpenChange?: (open: boolean) => void;
  /** A nested page (marketplace, dashboards) is covering the farm. */
  hasNestedRoute?: boolean;
}> = ({ bridge, onOpenChange, hasNestedRoute }) => {
  "use no memo";

  const [open, setOpen] = useState<FarmModalRequest | undefined>();
  // Flows inside the body that outlive `open` (the island-upgrade sequence).
  const [busy, setBusy] = useState(false);

  const { gameService } = useContext(Context);
  useEffect(() => {
    const lifetime = new AbortController();
    const unsubscribeHarvestSound = bridge.onGameEvent((event) => {
      if (event.type === "flower.harvested") playActionSound("harvest");
    });
    const unsubscribe = bridge.farmModal.subscribe((request) => {
      if (request.name !== "flowerHarvest") {
        setOpen(request);
        return;
      }

      const id = request.data;
      if (typeof id !== "string") return;
      void requestFlowerHarvest(
        gameService,
        id,
        (confirm) =>
          setOpen({ name: "flowerCongratulations", data: { id, confirm } }),
        lifetime.signal,
      );
    });
    return () => {
      lifetime.abort();
      unsubscribe();
      unsubscribeHarvestSound();
    };
  }, [bridge, gameService]);
  useEffect(
    () =>
      bridge.farmModal.subscribeClose((modal, matches) =>
        setOpen((current) =>
          current?.name === modal && (!matches || matches(current.data))
            ? undefined
            : current,
        ),
      ),
    [bridge],
  );

  const close = useCallback(() => setOpen(undefined), []);

  const anyOpen = open !== undefined || busy;
  useEffect(() => {
    onOpenChange?.(anyOpen);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [anyOpen]);

  const [everOpened, setEverOpened] = useState(false);
  if (anyOpen && !everOpened) setEverOpened(true);

  return (
    <>
      {/* [PlayerNPC.tsx] global social singletons the DOM mounts alongside
          the player bumpkin — the visited-player profile and Discovery. They
          open through playerModalManager, not the bridge, so they stay
          mounted. */}
      {/* [Land.tsx] nested pages mount their own player modal. */}
      {!hasNestedRoute && <PlayerModalHost />}
      {/* [LetterBox.tsx useDiscordNewsAlert] the DOM mailbox preloads the
          Discord news on farm load so the unread alert shows straight away. */}
      <DiscordNewsPreloader />
      <CommunityBinHost bridge={bridge} />
      {(anyOpen || everOpened) && (
        <FarmModalsBody
          bridge={bridge}
          open={open}
          close={close}
          onBusyChange={setBusy}
        />
      )}
    </>
  );
};

const FarmModalsBody: React.FC<{
  bridge: GameBridge;
  open: FarmModalRequest | undefined;
  close: () => void;
  onBusyChange: (busy: boolean) => void;
}> = ({ bridge, open, close, onBusyChange }) => {
  const flowerConfirmation =
    open?.name === "flowerCongratulations"
      ? (open.data as { id: string; confirm: () => void })
      : undefined;
  const { t } = useAppTranslation();
  const { gameService, showAnimations, selectedItem } = useContext(Context);
  const islandType = useSelector(gameService, _islandType);
  const ascensionLevel = useSelector(gameService, _ascensionLevel);
  const laTomatina = useSelector(gameService, _laTomatina);
  const season = useSelector(gameService, _season);
  const bumpkin = useSelector(gameService, _bumpkin);

  // [FishermanNPC.tsx] the caught modal claims once it has finished closing.
  const claimOnExit = useRef(false);

  // [TravelTeaser.tsx] tabs
  const [peteTab, setPeteTab] = useState<"explore" | "guide">("explore");
  const [guide, setGuide] = useState<GuidePath>();

  // [IslandUpgrader.tsx] upgrade flow
  const [showTravelAnimation, setShowTravelAnimation] = useState(false);
  const [showUpgraded, setShowUpgraded] = useState(false);

  const { openModal } = useContext(ModalContext);
  const weatherOn = useTimeBasedFeatureAccess("WEATHER");
  // [IslandUpgrader.tsx onContinue] new to spring: Bailey introduces the
  // weather, then the forecast.
  const onUpgradedContinue = () => {
    setShowUpgraded(false);
    if (islandType === "spring" && weatherOn) openModal("WEATHER_INTRO");
  };

  // [IslandUpgrader.tsx onClose] no closing mid-travel, from either the
  // backdrop or the modal's own close button.
  const closeUpgrader = () => {
    if (showTravelAnimation) return;
    close();
  };

  const busy = showTravelAnimation || showUpgraded;
  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  // [IslandUpgrader.tsx] the layout offered for one-tap re-apply in the
  // post-upgrade modal (later ascensions only, when the pointer resolves).
  const [reapplyLayout, setReapplyLayout] = useState<SavedLayout | undefined>();
  const [reapplying, setReapplying] = useState(false);

  const onUpgrade = async ({ saveLayout }: { saveLayout: boolean }) => {
    // Captured before the upgrade mutates the island.
    const islandBefore = gameService.getSnapshot().context.state.island.type;
    const wasAscensionUpgrade = hasRequiredIslandExpansion(
      islandBefore,
      "volcano",
    );
    const wasFirstAscension = islandBefore === "volcano";

    setShowTravelAnimation(true);
    const travelWait = new Promise((resolve) => setTimeout(resolve, 2000));

    // "Save my current layout": snapshot the pre-ascension farm as the
    // post-ascension re-apply target. Flush first so the server snapshot
    // includes any unsent local actions.
    if (saveLayout) {
      try {
        await flushPendingActions(gameService);
        const {
          farmId,
          rawToken,
          state: game,
        } = gameService.getSnapshot().context;
        await createLayoutEffect({
          farmId: farmId as number,
          token: rawToken as string,
          state: game,
          markAscension: true,
        });
      } catch {
        // Non-fatal: the layout can be saved later from Saved Layouts.
      }
    }

    await travelWait;

    close();
    gameService.send({ type: "PAUSE" });
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // The scene recentres the camera on the land base when this lands
    // [useScrollIntoView(Section.GenesisBlock)].
    gameService.send({ type: "farm.upgraded" });
    playActionSound("upgrade");
    gameService.send({ type: "SAVE" });
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Later ascensions reset the land: offer the saved ascension layout.
    if (wasAscensionUpgrade && !wasFirstAscension) {
      try {
        const token = gameService.getSnapshot().context.rawToken as string;
        const data = await loadLayouts({ token });
        setReapplyLayout(
          data.layouts.find((layout) => layout.id === data.ascensionLayoutId),
        );
      } catch {
        // Non-fatal: the player can apply it from Saved Layouts.
      }
    }

    setShowUpgraded(true);
    gameService.send({ type: "PLAY" });

    setShowTravelAnimation(false);
    if (showAnimations) confetti();
  };

  const onReapplyLayout = async () => {
    if (!reapplyLayout || reapplying) return;
    setReapplying(true);
    try {
      // Waits for the upgrade's autosave, so the server applies the layout
      // to the post-ascension farm.
      await flushPendingActions(gameService);
      const {
        farmId,
        rawToken,
        state: game,
      } = gameService.getSnapshot().context;
      const result = await applyLayoutEffect({
        farmId: farmId as number,
        token: rawToken as string,
        id: reapplyLayout.id,
        state: game,
      });
      gameService.send({ type: "LAYOUT_APPLIED", state: result.gameState });
    } catch {
      // Non-fatal: the player can apply it from Saved Layouts.
    } finally {
      setReapplying(false);
      setReapplyLayout(undefined);
      setShowUpgraded(false);
    }
  };

  const isAscensionIsland = ASCENSION_ISLANDS.includes(
    islandType as AscensionIslandType,
  );
  const welcomeMessage = isAscensionIsland
    ? t("islandupgrade.welcomeAscensionIsland", {
        island: getIslandName(islandType),
        level: ascensionLevel,
      })
    : UPGRADE_MESSAGES[islandType];
  const upgradePreview = UPGRADE_PREVIEW[islandType];

  // [LaTomatina.tsx] the DOM modal goes with its entity; close the request
  // too, or the world's input gate stays shut. (Pontoon and the animal
  // details close from their own hosts.)
  useCloseWhenMissing(open?.name === "laTomatina", !!laTomatina, close);

  // Hosts the DOM keeps mounted inside their component, one per instance.
  const weatherPlots = useKeptRequests<{ event: WeatherPlotEvent }>(
    open,
    "weatherPlot",
    (data) => data.event,
  );
  const bedFarmhands = useKeptRequests<{ name: BedName }>(
    open,
    "bedFarmhand",
    (data) => data.name,
  );
  // Hosts whose DOM component unmounts once the flow is done (renewed,
  // expired, caught): fade out, then start fresh.
  const fishingChallenges = useKeptRequests<{
    onDone: () => void;
    onMissed?: () => void;
  }>(open, "fishingChallenge", undefined, MODAL_EXIT_MS);
  const mutants = useKeptRequests<{
    mutant: MutantAnimal;
    onContinue?: () => void;
  }>(open, "mutantAnimal", undefined, MODAL_EXIT_MS);
  const renewWeathers = useKeptRequests<{
    name: WeatherShopItem;
    id: string;
    location?: PlaceableLocation;
  }>(open, "renewWeather", (data) => `${data.name}#${data.id}`, MODAL_EXIT_MS);
  const renewPetShrines = useKeptRequests<{
    name: PetShrineName | "Obsidian Shrine";
    id: string;
    location?: PlaceableLocation;
  }>(
    open,
    "renewPetShrine",
    (data) => `${data.name}#${data.id}`,
    MODAL_EXIT_MS,
  );
  const temporaryCollectibles = useKeptRequests<{
    name: TemporaryCollectibleName;
    id: string;
    location: PlaceableLocation;
  }>(
    open,
    "temporaryCollectible",
    (data) => `${data.name}#${data.id}`,
    MODAL_EXIT_MS,
  );
  const obsidianShrines = useKeptRequests<{
    id: string;
    createdAt: number;
    location?: PlaceableLocation;
  }>(open, "obsidianShrine", (data) => data.id, MODAL_EXIT_MS);
  const bulkShrines = useKeptRequests<{ shrineKey: string }>(
    open,
    "bulkShrines",
    (data) => data.shrineKey,
    MODAL_EXIT_MS,
  );
  const openBulkShrines = (shrine: { name: string; id: string }) =>
    bridge.farmModal.open("bulkShrines", { shrineKey: getShrineKey(shrine) });
  const goldenShrines = useKeptRequests(
    open,
    "goldenShrine",
    () => "goldenShrine",
    MODAL_EXIT_MS,
  );

  const closeIcon = (onClick: () => void) => (
    <img
      src={SUNNYSIDE.icons.close}
      className="absolute cursor-pointer z-20"
      onClick={onClick}
      style={{
        top: `${PIXEL_SCALE * 6}px`,
        right: `${PIXEL_SCALE * 6}px`,
        width: `${PIXEL_SCALE * 11}px`,
      }}
    />
  );

  return (
    <>
      {/* [Snorkler.tsx] */}
      <Modal show={open?.name === "snorkler"} onHide={close}>
        <img
          className="absolute w-48 left-4 -top-32 -z-10"
          src={snorklerBumpkin}
        />
        <Panel>
          <div className="p-2">
            {closeIcon(close)}
            <p>{t("snorkler.vastOcean")}</p>
            <p className="mt-2">{t("snorkler.goldBeneath")}</p>
          </div>
        </Panel>
      </Modal>

      {/* [SharkBumpkin.tsx] */}
      <Modal show={open?.name === "sharkBumpkin"} onHide={close}>
        <img
          className="absolute w-64 left-4 -top-44 -z-10"
          src={sharkBumpkin}
        />
        <Panel>
          {closeIcon(close)}
          <div className="py-2 px-1">
            <p>{t("sharkBumpkin.dialogue.shhhh")}</p>
            <p className="mt-2">{t("sharkBumpkin.dialogue.scareGoblins")}</p>
          </div>
        </Panel>
      </Modal>

      {/* [TravelTeaser.tsx] */}
      <Modal show={open?.name === "travelTeaser"} onHide={close}>
        <CloseButtonPanel
          bumpkinParts={NPC_WEARABLES["pumpkin' pete"]}
          onClose={close}
          tabs={[
            {
              id: "explore",
              icon: SUNNYSIDE.icons.expression_chat,
              name: t("explore"),
            },
            {
              id: "guide",
              icon: SUNNYSIDE.icons.expression_confused,
              name: t("guide"),
            },
          ]}
          currentTab={peteTab}
          setCurrentTab={setPeteTab}
        >
          <div
            style={{ maxHeight: "300px" }}
            className="scrollable overflow-y-auto"
          >
            {peteTab === "explore" && <PeteHelp />}
            {peteTab === "guide" && (
              <Guide selected={guide} onSelect={setGuide} />
            )}
          </div>
        </CloseButtonPanel>
      </Modal>

      {/* [RestockBoat.tsx] */}
      <RestockBoatHost show={open?.name === "restockBoat"} onClose={close} />

      {/* [LaTomatina.tsx] */}
      <Modal show={open?.name === "laTomatina" && !!laTomatina} onHide={close}>
        <CloseButtonPanel onClose={close}>
          {laTomatina && (
            <SpecialEventModalContent
              event={laTomatina}
              eventName="La Tomatina"
              onClose={close}
            />
          )}
        </CloseButtonPanel>
      </Modal>

      {/* [IslandUpgrader.tsx] */}
      <Modal show={open?.name === "islandUpgrader"} onHide={closeUpgrader}>
        <IslandUpgraderModal onUpgrade={onUpgrade} onClose={closeUpgrader} />
      </Modal>
      {createPortal(
        <Transition
          show={showTravelAnimation}
          enter="transform transition-opacity duration-1000"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="transform transition-opacity duration-1000"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
          as={Fragment}
        >
          <div
            style={{ zIndex: 9999999 }}
            className="bg-black text-white fixed inset-0 pointer-events-none flex justify-center items-center"
          >
            <Loading text={t("islandupgrade.exploring")} />
          </div>
        </Transition>,
        document.body,
      )}
      <Modal show={showUpgraded}>
        <CloseButtonPanel bumpkinParts={NPC_WEARABLES.grubnuk}>
          <div className="p-2">
            <p className="text-sm mb-2">{welcomeMessage}</p>
            <p className="text-xs mb-2">{UPGRADE_DESCRIPTIONS[islandType]}</p>
            {upgradePreview && (
              <img src={upgradePreview} className="w-full rounded-md mb-2" />
            )}
            <p className="text-xs mb-2">{t("islandupgrade.itemsReturned")}</p>
          </div>
          {reapplyLayout && (
            <Button
              disabled={reapplying}
              className="mb-1"
              onClick={onReapplyLayout}
            >
              {t("islandupgrade.reapplyLayout", { name: reapplyLayout.name })}
            </Button>
          )}
          <Button disabled={reapplying} onClick={onUpgradedContinue}>
            {t("continue")}
          </Button>
        </CloseButtonPanel>
      </Modal>

      {/* [Pontoon.tsx] speed-up */}
      <PontoonHost show={open?.name === "pontoon"} onClose={close} />

      {/* [Plot.tsx] out-of-season seed warning */}
      <Modal show={open?.name === "seasonalSeed"} onHide={close}>
        <SeasonalSeed
          seed={selectedItem as SeedName}
          season={season}
          onClose={close}
        />
      </Modal>

      {/* [NonFertilePlot.tsx] water well warning */}
      <Modal show={open?.name === "nonFertilePlot"} onHide={close}>
        <NonFertilePlotContent onClose={close} />
      </Modal>

      {/* [LavaPit.tsx] start/collect flow */}
      <Modal show={open?.name === "lavaPit"} onHide={close}>
        {open?.name === "lavaPit" && typeof open.data === "string" && (
          <LavaPitModalContent id={open.data} onClose={close} />
        )}
      </Modal>

      {/* [FlowerBed.tsx] plant / cross-breed */}
      <Modal show={open?.name === "flowerBed"} onHide={close}>
        {open?.name === "flowerBed" && typeof open.data === "string" && (
          <FlowerBedModal id={open.data} onClose={close} />
        )}
      </Modal>

      {/* [FlowerBed.tsx] insta-grow */}
      <Modal show={open?.name === "flowerInstaGrow"} onHide={close}>
        {open?.name === "flowerInstaGrow" && typeof open.data === "string" && (
          <FlowerInstaGrow id={open.data} onClose={close} />
        )}
      </Modal>

      {/* [FlowerBed.tsx] first-harvest congratulations */}
      {/* [TornadoPlot/TsunamiPlot/GreatFreezePlot] destroyed-crops info */}
      {weatherPlots.map(({ key, data, show }) => (
        <WeatherPlotModal
          key={key}
          show={show}
          event={data.event}
          onClose={close}
        />
      ))}

      {/* [GenieLamp/ManekiNeko/FestiveTree] reveal flows */}
      <RevealModals bridge={bridge} open={open} onClose={close} />

      {/* [Bed.tsx] unlock-farmhand flow */}
      {bedFarmhands.map(({ key, data, show }) => (
        <BedFarmhandHost
          key={key}
          show={show}
          name={data.name}
          onClose={close}
        />
      ))}

      {/* [FishermanNPC.tsx] treasure-map fishing puzzle before the reel */}
      {fishingChallenges.map(({ key, data, show }) => (
        <FishingChallengeHost
          key={key}
          show={show}
          bridge={bridge}
          onDone={data.onDone}
          onMissed={data.onMissed}
          onClose={close}
        />
      ))}

      {/* [MovableComponent] Kuebiko / Hungry Caterpillar removal warnings */}
      {open?.name === "removeWarning" && (
        <RemoveWarningHost
          bridge={bridge}
          data={
            open.data as {
              name: "Kuebiko" | "Hungry Caterpillar";
              id: string;
              action: string;
              location?: PlaceableLocation;
            }
          }
          onClose={close}
        />
      )}

      {/* [Home.tsx] the bumpkin painting on the interior wall */}
      <Modal show={open?.name === "bumpkinPainting"} onHide={close}>
        {open?.name === "bumpkinPainting" && bumpkin && (
          <BumpkinPainting bumpkin={bumpkin} onClose={close} />
        )}
      </Modal>

      {/* [Wardrobe.tsx] the wardrobe collectible's wearables panel */}
      <Modal show={open?.name === "wardrobe"} onHide={close}>
        <CloseButtonPanel
          onClose={close}
          container={OuterPanel}
          tabs={[
            {
              id: "wardrobe",
              icon: SUNNYSIDE.decorations.wardrobe,
              name: t("wardrobe"),
            },
          ]}
        >
          <WardrobeWearables />
        </CloseButtonPanel>
      </Modal>

      {/* [GreenhouseOil.tsx] the add-oil modal */}
      <GreenhouseOilModal
        show={open?.name === "greenhouseOil"}
        onHide={close}
      />

      {/* [Cow.tsx] sleeping-animal details, opened from the animal houses */}
      <Modal show={open?.name === "animalDetails"} onHide={close}>
        {open?.name === "animalDetails" && (
          <AnimalInfoHost
            {...(open.data as { building: AnimalBuildingKey; id: string })}
            locked={false}
            onClose={close}
          />
        )}
      </Modal>

      {/* [Cow.tsx] over-capacity (locked) animal info */}
      <Modal show={open?.name === "animalLocked"} onHide={close}>
        {open?.name === "animalLocked" && (
          <AnimalInfoHost
            {...(open.data as { building: AnimalBuildingKey; id: string })}
            locked
            onClose={close}
          />
        )}
      </Modal>

      {/* [Cow.tsx] mutant-animal reveal before the claim */}
      {mutants.map(({ key, data, show }) => (
        <MutantAnimalModal
          key={key}
          mutant={data.mutant}
          show={show}
          onContinue={() => {
            close();
            data.onContinue?.();
          }}
        />
      ))}

      {/* [WeatherProtection.tsx] renew a spent weather shield */}
      {renewWeathers.map(({ key, data, show }) => (
        <RenewWeatherHost
          key={key}
          show={show}
          name={data.name}
          id={data.id}
          location={data.location}
          onClose={close}
        />
      ))}

      {/* [WeatherItem.tsx] renew a used weather item */}
      {open?.name === "renewWeatherItem" && (
        <RenewWeatherItem
          show
          onHide={close}
          name={(open.data as { name: WeatherItemName }).name}
          id={(open.data as { id: string }).id}
          location={
            (open.data as { location?: PlaceableLocation }).location ?? "farm"
          }
        />
      )}

      {/* [WeatherItem.tsx] upgrade an unused Wildflower Lure */}
      {open?.name === "upgradeLure" && (
        <UpgradeLureHost
          id={(open.data as { id: string }).id}
          location={(open.data as { location?: PlaceableLocation }).location}
          onClose={close}
        />
      )}

      {/* [CommunityBin.tsx OwnerBin / VisitorBin] */}
      {open?.name === "communityBin" && (
        <Modal show onHide={close}>
          <CommunityBinModal onClose={close} />
        </Modal>
      )}
      {open?.name === "communityBinVisitor" && (
        <CommunityBinVisitorDialog onClose={close} />
      )}

      {/* [PetShrine.tsx / ObsidianShrine.tsx] expired-shrine renewal */}
      {renewPetShrines.map(({ key, data, show }) => (
        <RenewPetShrineHost
          key={key}
          show={show}
          name={data.name}
          id={data.id}
          location={data.location}
          onClose={close}
          onBulkRenew={() => openBulkShrines(data)}
        />
      ))}

      {/* Several shrines at once: renew the expired, extend the active */}
      {bulkShrines.map(({ key, data, show }) => (
        <BulkShrineModal
          key={key}
          show={show}
          onClose={close}
          openedKey={data.shrineKey}
        />
      ))}

      {/* Active boosters: details + extend */}
      {temporaryCollectibles.map(({ key, data, show }) => (
        <TemporaryCollectibleHost
          key={key}
          show={show}
          data={data}
          onClose={close}
          onBulkRenew={() => openBulkShrines(data)}
        />
      ))}

      {/* [Monument.tsx] a completed monument's boost details */}
      <Modal show={open?.name === "projectComplete"} onHide={close}>
        {open?.name === "projectComplete" && (
          <ProjectCompleteHost
            project={(open.data as { project: MonumentName }).project}
            onClose={close}
          />
        )}
      </Modal>

      {/* [Project.tsx] a village project's details: start, progress, collect */}
      <Modal show={open?.name === "villageProject"} onHide={close}>
        {open?.name === "villageProject" && (
          <ProjectDetails
            project={(open.data as { project: VillageProjectName }).project}
            onClose={close}
          />
        )}
      </Modal>

      {/* [ObsidianShrine.tsx] active bulk plant/harvest/fertilise */}
      {obsidianShrines.map(({ key, data, show }) => (
        <ObsidianShrineHost
          key={key}
          show={show}
          data={data}
          onClose={close}
          onBulkRenew={() =>
            openBulkShrines({ name: "Obsidian Shrine", id: data.id })
          }
        />
      ))}

      {/* The Golden Shrine's permanent bulk plant/harvest/fertilise */}
      {goldenShrines.map(({ key, show }) => (
        <ObsidianShrineModal
          key={key}
          show={show}
          onClose={close}
          createdAt={0}
          golden
        />
      ))}

      {/* [SaltSculpture.tsx] level buffs + upgrade */}
      <SaltSculptureModal
        show={open?.name === "saltSculpture"}
        onClose={close}
      />

      {/* [LetterBox.tsx] mailbox: news / daily gift / community */}
      <LetterBoxModals isOpen={open?.name === "letterBox"} onClose={close} />

      {/* [FlowerBed.tsx] no onHide: only OK closes (and harvests) */}
      <Modal show={open?.name === "flowerCongratulations"}>
        {flowerConfirmation && (
          <FlowerCongratulations
            key={flowerConfirmation.id}
            id={flowerConfirmation.id}
            onConfirm={() => {
              close();
              flowerConfirmation.confirm();
            }}
          />
        )}
      </Modal>

      {/* [Beehive.tsx] honey level */}
      <Modal size="sm" show={open?.name === "beehiveLevel"} onHide={close}>
        {open?.name === "beehiveLevel" && typeof open.data === "string" && (
          <BeehiveLevel
            id={open.data}
            onHarvest={() => {
              // [Beehive.tsx handleHarvestHoney]
              const id = open.data as string;
              const hadSwarm =
                gameService.getSnapshot().context.state.beehives[id]?.swarm;
              const next = bridge.dispatch({ type: "beehive.harvested", id });
              playActionSound("honey");
              if (
                hadSwarm &&
                next.context.state.beehives[id]?.swarm === false
              ) {
                bridge.farmModal.open("beehiveSwarm");
              } else {
                close();
              }
            }}
          />
        )}
      </Modal>

      {/* [Beehive.tsx] swarm bonus */}
      <BeehiveSwarmHost show={open?.name === "beehiveSwarm"} onClose={close} />

      {/* [UpgradeSaltFarm] */}
      <Modal show={open?.name === "upgradeSaltFarm"} onHide={close}>
        {open?.name === "upgradeSaltFarm" && (
          <UpgradeSaltFarmHost onClose={close} />
        )}
      </Modal>

      {/* [Fisherman.tsx / FishermanNPC.tsx] */}
      <Modal
        show={open?.name === "fisherman"}
        onHide={() => {
          if ((open?.data as { caught?: boolean } | undefined)?.caught) {
            claimOnExit.current = true;
          }
          close();
        }}
        onExited={() => {
          if (!claimOnExit.current) return;
          claimOnExit.current = false;
          claimFishingCatch(gameService);
        }}
      >
        {open?.name === "fisherman" &&
          ((open.data as { locked?: boolean } | undefined)?.locked ? (
            // [FishermanNPC.tsx:505-517]
            <CloseButtonPanel onClose={close}>
              <div className="flex flex-col items-center">
                <Label
                  className="mt-2"
                  icon={SUNNYSIDE.icons.lock}
                  type="danger"
                >
                  {t("warning.level.required", { lvl: 5 })}
                </Label>
                <img
                  src={ITEM_DETAILS.Rod.image}
                  className="w-10 mx-auto my-2"
                />
                <p className="text-sm text-center mb-2">
                  {t("statements.visit.firePit")}
                </p>
              </div>
            </CloseButtonPanel>
          ) : (open.data as { caught?: boolean } | undefined)?.caught ? (
            <FishermanCaught
              onClose={() => {
                claimOnExit.current = true;
                close();
              }}
            />
          ) : (
            <FishermanModal
              onClose={close}
              onCast={(
                bait,
                chum,
                multiplier,
                guaranteedCatch,
                reelPacksToBuy,
              ) => {
                gameService.send({
                  type: "rod.casted",
                  bait,
                  chum,
                  multiplier,
                  guaranteedCatch,
                  reelPacksToBuy,
                });
                gameService.send({ type: "SAVE" });
                close();
              }}
            />
          ))}
      </Modal>

      {/* [WaterTrapSpot.tsx] place a trap */}
      <Modal show={open?.name === "waterTrap"} onHide={close}>
        {open?.name === "waterTrap" && typeof open.data === "string" && (
          <WaterTrapHost trapId={open.data} onClose={close} />
        )}
      </Modal>

      {/* [WaterTrapSpot.tsx] catch collected */}
      <Modal show={open?.name === "crustaceanCaught"} onHide={close}>
        {open?.name === "crustaceanCaught" && (
          <CrustaceanCaught
            collectedCatch={
              open.data as { item: never; amount: number } | undefined
            }
            onClose={close}
          />
        )}
      </Modal>

      {/* [UpcomingExpansion.tsx] requirements */}
      <ExpansionRequirementsHost
        show={open?.name === "expansionRequirements"}
        onClose={close}
      />

      {/* Buildings [BuildingRenderer clicks] */}
      <BuildingModals open={open} onClose={close} />

      {/* Characters [PlayerRenderer/PetRenderer/AirdropRenderer clicks] */}
      <CharacterModals open={open} onClose={close} />

      {/* Collectibles with a modal of their own [NyonStatue / Observatory] */}
      <CollectibleModals open={open} onClose={close} />
    </>
  );
};
