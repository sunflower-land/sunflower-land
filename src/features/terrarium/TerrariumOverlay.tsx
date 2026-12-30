import { useContext, useEffect, useEffectEvent, useRef, useState } from "react";
import type React from "react";
import { useSelector } from "@xstate/react";

import { useCountOpenModal } from "components/ui/openModals";
import { nextSceneKey } from "features/farmEngine/core/engineHost";
import { playOnOverlay } from "features/farmEngine/eventBanners/bannerOverlay";
import { UpgradeBuildingModal } from "features/game/expansion/components/UpgradeBuildingModal";
import {
  BUILDING_UPGRADES,
  getMaxBuildingUpgradeLevel,
} from "features/game/events/landExpansion/upgradeBuilding";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import type { EggTier } from "features/game/types/expeditionItems";
import {
  getTerrariumCapacity,
  getTerrariumIncubatorSlots,
} from "features/game/types/terrariumLevels";
import { useSound } from "lib/utils/hooks/useSound";
import { useVisiting } from "lib/utils/visitUtils";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import {
  applyMockDrop,
  getMockProgress,
  getMockResult,
  getMockTerrarium,
  type MockTerrarium,
  saveMockTerrarium,
  startMockIncubation,
} from "./lib/mockTerrarium";
import { TerrariumDropModal, type TerrariumDrop } from "./TerrariumDropModal";
import { TerrariumIncubateModal } from "./TerrariumIncubateModal";
import { TerrariumScene } from "./TerrariumScene";

const _level = (state: MachineState) => state.context.state.terrarium?.level;

const _farmId = (state: MachineState) => state.context.farmId;

const MAX_LEVEL = getMaxBuildingUpgradeLevel(BUILDING_UPGRADES.Terrarium);

interface Props {
  onClose: () => void;
}

/**
 * Shows the Terrarium's Phaser popup for as long as this is mounted, and the
 * modals over it. To the rest of the app the popup is an open modal
 * like any other, so the farm behind it stops listening and slows down.
 */
export const TerrariumOverlay: React.FC<Props> = ({ onClose }) => {
  const { gameService } = useContext(Context);
  const savedLevel = useSelector(gameService, _level);
  const farmId = useSelector(gameService, _farmId);
  const { isVisiting } = useVisiting();
  const { t } = useAppTranslation();
  const [showUpgrade, setShowUpgrade] = useState(false);
  const sceneRef = useRef<TerrariumScene | undefined>(undefined);

  const openSound = useSound("open");
  const closeSound = useSound("close");
  useCountOpenModal(true);

  const level = savedLevel ?? 1;
  const capacity = getTerrariumCapacity(level);
  const incubatorSlots = getTerrariumIncubatorSlots(level);
  // Mock data: what is changed here lasts until the page reloads.
  const [terrarium, setTerrarium] = useState(() =>
    getMockTerrarium(farmId, level),
  );
  const changeTerrarium = (changed: MockTerrarium) => {
    saveMockTerrarium(farmId, changed);
    setTerrarium(changed);
  };
  const { dragonlings, incubating, eggs } = terrarium;
  const used = dragonlings.length + incubating.length;
  // Kept while its modal fades out.
  const [drop, setDrop] = useState<TerrariumDrop>();
  const [showDrop, setShowDrop] = useState(false);
  /** The Egg dropped in the dome, if that is how it was opened. */
  const [droppedEgg, setDroppedEgg] = useState<EggTier>();
  const [showIncubate, setShowIncubate] = useState(false);
  // Without a saved level there is nothing to upgrade.
  const canUpgrade =
    savedLevel !== undefined && savedLevel < MAX_LEVEL && !isVisiting;

  const onOpen = useEffectEvent(() => openSound.play());
  const onClosing = useEffectEvent(() => closeSound.play());
  const onClosed = useEffectEvent(onClose);
  const createScene = useEffectEvent(
    () =>
      new TerrariumScene(nextSceneKey("terrarium"), {
        dragonlings,
        incubating,
        eggs,
        used,
        capacity,
        incubatorSlots,
        canUpgrade,
        canChange: !isVisiting,
        onUpgrade: () => setShowUpgrade(true),
        onDrop: (dragged, receiver) => {
          setDrop({ dragged, receiver });
          setShowDrop(true);
        },
        onIncubate: (tier) => {
          setDroppedEgg(tier);
          setShowIncubate(true);
        },
        onClosing: () => onClosing(),
        onClosed: () => onClosed(),
      }),
  );
  const onEscape = useEffectEvent(() => {
    // A modal over it takes the key first.
    if (!showUpgrade && !showDrop && !showIncubate) sceneRef.current?.close();
  });

  useEffect(() => {
    const scene = createScene();
    sceneRef.current = scene;
    const takeOff = playOnOverlay(scene);
    onOpen();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEscape();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      takeOff();
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.show({
      dragonlings,
      incubating,
      eggs,
      used,
      capacity,
      incubatorSlots,
      canUpgrade,
    });
  }, [
    dragonlings,
    incubating,
    eggs,
    used,
    capacity,
    incubatorSlots,
    canUpgrade,
  ]);

  const confirmDrop = (
    { dragged, receiver }: TerrariumDrop,
    amount: number,
  ) => {
    // Pressed again while its modal fades out.
    if (!showDrop) return;
    changeTerrarium(applyMockDrop(terrarium, dragged, receiver, amount));
    setShowDrop(false);
    const { name } = receiver;
    sceneRef.current?.say(
      t("terrarium.result", {
        name,
        ...getMockProgress(getMockResult(dragged, receiver, amount)),
      }),
      "success",
    );
  };

  const startIncubation = (tier: EggTier) => {
    // Pressed again while its modal fades out.
    if (!showIncubate) return;
    changeTerrarium(startMockIncubation(terrarium, farmId, tier));
    setShowIncubate(false);
  };

  return (
    <>
      <UpgradeBuildingModal
        buildingName="Terrarium"
        currentLevel={level}
        nextLevel={Math.min(level + 1, MAX_LEVEL)}
        show={showUpgrade}
        onClose={() => setShowUpgrade(false)}
      />
      <TerrariumDropModal
        drop={drop}
        terrarium={terrarium}
        show={showDrop}
        onConfirm={confirmDrop}
        onClose={() => setShowDrop(false)}
      />
      <TerrariumIncubateModal
        droppedEgg={droppedEgg}
        eggs={eggs}
        room={{
          used,
          capacity,
          incubating: incubating.length,
          incubatorSlots,
        }}
        show={showIncubate}
        onStart={startIncubation}
        onClose={() => setShowIncubate(false)}
      />
    </>
  );
};
