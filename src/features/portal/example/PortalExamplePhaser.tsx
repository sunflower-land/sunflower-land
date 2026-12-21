import React, { useContext, useEffect, useRef } from "react";
import { AUTO, Game } from "phaser";
import NinePatchPlugin from "phaser3-rex-plugins/plugins/ninepatch-plugin.js";
import VirtualJoystickPlugin from "phaser3-rex-plugins/plugins/virtualjoystick-plugin.js";

import { Preloader } from "features/world/scenes/Preloader";
import { PortalContext } from "./lib/PortalProvider";
import { useSelector } from "@xstate/react";
import { PortalExampleScene } from "./PortalExampleScene";
import { NPCModals } from "features/world/ui/NPCModals";
import { InteractableModals } from "features/world/ui/InteractableModals";
import {
  crispGameConfig,
  installPixelArtCanvas,
} from "features/farmEngine/core/gameConfig";

export const PortalExamplePhaser: React.FC = () => {
  const { portalService } = useContext(PortalContext);
  const portalState = useSelector(portalService, (s) => s);

  const game = useRef<Game>(undefined);

  // This must match the key of your scene [PortalExampleScene]
  const scene = "portal_example";

  // Preloader is useful if you want to load the standard Sunflower Land assets + SFX
  const scenes = [Preloader, PortalExampleScene];

  useEffect(() => {
    const config: Phaser.Types.Core.GameConfig = {
      // Device-resolution canvas, as in the world [BaseScene.zoom].
      ...crispGameConfig(),
      // Always WebGL when available, as before: the farm's config falls back
      // to Canvas when GPU acceleration is off, which drops tints and the
      // night shader these scenes rely on.
      type: AUTO,
      fps: {
        target: 30,
        smoothStep: true,
      },
      backgroundColor: "#000000",
      parent: "phaser-example",
      plugins: {
        global: [
          {
            key: "rexNinePatchPlugin",
            plugin: NinePatchPlugin,
            start: true,
          },
          {
            key: "rexVirtualJoystick",
            plugin: VirtualJoystickPlugin,
            start: true,
          },
        ],
      },
      physics: {
        default: "arcade",
        arcade: {
          debug: false,
          gravity: { x: 0, y: 0 },
        },
      },
      scene: scenes,
      loader: {
        crossOrigin: "anonymous",
      },
    };

    game.current = new Game({
      ...config,
      parent: "game-content",
    });
    const stopCanvas = installPixelArtCanvas(game.current);

    game.current.registry.set("initialScene", scene);
    game.current.registry.set("gameState", portalState.context.state);
    game.current.registry.set("id", portalState.context.id);
    game.current.registry.set("portalService", portalService);

    return () => {
      stopCanvas();
      game.current?.destroy(true);
    };
  }, []);

  const ref = useRef<HTMLDivElement>(null);

  return (
    <div>
      <div id="game-content" ref={ref} />

      {/* Comment out if you don't want to use our standard Bumpkin NPCs + click interactions */}
      <NPCModals id={portalState.context.id as number} />

      {/* Comment out if you don't want to use pop up modals from in game interactables */}
      <InteractableModals
        id={portalState.context.id as number}
        scene="portal_example"
      />
    </div>
  );
};
