import React, {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { Navigate, useLocation, useNavigate, useOutlet } from "react-router";
import { registerSurfaceNavigate } from "lib/utils/hooks/useSurfaceNavigate";
import type Phaser from "phaser";
import { Context } from "features/game/GameProvider";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { Hud } from "features/island/hud/Hud";
import { useSuspendDomPinch } from "components/ZoomProvider";
import { openModals } from "components/ui/openModals";
import { LandscapingHud } from "features/island/hud/LandscapingHud";
import { VisitingHud } from "features/island/hud/VisitingHud";
import { useVisiting } from "lib/utils/visitUtils";
import { useSelector } from "@xstate/react";
import type { MachineState } from "features/game/lib/gameMachine";
import { createGameBridge, type GameBridge } from "./bridge/GameBridge";
import {
  acquireEngine,
  devHooksEnabled,
  isEngineWarm,
  nextSceneKey,
  releaseEngine,
  setAnimationsOff,
  setEnginePaused,
  setGpuAccelerationOff,
  setModalCovering,
  startScene,
  stopScene,
} from "./core/engineHost";
import { FarmScene } from "./scenes/FarmScene";
import { useUpcomingAuctionFeed } from "./eventBanners/upcomingAuction";
import {
  HOME_RENDERERS,
  PET_HOUSE_RENDERERS,
  GREENHOUSE_RENDERERS,
  ANIMAL_HOUSE_RENDERERS,
  CAVE_RENDERERS,
  INTERIOR_FLOOR_RENDERERS,
  type RendererFactory,
} from "./entities/registry";
import { isPlacementSurface, type FarmSurface } from "./core/surface";
import { useNow } from "lib/utils/hooks/useNow";
import { isBuildingDestroyed } from "features/island/buildings/components/building/Building";
import type { BuildingName } from "features/game/types/buildings";
import { FarmOverlay } from "./overlay/FarmOverlay";
import { FarmModals } from "./overlay/FarmModals";
import { CropsUI } from "./overlay/CropsUI";
import { ResourcesUI } from "./overlay/ResourcesUI";
import { BuildingLockedHoverUI } from "./overlay/BuildingLockedHoverUI";
import { LandscapingUI } from "./overlay/LandscapingUI";
import { InteriorUI } from "./overlay/InteriorUI";
import { AnimalHouseUI } from "./overlay/AnimalHouseUI";
import { CaveUI } from "./overlay/CaveUI";
import { InteriorFloorUI } from "./overlay/InteriorFloorUI";
import { GreenhouseUI } from "./overlay/GreenhouseUI";
import {
  _interiorFloorEmpty,
  _levelOneFloorEmpty,
} from "./overlay/InteriorFloorUI";
import { PetHouseUI } from "./overlay/PetHouseUI";
import { SftPopoverUI } from "./overlay/SftPopoverUI";
import { FarmLoading } from "./overlay/FarmLoading";
import { HardwareAccelerationTip } from "./overlay/HardwareAccelerationTip";
import { GraphicsLostPrompt } from "./overlay/GraphicsLostPrompt";
import { PhotoMode } from "features/photoMode/PhotoMode";
import { HudContainer } from "components/ui/HudContainer";
import { hasFeatureAccess } from "lib/flags";
import { farmCaptureTarget } from "features/photoMode/lib/targets";

/**
 * React mount for the Phaser farm — the only place React and the engine meet.
 * Builds the GameBridge from GameProvider's machine + UI prefs, boots one
 * Phaser.Game with the FarmScene, renders the anchored React overlay and the
 * (unchanged) HUD on top, and tears everything down on unmount.
 *
 * Rendered via a body portal: the route tree sits inside the DOM farm's
 * scroll/zoom wrappers (ScrollContainer + scaled GameBoard), and the canvas
 * must be viewport-fixed instead. Those wrappers become removable once the
 * flag flips (Phase 10).
 */
/** Renderer sets for the non-farm surfaces; the farm uses the default. */

const INTERIOR_RENDERERS: Partial<
  Record<string, Record<string, RendererFactory>>
> = {
  home: HOME_RENDERERS,
  petHouse: PET_HOUSE_RENDERERS,
  greenhouse: GREENHOUSE_RENDERERS,
  barn: ANIMAL_HOUSE_RENDERERS,
  henHouse: ANIMAL_HOUSE_RENDERERS,
  pigpen: ANIMAL_HOUSE_RENDERERS,
  cave: CAVE_RENDERERS,
  interior: INTERIOR_FLOOR_RENDERERS,
  level_one: INTERIOR_FLOOR_RENDERERS,
};

/**
 * [BarnInside.tsx / GreenhouseInside.tsx / PigpenInside.tsx] the rooms a
 * calendar event can destroy; entering one sends the player back to the farm.
 */
const DESTRUCTIBLE: Partial<Record<FarmSurface, BuildingName>> = {
  barn: "Barn",
  greenhouse: "Greenhouse",
  pigpen: "Pigpen",
};

const FarmPhaserRoot: React.FC<{
  /**
   * Which placement surface to render. "farm" is the island; "home" is the
   * house interior [home/Home.tsx], which swaps the world layers for the
   * room backdrop and points every placement renderer at `game.home`.
   */
  surface?: FarmSurface;
}> = ({ surface = "farm" }) => {
  const { gameService } = useContext(Context);
  const buildingName = DESTRUCTIBLE[surface];
  // [PigpenInside.tsx] the same clock as the React interiors.
  const now = useNow({ live: !!buildingName, intervalMs: 60_000 });
  const destroyed = useSelector(
    gameService,
    (state: MachineState) =>
      !!buildingName &&
      isBuildingDestroyed({
        name: buildingName,
        game: state.context.state,
        now,
      }),
  );
  // [BarnInside.tsx `<Navigate to="/" replace />`] before anything mounts,
  // and replacing the entry so Back doesn't land on the dead room again.
  if (destroyed) return <Navigate to="/" replace />;

  // Keyed by surface: the routes all render <FarmPhaser> at the same spot in
  // the tree, so without a key React would reuse one instance — and its
  // bridge, which the unmount disposes — across surfaces. Each surface gets
  // a clean mount; the engine underneath persists.
  return <FarmPhaserSurface key={surface} surface={surface} />;
};

/**
 * Memoised: the route component above [Game.tsx GameContent] re-renders on
 * every machine transition (it reads the whole actor), which would otherwise
 * re-render this whole subtree — the overlay, the modal host, the HUD shell
 * — from the top after each harvest or chop. Everything in here that needs
 * game state subscribes to its own slice.
 */
export const FarmPhaser = React.memo(FarmPhaserRoot);

const _never = () => false;

/**
 * How long a surface that has been left stays on screen waiting for the next
 * surface to mount and take it over. A hop mounts the next surface in the
 * same commit; anything else (a DOM page, the world) never takes it, and it
 * is stopped once this runs out.
 */
const HOLD_UNCLAIMED_MS = 1000;

type HeldScene = {
  game: Phaser.Game;
  scene: FarmScene;
  timer: ReturnType<typeof setTimeout> | undefined;
};

/**
 * The surface still on screen after its mount went [FarmScene handoff]. Like
 * the DOM routes, which kept showing the farm until the interior had
 * rendered, the old scene keeps drawing (paused and deaf) until the new one
 * is ready and swaps in, instead of the screen going to a veil in between.
 */
let held: HeldScene | undefined;

const stopHeld = (entry: HeldScene) => {
  if (entry.timer !== undefined) clearTimeout(entry.timer);
  entry.timer = undefined;
  if (held === entry) held = undefined;
  // The engine may have been torn down meanwhile; the scene went with it.
  if (!entry.game.isRunning) {
    entry.scene.dispose();
    return;
  }
  stopScene(entry.game, entry.scene);
};

/** Keep a scene on screen for the next surface to take over. */
const holdScene = (game: Phaser.Game, scene: FarmScene) => {
  if (held) stopHeld(held);
  scene.leave(() => undefined);
  const key = scene.sys.settings.key;
  if (game.scene.isActive(key)) game.scene.pause(key);
  const entry: HeldScene = { game, scene, timer: undefined };
  entry.timer = setTimeout(() => stopHeld(entry), HOLD_UNCLAIMED_MS);
  held = entry;
};

/** Take the held scene, if it belongs to `game`, for a new surface. */
const takeHeld = (game: Phaser.Game): HeldScene | undefined => {
  const entry = held;
  if (!entry) return undefined;
  held = undefined;
  if (entry.timer !== undefined) clearTimeout(entry.timer);
  entry.timer = undefined;
  if (entry.game !== game) {
    stopHeld(entry);
    return undefined;
  }
  return entry;
};

const _isMachinePaused = (state: MachineState) => !!state.context.paused;
const _isLandscaping = (state: MachineState) => state.matches("landscaping");
const _hasPhotoMode = (state: MachineState) =>
  hasFeatureAccess(state.context.state, "PHOTO_MODE");

/** What can stop the farm taking input; see `deafGates`. */
type InputGate = "modal" | "route" | "anyModal";

const FarmPhaserSurface: React.FC<{ surface: FarmSurface }> = ({ surface }) => {
  const {
    gameService,
    selectedItem,
    shortcutItem,
    showTimers,
    showAnimations,
    enableQuickSelect,
    wanderingFarmHands,
    gpuAcceleration,
  } = useContext(Context);
  const { openModal } = useContext(ModalContext);
  const isLandscaping = useSelector(gameService, _isLandscaping);
  const hasPhotoMode = useSelector(gameService, _hasPhotoMode);
  const isMachinePaused = useSelector(gameService, _isMachinePaused);
  const { isVisiting } = useVisiting();
  // [Interior.tsx / LevelOne.tsx] an unavailable floor is only its empty
  // state: no HUD (and nothing it auto-opens) over it.
  const floorEmpty = useSelector(
    gameService,
    surface === "interior"
      ? _interiorFloorEmpty
      : surface === "level_one"
        ? _levelOneFloorEmpty
        : _never,
  );
  // The camera owns pinch zoom here; the DOM pinch would only rescale the
  // hidden board underneath on every frame of the gesture.
  useSuspendDomPinch();
  useUpcomingAuctionFeed();

  const containerRef = useRef<HTMLDivElement>(null);

  const [{ bridge, setUiPrefs, setOpenModal, setSelectItem, setNavigate }] =
    useState(() => createGameBridge({ gameService }));

  const navigate = useNavigate();

  // openModal/shortcutItem come from provider state; keep the bridge
  // pointing at the latest without rebuilding it.
  useEffect(() => {
    setOpenModal(openModal);
  }, [openModal, setOpenModal]);
  useEffect(() => {
    setSelectItem(shortcutItem);
  }, [shortcutItem, setSelectItem]);

  const uiPrefs = useMemo(
    () => ({
      selectedItem,
      showTimers,
      showAnimations,
      enableQuickSelect,
      wanderingFarmHands,
    }),
    [
      selectedItem,
      showTimers,
      showAnimations,
      enableQuickSelect,
      wanderingFarmHands,
    ],
  );

  useEffect(() => {
    setUiPrefs(uiPrefs);
  }, [uiPrefs, setUiPrefs]);

  // [Settings > Animations] off doubles as the engine's low-power mode.
  useEffect(() => {
    setAnimationsOff(!showAnimations);
  }, [showAnimations]);

  // [Settings > GPU acceleration] off: the CPU-rendering frame rates.
  useEffect(() => {
    setGpuAccelerationOff(!gpuAcceleration);
  }, [gpuAcceleration]);

  // Only whether a deal is live matters here (the ExchangeHud swap): a
  // boolean snapshot keeps clickedId/selectedId/pending writes from
  // re-rendering the whole overlay tree [BarnInside.tsx reads local state].
  const animalDeal = useSyncExternalStore(
    (onChange) => bridge.animalDeal.subscribe(onChange),
    () => bridge.animalDeal.get() !== null,
  );

  const gameRef = useRef<Phaser.Game | undefined>(undefined);
  const sceneRef = useRef<FarmScene | undefined>(undefined);
  // The running scene, and whether the engine was already warm when this
  // surface mounted — the boot cover behaves differently for a hop. A hop
  // knows it is warm before the engine is acquired, so the cold cover never
  // paints for its first frame.
  const [mounted, setMounted] = useState<{
    scene: FarmScene | undefined;
    warm: boolean;
  }>(() => ({ scene: undefined, warm: isEngineWarm() }));

  // While an in-world modal is open — or a nested route like the marketplace
  // has taken the screen — the world must go deaf: Phaser also listens at
  // window level, so a tap on the UI would otherwise land in the scene too
  // (project-ii's lesson). Both gates feed one enable so neither re-enables
  // input while the other still wants it off.
  // `anyModal` covers every Modal primitive outside FarmModals too (the pet
  // house and animal house panels, ModalProvider's global modals, HUD
  // modals): over the DOM farm each one's backdrop blocked the world.
  const deafGates = useRef<Record<InputGate, boolean>>({
    modal: false,
    route: false,
    anyModal: false,
  });
  // Reads refs only, so it is stable — the memoised overlay, modal host and
  // HUD below don't re-render on every provider change.
  const setInputGate = useCallback((gate: InputGate, deaf: boolean) => {
    deafGates.current[gate] = deaf;
    const game = gameRef.current;
    if (!game) return;
    const { modal, route, anyModal } = deafGates.current;
    game.input.enabled = !modal && !route && !anyModal;
    // A modal opening mid-press swallows the pointerup, leaving isDown stuck
    // true — the camera would then pan forever after the modal closes.
    game.input.pointers.forEach((pointer) => pointer.reset());
    // The same goes for the camera's own record of that press.
    sceneRef.current?.farmCamera?.resetPress();
  }, []);

  // Leaving for another surface deafens this one first. Every route change
  // the engine or its overlay starts goes through bridge.navigateTo.
  const { pathname } = useLocation();
  useEffect(() => {
    setNavigate((path, options) => {
      const scene = sceneRef.current;
      // Under a nested route the engine is paused: a fade would never end.
      // A hop to the route already shown (dropping its state) isn't a leave.
      if (scene && !deafGates.current.route && path !== pathname) {
        scene.leave(() => navigate(path, options));
      } else navigate(path, options);
    });
  }, [navigate, setNavigate, pathname]);
  // The HUD's room hops [useSurfaceNavigate] take the same way out.
  useEffect(() => registerSurfaceNavigate(bridge.navigateTo), [bridge]);

  // A layout effect: the route change already removed the old surface's
  // container (and the canvas in it), and a passive effect after a
  // transition render runs after paint, so one frame showed no farm at all
  // on a hop into the house, cave or greenhouse.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // One game for the whole session; each surface is a scene on it, so the
    // texture cache and GL state survive a hop [core/engineHost.ts].
    const { game, warm } = acquireEngine(container);
    // The surface being left, still on screen: this one builds out of sight
    // and replaces it in one frame once it has drawn.
    const previous = takeHeld(game);
    const scene = new FarmScene(bridge, {
      key: nextSceneKey(surface),
      location: surface,
      renderers: INTERIOR_RENDERERS[surface],
      handoff: !!previous,
    });
    if (previous) {
      scene.onHandoff = () => {
        previous.scene.sys.setVisible(false);
        // Stopped off the frame: this runs inside the new scene's update.
        setTimeout(() => stopHeld(previous), 0);
      };
    }
    gameRef.current = game;
    sceneRef.current = scene;
    startScene(game, scene);
    setMounted({ scene, warm });
    if (devHooksEnabled()) {
      (window as { __farmBridge?: GameBridge }).__farmBridge = bridge;
    }

    return () => {
      gameRef.current = undefined;
      sceneRef.current = undefined;
      const hooks = window as { __farmBridge?: GameBridge };
      if (hooks.__farmBridge === bridge) delete hooks.__farmBridge;
      if (scene.onHandoff && previous) {
        // Left again before it was shown: the surface still on screen is
        // the older one, and it waits for the next mount instead.
        scene.onHandoff = undefined;
        stopScene(game, scene);
        holdScene(game, previous.scene);
      } else if (scene.shown) {
        holdScene(game, scene);
      } else {
        stopScene(game, scene);
      }
      // A modal open at unmount never reports closing.
      setModalCovering(game, false);
      releaseEngine(game);
      bridge.dispose();
    };
    // The bridge is created once with the component, and FarmPhaser remounts
    // per surface (keyed below), so this runs once per mount.
  }, [bridge, surface]);

  // Gestures that start on overlay DOM drive this surface's camera.
  const getCamera = useCallback(() => sceneRef.current?.farmCamera, []);

  const getCaptureTarget = useCallback(() => {
    const game = gameRef.current;
    const scene = sceneRef.current;
    if (!game || !scene) return undefined;
    return farmCaptureTarget(game, scene, surface === "farm");
  }, [surface]);

  const onModalOpenChange = useCallback(
    (open: boolean) => {
      setInputGate("modal", open);
      // Scene-side feedback (yield floats) holds until the modal is gone.
      bridge.modalOpen.set(open);
      // The world behind the backdrop steps at a lower rate meanwhile.
      if (gameRef.current) setModalCovering(gameRef.current, open);
    },
    [setInputGate, bridge],
  );

  useEffect(() => {
    const onCount = (count: number) => {
      const open = count > 0;
      if (deafGates.current.anyModal === open) return;
      setInputGate("anyModal", open);
    };
    onCount(openModals.get());
    return openModals.subscribe(onCount);
    // setInputGate uses refs only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted.scene]);

  // [Land.tsx `!paused && islandElements`] PAUSE/PLAY (the island upgrade,
  // under its opaque travel cover) takes the world off screen while the
  // state is swapped underneath: hold the engine until PLAY.
  useEffect(() => {
    const game = gameRef.current;
    if (!game || !isMachinePaused) return;
    setEnginePaused(game, "machine", true);
    return () => setEnginePaused(game, "machine", false);
  }, [isMachinePaused, mounted.scene]);

  // A matched child route (marketplace, dashboards) covers the farm entirely.
  // Rendering <Outlet/> bare left the canvas both visible through the
  // marketplace and still listening, so the farm panned behind it.
  const outlet = useOutlet();
  const hasNestedRoute = outlet !== null;
  useEffect(() => {
    setInputGate("route", hasNestedRoute);
    // The marketplace (or any page) covers the farm: an open SFT popover
    // must not float over it [the DOM popover unmounted with the board].
    if (hasNestedRoute) bridge.sftPopover.set(null);
    // The route is opaque and full-bleed, so the engine has nothing to show:
    // pause it until the route goes. Only once the reveal's dissolve has
    // finished: a deep link boots the farm underneath, and pausing mid-fade
    // would leave the canvas veiled until the route closes.
    // Growth stages and bars read the wall clock and catch up on resume.
    const game = gameRef.current;
    const scene = sceneRef.current;
    if (!game || !scene || !hasNestedRoute) return;
    let covered = true;
    void scene.settled.then(() => {
      if (covered) setEnginePaused(game, "route", true);
    });
    return () => {
      covered = false;
      setEnginePaused(game, "route", false);
    };
    // setInputGate uses refs only; the gate value is the dependency.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [hasNestedRoute]);

  // Memoised: FarmPhaserSurface re-renders on every game-context change
  // (selectedItem, settings), and none of these depend on those.
  const overlay = useMemo(
    () => (
      <FarmOverlay registry={bridge.anchors} getCamera={getCamera}>
        {surface !== "farm" && (
          <InteriorUI bridge={bridge} location={surface} />
        )}
        {(surface === "barn" ||
          surface === "henHouse" ||
          surface === "pigpen") && (
          <AnimalHouseUI bridge={bridge} building={surface} />
        )}
        {surface === "cave" && <CaveUI bridge={bridge} />}
        {(surface === "interior" || surface === "level_one") && (
          <InteriorFloorUI bridge={bridge} floor={surface} />
        )}
        {surface === "greenhouse" && <GreenhouseUI bridge={bridge} />}
        {surface === "petHouse" && <PetHouseUI bridge={bridge} />}
        {surface === "farm" && <CropsUI bridge={bridge} />}
        {surface === "farm" && <ResourcesUI bridge={bridge} />}
        {surface === "farm" && <BuildingLockedHoverUI bridge={bridge} />}
        <LandscapingUI bridge={bridge} />
        <SftPopoverUI bridge={bridge} />
      </FarmOverlay>
    ),
    [bridge, surface, getCamera],
  );
  const modals = useMemo(
    () => (
      <FarmModals
        bridge={bridge}
        onOpenChange={onModalOpenChange}
        hasNestedRoute={hasNestedRoute}
      />
    ),
    [bridge, onModalOpenChange, hasNestedRoute],
  );
  const hud = useMemo(
    () =>
      floorEmpty ? null : isPlacementSurface(surface) ? (
        <>
          {isLandscaping && <LandscapingHud location={surface} />}
          {isVisiting && <VisitingHud />}
          {!isLandscaping && !isVisiting && (
            <Hud isFarming location={surface} />
          )}
        </>
      ) : animalDeal ? null : ( // ExchangeHud renders inside AnimalHouseUI
        <Hud isFarming={false} location="home" />
      ),
    [floorEmpty, isLandscaping, isVisiting, animalDeal, surface],
  );

  return createPortal(
    // No z-index: as a late body sibling this already paints above the app,
    // while HudContainer's z-10 body portal (and every modal) stays above it.
    <div className="fixed inset-0">
      <div ref={containerRef} className="absolute inset-0" />
      {overlay}
      {modals}
      {/* [Land.tsx / Home.tsx / Interior.tsx / PetHouseInside.tsx] on a
          placement surface the edit and visit modes swap the HUD, as
          independent conditionals: LandscapingHud while landscaping,
          VisitingHud while visiting, the plain Hud when neither. The fixed
          rooms [GreenhouseInside.tsx, Cave.tsx, the animal houses] have no
          landscaping or visiting HUD at all: they always show
          <Hud location="home" isFarming={false} />. Like the DOM farm
          [Land.tsx:1372-1376], the HUD stays mounted under a nested route
          (marketplace, dashboards), so its state survives the visit; the
          route's body portal below covers it. */}
      {hud}
      {/* Design mode's camera: a photo of the whole farm (or room). */}
      {hasPhotoMode && isLandscaping && !hasNestedRoute && (
        <HudContainer>
          <PhotoMode getTarget={getCaptureTarget} />
        </HudContainer>
      )}
      {/* Nested routes (marketplace, dashboards) render above the canvas
          farm, in the same wrapper the DOM farm gives them [Land.tsx]: a
          full-bleed, opaque-by-its-own-background surface that swallows
          pointer events so they never reach the canvas underneath. */}
      {hasNestedRoute &&
        // Its own body portal, like the DOM farm's [Land.tsx]: the HUD's
        // z-10 portal sits at body level too, and this one, mounted after
        // it, paints above it. Inside the farm's fixed root it would sit
        // under the HUD whatever its z-index.
        createPortal(
          <div
            data-html2canvas-ignore="true"
            aria-label="Hud"
            className="fixed inset-safe-area z-10"
          >
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              className="pointer-events-auto w-full h-full"
            >
              {outlet}
            </div>
          </div>,
          document.body,
        )}
      {/* Boot cover — above the HUD until the engine's first loads settle */}
      <FarmLoading scene={mounted.scene} warm={mounted.warm} />
      <HardwareAccelerationTip revealed={mounted.scene?.revealed} />
      <GraphicsLostPrompt />
    </div>,
    document.body,
  );
};
