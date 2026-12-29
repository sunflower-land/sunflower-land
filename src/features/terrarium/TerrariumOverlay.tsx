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
import { getTerrariumCapacity } from "features/game/types/terrariumLevels";
import { useSound } from "lib/utils/hooks/useSound";
import { useVisiting } from "lib/utils/visitUtils";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import {
  applyMockDrop,
  createMockTerrarium,
  getMockProgress,
  getMockResult,
} from "./lib/mockTerrarium";
import { TerrariumDropModal, type TerrariumDrop } from "./TerrariumDropModal";
import { TerrariumScene } from "./TerrariumScene";

const _level = (state: MachineState) => state.context.state.terrarium?.level;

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
  const { isVisiting } = useVisiting();
  const { t } = useAppTranslation();
  const [showUpgrade, setShowUpgrade] = useState(false);
  const sceneRef = useRef<TerrariumScene | undefined>(undefined);

  const openSound = useSound("open");
  const closeSound = useSound("close");
  useCountOpenModal(true);

  const level = savedLevel ?? 1;
  const capacity = getTerrariumCapacity(level);
  // Mock data: what is changed here lasts until the popup closes.
  const [terrarium, setTerrarium] = useState(() =>
    createMockTerrarium(capacity),
  );
  const { dragonlings, eggs } = terrarium;
  const used = dragonlings.length;
  // Kept while its modal fades out.
  const [drop, setDrop] = useState<TerrariumDrop>();
  const [showDrop, setShowDrop] = useState(false);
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
        eggs,
        used,
        capacity,
        canUpgrade,
        canDrag: !isVisiting,
        onUpgrade: () => setShowUpgrade(true),
        onDrop: (dragged, receiver) => {
          setDrop({ dragged, receiver });
          setShowDrop(true);
        },
        onClosing: () => onClosing(),
        onClosed: () => onClosed(),
      }),
  );
  const onEscape = useEffectEvent(() => {
    // A modal over it takes the key first.
    if (!showUpgrade && !showDrop) sceneRef.current?.close();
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
    sceneRef.current?.show({ dragonlings, eggs, used, capacity, canUpgrade });
  }, [dragonlings, eggs, used, capacity, canUpgrade]);

  const confirmDrop = (
    { dragged, receiver }: TerrariumDrop,
    amount: number,
  ) => {
    // Pressed again while its modal fades out.
    if (!showDrop) return;
    setTerrarium(applyMockDrop(terrarium, dragged, receiver, amount));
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
    </>
  );
};
