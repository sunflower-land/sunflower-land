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
 * A see-through Phaser game laid over the page, that event banners and the
 * Terrarium's popup [TerrariumScene.ts] play on.
 *
 * The HUD is HTML on top of the farm's and the world's canvas, so a banner
 * drawn in their game sits under it. This one has a canvas of its own, above
 * the HUD. It draws with Canvas 2D, so it never takes a second WebGL context
 * from the game under it, and it lets every tap through unless a scene on it
 * asks for them [setOverlayTappable].
 *
 * One game serves the whole session, hidden and asleep between banners:
 * Phaser adds a `document` listener for each game that it never removes.
 */
let overlay: { game: Phaser.Game; parent: HTMLDivElement } | undefined;
const playing = new Set<string>();
/** The scenes on it that are taking taps. */
const tappable = new Set<string>();

function getOverlay() {
  if (overlay) return overlay;

  const parent = document.createElement("div");
  parent.setAttribute("data-html2canvas-ignore", "true");
  Object.assign(parent.style, {
    position: "fixed",
    inset: "0",
    zIndex: String(OVERLAY_Z_INDEX),
    pointerEvents: "none",
    display: "none",
  });
  document.body.appendChild(parent);

  // Phaser takes these over for the game it starts; they belong to the farm's
  // or the world's game, so they are handed back once this one has started.
  const { onblur, onfocus } = window;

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
    autoFocus: false,
    // A drag on the game that ends over a banner waiting for its tap: the
    // game's own window listener skips a mouseup that was prevented.
    input: { mouse: { preventDefaultUp: false } },
  });
  watchCanvasSize(game);
  game.events.once(Phaser.Core.Events.READY, () => {
    pixelateCanvas(game.canvas);
    // A drag on it must never scroll or zoom the page [engineHost.ts].
    game.canvas.style.touchAction = "none";
    // After READY, the game starts and installs its handlers.
    queueMicrotask(() => {
      window.onblur = onblur;
      window.onfocus = onfocus;
      if (playing.size === 0) game.loop.sleep();
    });
  });

  overlay = { game, parent };
  return overlay;
}

/**
 * Play `scene` over the HUD. Returns how to take it off: once nothing else is
 * playing, the overlay hides and its loop sleeps.
 */
export function playOnOverlay(scene: Phaser.Scene): () => void {
  const { game, parent } = getOverlay();
  const { key } = scene.sys.settings;
  playing.add(key);
  parent.style.display = "";
  // Until it has started, Phaser starts the loop itself.
  if (game.isRunning) game.loop.wake();
  game.scene.add(key, scene, true);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    playing.delete(key);
    const remove = () => {
      game.scene.remove(key);
      tappable.delete(key);
      applyTappable(parent);
    };
    remove();
    // Until the game has started, the scene is only queued, which `remove`
    // can't undo: take it off once Phaser has started it.
    if (!game.isRunning) game.events.once(Phaser.Core.Events.READY, remove);
    if (playing.size > 0) return;
    parent.style.display = "none";
    game.loop.sleep();
  };
}

/**
 * Let taps reach the overlay (true) or, once no scene on it wants them, pass
 * through to the game (false).
 */
export function setOverlayTappable(scene: Phaser.Scene, wanted: boolean) {
  const { key } = scene.sys.settings;
  if (wanted) tappable.add(key);
  else tappable.delete(key);
  const parent = scene.game.canvas?.parentElement;
  if (parent) applyTappable(parent);
}

function applyTappable(parent: HTMLElement) {
  parent.style.pointerEvents = tappable.size > 0 ? "auto" : "none";
}
