/* eslint-disable react-hooks/exhaustive-deps */
import { analyticsEvents } from "lib/analyticsEvents";
import { WORLD_SCENE_CREATED } from "./scenes/BaseScene";
import React, { useContext, useEffect, useRef, useState } from "react";
import { AUTO, Game } from "phaser";
import { useSelector } from "@xstate/react";
import NinePatch2Plugin from "phaser3-rex-plugins/plugins/ninepatch2-plugin.js";
import VirtualJoystickPlugin from "phaser3-rex-plugins/plugins/virtualjoystick-plugin.js";
import { PhaserNavMeshPlugin } from "phaser-navmesh";

import * as AuthProvider from "features/auth/lib/Provider";

import { PlazaScene } from "./scenes/PlazaScene";

import { InteractableModals } from "./ui/InteractableModals";
import { NPCModals } from "./ui/NPCModals";
import {
  type MachineInterpreter,
  type MachineState,
  mmoBus,
  type SceneId,
} from "./mmoMachine";
import { Context } from "features/game/GameProvider";
import { Modal } from "components/ui/Modal";
import { Panel } from "components/ui/Panel";
import { SUNNYSIDE } from "assets/sunnyside";
import { Preloader } from "./scenes/Preloader";
import type { EquipBumpkinAction } from "features/game/events/landExpansion/equip";
import { Label } from "components/ui/Label";
import { CommunityModals } from "./ui/CommunityModalManager";
import { CommunityToasts } from "./ui/CommunityToastManager";
import { useLocation, useNavigate } from "react-router";
import { prepareAPI } from "features/community/lib/CommunitySDK";

import type { UpdateUsernameEvent } from "features/game/lib/gameMachine";
import { onGameEvent } from "features/game/lib/gameService";
import { BeachScene } from "./scenes/BeachScene";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { HudContainer } from "components/ui/HudContainer";
import { RetreatScene } from "./scenes/RetreatScene";
import { KingdomScene } from "./scenes/Kingdom";
import { GoblinHouseScene } from "./scenes/GoblinHouseScene";
import { SunflorianHouseScene } from "./scenes/SunflorianHouseScene";
import { Loading } from "features/auth/components";
import { NightshadeHouseScene } from "./scenes/NightshadeHouseScene";
import { BumpkinHouseScene } from "./scenes/BumpkinHouseScene";
import { ExampleAnimationScene } from "./scenes/examples/AnimationScene";
import { ExampleRPGScene } from "./scenes/examples/RPGScene";
import type { EventObject } from "xstate";
import { ToastContext } from "features/game/toast/ToastProvider";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { InfernosScene } from "./scenes/InferniaScene";
import { PlayerSelectionList } from "./ui/PlayerSelectionList";
import { StreamScene } from "./scenes/StreamScene";
import { LoveIslandScene } from "./scenes/LoveIslandScene";
import { HolidayIsland2026Scene } from "./scenes/HolidayIsland2026Scene";
import { hasFeatureAccess } from "lib/flags";
import { WorldHud } from "features/island/hud/WorldHud";
import { PlayerModal } from "features/social/PlayerModal";
import type { MachineState as GameMachineState } from "features/game/lib/gameMachine";
import { RewardModal } from "features/social/RewardModal";
import { WaveModal } from "features/social/WaveModal";
import { Discovery } from "features/social/Discovery";
import { SPAWNS, type SpawnFromId } from "./lib/spawn";
import { PlayerInteractionMenu } from "./ui/player/PlayerInteractionMenu";
import { LoveButtonsHud } from "./ui/LoveButtonsHud";
import { releaseFarmEngineNow } from "features/farmEngine/core/engineHost";
import {
  destroyGameAndContext,
  watchContextLoss,
} from "features/farmEngine/core/webglContext";
import { GraphicsLostPrompt } from "features/farmEngine/overlay/GraphicsLostPrompt";
import {
  crispGameConfig,
  installPixelArtCanvas,
} from "features/farmEngine/core/gameConfig";
import { clearWorldDevHooks, exposeWorldDevHooks } from "./dev/worldDevHooks";
import { installWorldFramePacer } from "./lib/worldFramePacer";
import { installWorldEventBanners } from "./lib/worldEventBanners";
import { EventBannerScene } from "features/farmEngine/eventBanners/EventBannerScene";
import { useUpcomingAuctionFeed } from "features/farmEngine/eventBanners/upcomingAuction";
import { subscribeSelector } from "features/farmEngine/bridge/subscriptions";

const _roomState = (state: MachineState) => state.value;
const _scene = (state: MachineState) => state.context.sceneId;
const _server = (state: MachineState) => state.context.server;

const _rawToken = (state: AuthMachineState) =>
  state.context.user.rawToken ?? "";

export type Message = {
  farmId: number;
  username: string;
  sessionId: string;
  text: string;
  sceneId: SceneId;
  sentAt: number;
};

interface Props {
  isCommunity: boolean;
  mmoService: MachineInterpreter;
  route: SceneId;
}

const _loggedInFarmId = (state: GameMachineState) =>
  state.context.visitorId ? state.context.visitorId : state.context.farmId;
const _state = (state: GameMachineState) => state.context.state;
const _hasAirdropAccess = (state: GameMachineState) =>
  hasFeatureAccess(state.context.state, "AIRDROP_PLAYER");

export const PhaserComponent: React.FC<Props> = ({
  mmoService,
  route,
  isCommunity,
}) => {
  const { t } = useAppTranslation();

  const { authService } = useContext(AuthProvider.Context);
  const { gameService, selectedItem, shortcutItem } = useContext(Context);
  const { toastsList } = useContext(ToastContext);

  const loggedInFarmId = useSelector(gameService, _loggedInFarmId);
  const hasAirdropAccess = useSelector(gameService, _hasAirdropAccess);

  const [loaded, setLoaded] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  const game = useRef<Game>(undefined);

  const mmoState = useSelector(mmoService, _roomState);
  const isConnecting = mmoState === "connecting" || mmoState === "reconnecting";
  const scene = useSelector(mmoService, _scene);
  const server = useSelector(mmoService, _server);
  const rawToken = useSelector(authService, _rawToken);
  useUpcomingAuctionFeed();

  const scenes = [
    Preloader,
    BeachScene,
    PlazaScene,
    RetreatScene,
    KingdomScene,
    GoblinHouseScene,
    SunflorianHouseScene,
    NightshadeHouseScene,
    BumpkinHouseScene,
    ExampleAnimationScene,
    ExampleRPGScene,
    InfernosScene,
    StreamScene,
    LoveIslandScene,
    HolidayIsland2026Scene,
  ];

  useEffect(() => {
    // Set up community APIs
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).CommunityAPI = prepareAPI({
      farmId: loggedInFarmId,
      jwt: rawToken,
      gameService,
    });
  }, []);

  useEffect(() => {
    const config: Phaser.Types.Core.GameConfig = {
      // Device-resolution canvas shared with the farm engine; the scenes'
      // cameras zoom by its DPR [BaseScene.zoom].
      ...crispGameConfig(),
      // Always WebGL when available, as before: the farm's config falls back
      // to Canvas when GPU acceleration is off, which drops tints and the
      // night shader these scenes rely on.
      type: AUTO,
      // `fps.target` only seeds Phaser's delta smoothing; it never capped the
      // frame rate. The frame pacer does [worldFramePacer.ts].
      fps: { smoothStep: true },
      backgroundColor: "#000000",
      parent: "phaser-example",
      plugins: {
        global: [
          { key: "rexNinePatch2Plugin", plugin: NinePatch2Plugin, start: true },
          {
            key: "rexVirtualJoystick",
            plugin: VirtualJoystickPlugin,
            start: true,
          },
        ],
        scene: [
          {
            key: "PhaserNavMeshPlugin",
            plugin: PhaserNavMeshPlugin,
            mapping: "navMeshPlugin",
            start: true,
          },
        ],
      },
      physics: {
        default: "arcade",
        arcade: { debug: false, gravity: { x: 0, y: 0 } },
      },
      scene: scenes,
      loader: { crossOrigin: "anonymous" },
    };

    // The farm engine may still be in its release grace: free it first.
    releaseFarmEngineNow();
    game.current = new Game({ ...config, parent: "game-content" });
    // Before the loop starts: it binds game.step when it does.
    const stopPacer = installWorldFramePacer(game.current);
    watchContextLoss(game.current);
    const stopBanners = installWorldEventBanners(game.current, gameService);
    // All world art is pixel art; the canvas follows the window.
    const stopCanvas = installPixelArtCanvas(game.current);
    // Art-mode builds only: lets measurement scripts reach the game.
    exposeWorldDevHooks(game.current);
    // Funnel step for analytics: the first world scene the player sees. This
    // component only renders past the scene-access check, and the scene is
    // shown whatever the multiplayer room is doing. Community islands don't
    // count.
    if (!isCommunity) {
      game.current.events.once(WORLD_SCENE_CREATED, () =>
        analyticsEvents.track("world.first_visit"),
      );
    }

    game.current.registry.set("mmoService", mmoService); // LEGACY
    game.current.registry.set(
      "gameState",
      gameService.getSnapshot().context.state,
    );
    // Scenes read game state from the registry. Keep it current from the
    // machine directly, so this component doesn't re-render on every change
    // (e.g. after completing a delivery).
    const stopGameState = subscribeSelector(gameService, _state, (state) => {
      if (!game.current) return;
      game.current.registry.set("gameState", state);
      game.current.events.emit("gameStateUpdated");
    });
    game.current.registry.set("authService", authService);
    game.current.registry.set("gameService", gameService);
    game.current.registry.set("id", loggedInFarmId);
    game.current.registry.set("initialScene", scene);
    // Consumed once by the first BaseScene to compute its spawn — see
    // BaseScene.create(). Lets a navigation like
    // navigate("/world/beach", { state: { previousSceneId: "digging" } })
    // pick the right SPAWNS entry on the very first scene load, not just
    // on subsequent route changes.
    const bootPreviousSceneId = (
      location.state as { previousSceneId?: SpawnFromId } | null
    )?.previousSceneId;
    if (bootPreviousSceneId) {
      game.current.registry.set("initialPreviousSceneId", bootPreviousSceneId);
    }
    game.current.registry.set("navigate", navigate);
    game.current.registry.set("selectedItem", selectedItem);
    game.current.registry.set("shortcutItem", shortcutItem);

    const listener = (e: EventObject) => {
      if (e.type === "bumpkin.equipped") {
        mmoService.getSnapshot().context.server?.send(0, {
          clothing: (e as EquipBumpkinAction).equipment,
        });
      }
      if (e.type === "UPDATE_USERNAME") {
        mmoService.getSnapshot().context.server?.send(0, {
          username: (e as UpdateUsernameEvent).username,
        });
      }
    };

    const removeListener = onGameEvent(gameService, listener);

    setLoaded(true);

    return () => {
      stopGameState();
      stopBanners();
      stopPacer();
      stopCanvas();
      if (game.current) {
        clearWorldDevHooks(game.current);
        // Synchronously, with its context: the pacer is already stopped.
        destroyGameAndContext(game.current, true);
        game.current = undefined;
      }
      removeListener();
    };
  }, []);

  // When server changes, update game registry
  useEffect(() => {
    game.current?.registry.set("mmoServer", server);
  }, [server]);

  // When selected item changes in context, update game registry
  useEffect(() => {
    game.current?.registry.set("selectedItem", selectedItem);
  }, [selectedItem]);

  const previousSceneOverride = (
    location.state as { previousSceneId?: SpawnFromId } | null
  )?.previousSceneId;

  // When route changes, switch scene
  useEffect(() => {
    if (!loaded || !route) return;

    // The event banner plays over these scenes; it is never one of them.
    const places = (isActive: boolean) =>
      (game.current?.scene.getScenes(isActive) ?? []).filter(
        (s) => !(s instanceof EventBannerScene),
      );

    const activeScene = places(false)
      // Corn maze pauses when game is over so we need to filter for active and paused scenes.
      .filter((s) => s.scene.isActive() || s.scene.isPaused())[0];

    // The auto-derived previous scene is always a real SceneId — used both
    // as the SPAWNS lookup key (when no override is supplied) and as the
    // value sent to the mmo machine on SWITCH_SCENE.
    const autoDerivedPreviousSceneId =
      (places(true)[0]?.scene.key as SceneId) ?? scene;
    // The spawn-lookup key may be a non-scene sentinel like "digging" or
    // "default" supplied via location.state.
    const spawnFromKey = previousSceneOverride ?? autoDerivedPreviousSceneId;
    const spawns = SPAWNS(
      gameService.getSnapshot().context.state.bumpkin?.experience,
    );
    const spawn = spawns[route][spawnFromKey] ?? spawns[route].default;

    if (activeScene && activeScene.scene.key !== route) {
      // Stash the override so the destination scene's BaseScene.create() can
      // resolve the same SPAWNS entry we just resolved here. Without this,
      // create() would only see mmoService.context.previousSceneId (the
      // auto-derived SceneId) and pick the wrong spawn for sentinels like
      // "digging" or "default".
      if (previousSceneOverride) {
        game.current?.registry.set(
          "initialPreviousSceneId",
          previousSceneOverride,
        );
      }

      activeScene.scene.start(route);
      mmoService.send({
        type: "SWITCH_SCENE",
        sceneId: route,
        previousSceneId: autoDerivedPreviousSceneId,
        playerCoordinates: {
          x: spawn.x,
          y: spawn.y,
        },
      });
    } else if (activeScene && previousSceneOverride) {
      // Same-scene teleport: caller asked for a specific spawn while already
      // in this scene. Move the local player; the existing position-sync loop
      // broadcasts the new position to the server.
      const baseScene = activeScene as unknown as {
        currentPlayer?: { setPosition: (x: number, y: number) => void };
      };
      baseScene.currentPlayer?.setPosition(spawn.x, spawn.y);
    }
  }, [route, location.key, previousSceneOverride]);

  useEffect(() => {
    // NOTE: this used to also subscribe to `state.messages.onChange` and
    // `state.players.onChange`, rebuilding React arrays of every message and
    // every player on EVERY patch (20x/sec) and re-rendering the HUD each time.
    // Both existed only to feed the moderation tools, which have been removed.
    mmoBus.listen((message) => {
      mmoService.getSnapshot().context.server?.send(0, message);
    });
  }, [server]);

  useEffect(() => {
    const item = toastsList[0];

    if (item && item.difference.gt(0)) {
      mmoService.getSnapshot().context.server?.send(0, {
        reaction: {
          reaction: item.item,
          quantity: item.difference.toNumber(),
        },
      });
    }
  }, [toastsList]);

  const ref = useRef<HTMLDivElement>(null);

  return (
    <div>
      <WorldHud scene={scene} server={server?.name} />
      <div id="game-content" ref={ref} />

      {/* Hud Components should all be inside here. - ie. components positioned absolutely to the window */}
      <HudContainer>
        <CommunityToasts />
        <PlayerInteractionMenu />
        <LoveButtonsHud lower={isConnecting || mmoState === "error"} />

        {isConnecting && (
          <Label
            type="chill"
            icon={SUNNYSIDE.icons.worldIcon}
            className="fixed z-10 top-2 left-1/2 -translate-x-1/2 flex items-center"
          >
            {t("mmo.connecting")}
          </Label>
        )}
        {mmoState === "error" && (
          <Label
            type="danger"
            icon={SUNNYSIDE.icons.cancel}
            className="fixed z-10 top-2 left-1/2 -translate-x-1/2 flex items-center cursor-pointer"
            onClick={() => mmoService.send({ type: "RETRY" })}
          >
            {t("mmo.connectionFailed")}
          </Label>
        )}
      </HudContainer>

      {/* Modals */}
      <NPCModals id={loggedInFarmId} />
      <PlayerSelectionList />
      <PlayerModal
        loggedInFarmId={loggedInFarmId}
        token={rawToken}
        hasAirdropAccess={hasAirdropAccess}
      />
      <Discovery />
      <RewardModal />
      <WaveModal />
      <CommunityModals />
      <InteractableModals id={loggedInFarmId} scene={scene} key={scene} />
      <Modal
        show={mmoState === "loading" || mmoState === "initialising"}
        backdrop={false}
      >
        <Panel>
          <Loading />
        </Panel>
      </Modal>

      <Modal show={mmoState === "joinRoom"} backdrop={false}>
        <Panel>
          <Loading />
        </Panel>
      </Modal>
      <GraphicsLostPrompt />
    </div>
  );
};
