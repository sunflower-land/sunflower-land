import Phaser from "phaser";
import {
  crispGameConfig,
  pixelateCanvas,
  watchCanvasSize,
} from "../core/gameConfig";

/**
 * Above the HUD (`HudContainer`, z-10) and below popups (`Modal`, z-50), so a
 * banner covers the inventory and side buttons but never a popup.
 */
const OVERLAY_Z_INDEX = 45;

/**
 * A see-through Phaser game laid over the page for one banner.
 *
 * The HUD is HTML on top of the farm's and the world's canvas, so a banner
 * drawn in their game sits under it. This one has a canvas of its own, above
 * the HUD. It draws with Canvas 2D, so it never takes a second WebGL context
 * from the game under it, and it lets every tap through unless the banner is
 * waiting to be tapped away [EventBannerScene.waitForTap].
 */
export function createBannerOverlay(): {
  game: Phaser.Game;
  destroy: () => void;
} {
  const parent = document.createElement("div");
  parent.setAttribute("data-html2canvas-ignore", "true");
  Object.assign(parent.style, {
    position: "fixed",
    inset: "0",
    zIndex: String(OVERLAY_Z_INDEX),
    pointerEvents: "none",
  });
  document.body.appendChild(parent);

  const config = crispGameConfig();
  const game = new Phaser.Game({
    ...config,
    type: Phaser.CANVAS,
    // Canvas 2D rounds a sprite's own offset, and pads its width by half a
    // texel, before scaling it: the ribbon's 1px middle, stretched along the
    // title, came out 1.5x wide and off centre [ribbon.ts].
    render: { ...config.render, roundPixels: false },
    transparent: true,
    parent,
    banner: false,
    audio: { noAudio: true },
  });
  const sizing = watchCanvasSize(game);
  game.events.once(Phaser.Core.Events.READY, () => pixelateCanvas(game.canvas));

  let destroyed = false;
  return {
    game,
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      sizing.stop();
      game.destroy(true);
      parent.remove();
    },
  };
}

/** Let taps reach the banner (true) or pass through to the game (false). */
export function setOverlayTappable(game: Phaser.Game, tappable: boolean) {
  const parent = game.canvas?.parentElement;
  if (parent) parent.style.pointerEvents = tappable ? "auto" : "none";
}
