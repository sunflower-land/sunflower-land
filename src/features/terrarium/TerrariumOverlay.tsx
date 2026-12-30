import {
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import type React from "react";
import { useSelector } from "@xstate/react";

import { useCountOpenModal } from "components/ui/openModals";
import { ART_MODE } from "features/auth/lib/authMachine";
import * as Auth from "features/auth/lib/Provider";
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
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getIncubateAnswer } from "./lib/incubateErrors";
import {
  applyMockDrop,
  getMockProgress,
  getMockResult,
  getMockTerrarium,
  type MockTerrarium,
  saveMockTerrarium,
  startMockIncubation,
} from "./lib/mockTerrarium";
import {
  getIncubateEffect,
  getTerrariumContents,
  withoutUnstartedEggs,
} from "./lib/terrariumContents";
import { TerrariumDropModal, type TerrariumDrop } from "./TerrariumDropModal";
import { TerrariumIncubateModal } from "./TerrariumIncubateModal";
import { TerrariumScene } from "./TerrariumScene";

const _level = (state: MachineState) => state.context.state.terrarium?.level;

const _farmId = (state: MachineState) => state.context.farmId;

const _dragonlings = (state: MachineState) =>
  state.context.state.terrarium?.dragonlings;

const _commonEggs = (state: MachineState) =>
  state.context.state.inventory["Common Dragon Egg"];

const _rareEggs = (state: MachineState) =>
  state.context.state.inventory["Rare Dragon Egg"];

const _isPlaying = (state: MachineState) => state.matches("playing");

const _isStarting = (state: MachineState) =>
  state.matches("incubatingDragonling");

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
  const { authService } = useContext(Auth.Context);
  const savedLevel = useSelector(gameService, _level);
  const farmId = useSelector(gameService, _farmId);
  const savedDragonlings = useSelector(gameService, _dragonlings);
  const commonEggs = useSelector(gameService, _commonEggs);
  const rareEggs = useSelector(gameService, _rareEggs);
  const isPlaying = useSelector(gameService, _isPlaying);
  const isStarting = useSelector(gameService, _isStarting);
  // The one switch for "can only look". On a visit the game's state is the
  // visited farm's, so its Terrarium is shown, and nothing here may change it:
  // every control, modal and call below checks this.
  const { isVisiting: isReadOnly } = useVisiting();
  const { t } = useAppTranslation();
  const [showUpgrade, setShowUpgrade] = useState(false);
  const sceneRef = useRef<TerrariumScene | undefined>(undefined);

  const openSound = useSound("open");
  const closeSound = useSound("close");
  useCountOpenModal(true);

  const level = savedLevel ?? 1;
  const capacity = getTerrariumCapacity(level);
  const incubatorSlots = getTerrariumIncubatorSlots(level);
  // Offline there is no saved farm to show, so the popup runs on mock data.
  // What is changed there lasts until the page reloads.
  const [mock, setMock] = useState(() =>
    ART_MODE ? getMockTerrarium(farmId, level) : undefined,
  );
  const changeMock = (changed: MockTerrarium) => {
    saveMockTerrarium(farmId, changed);
    setMock(changed);
  };
  const saved = useMemo(
    () =>
      getTerrariumContents({
        dragonlings: savedDragonlings,
        eggs: { "Common Dragon Egg": commonEggs, "Rare Dragon Egg": rareEggs },
      }),
    [savedDragonlings, commonEggs, rareEggs],
  );
  const owned = mock ?? saved;
  // The Eggs not yet started are the owner's to use, not a visitor's to see.
  const terrarium = useMemo(
    () => (isReadOnly ? withoutUnstartedEggs(owned) : owned),
    [isReadOnly, owned],
  );
  const { dragonlings, incubating, eggs } = terrarium;
  const used = dragonlings.length + incubating.length;
  // Kept while its modal fades out.
  const [drop, setDrop] = useState<TerrariumDrop>();
  const [showDrop, setShowDrop] = useState(false);
  /** The Egg dropped in the dome, if that is how it was opened. */
  const [droppedEgg, setDroppedEgg] = useState<EggTier>();
  const [showIncubate, setShowIncubate] = useState(false);
  /** Why the last Egg was not started. A new one for each refusal. */
  const [startFailure, setStartFailure] = useState<{
    label: TranslationKeys;
  }>();
  // Without a saved level there is nothing to upgrade.
  const canUpgrade =
    savedLevel !== undefined && savedLevel < MAX_LEVEL && !isReadOnly;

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
        isReadOnly,
        onUpgrade: () => {
          if (!isReadOnly) setShowUpgrade(true);
        },
        onDrop: (dragged, receiver) => {
          // Only the mock data can be fed or merged so far.
          if (!mock || isReadOnly) return;
          setDrop({ dragged, receiver });
          setShowDrop(true);
        },
        onIncubate: (tier) => {
          if (isReadOnly) return;
          setStartFailure(undefined);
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
    if (!showDrop || !mock || isReadOnly) return;
    changeMock(applyMockDrop(mock, dragged, receiver, amount));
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

  /** False if it was not sent. */
  const startIncubation = (tier: EggTier): boolean => {
    // Pressed again while its modal fades out.
    if (!showIncubate || isReadOnly) return false;
    if (mock) {
      changeMock(startMockIncubation(mock, farmId, tier));
      setShowIncubate(false);
      return true;
    }

    const effect = getIncubateEffect(tier, savedDragonlings);
    if (!effect) return false;
    const event = {
      type: effect.type,
      effect,
      authToken: authService.getSnapshot().context.user.rawToken as string,
    };
    // The game would drop it, e.g. while it is saving.
    if (!gameService.getSnapshot().can(event)) return false;

    setStartFailure(undefined);
    gameService.send(event);
    // Until the one answer is in, also if the popup has gone by then: a
    // success or a refusal lets nothing else carry the game on.
    const answers = gameService.subscribe((state) => {
      const answer = getIncubateAnswer(state);
      if (!answer) return;

      answers.unsubscribe();
      if (answer.type === "refused") setStartFailure({ label: answer.label });
      // A failure of another kind is shown by the game itself.
      else setShowIncubate(false);

      if (
        answer.type === "refused" ||
        (answer.type === "started" && answer.acknowledge)
      ) {
        gameService.send({ type: "CONTINUE" });
      }
    });
    return true;
  };

  // Each of these windows can send something.
  if (isReadOnly) return null;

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
        canStart={!!mock || isPlaying}
        isStarting={isStarting}
        failure={startFailure}
        onStart={startIncubation}
        onClose={() => {
          if (!isStarting) setShowIncubate(false);
        }}
      />
    </>
  );
};
