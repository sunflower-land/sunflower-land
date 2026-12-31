import type Phaser from "phaser";
import { hidePhotoUi } from "./photoUi";

/**
 * Photo mode capture: turns what a Phaser scene draws into a PNG.
 *
 * Only the canvas is read, so the HUD, modals and every other DOM element are
 * never in a photo. UI the scenes draw themselves (progress bars, timers,
 * bubbles, name tags, event banners) is hidden for the frames being captured,
 * and the scene is paused meanwhile so nothing shows it again mid-capture.
 *
 * Photos are pixel perfect: the world is drawn again at a whole-number zoom
 * (every art pixel the same number of photo pixels), whatever zoom or screen
 * density the player is looking at it with.
 */

export type WorldRect = { x: number; y: number; width: number; height: number };

export type CaptureTarget = {
  game: Phaser.Game;
  scene: Phaser.Scene;
  /** Hide anything else the photo leaves out; returns a restore. */
  hide?: () => () => void;
  /** The whole place, in world px, for a full capture. */
  wholeRect?: () => WorldRect | undefined;
  /** Ask the frame pacer for full-rate frames while capturing. */
  onActivity?: () => void;
};

/** The farm as photographed, before it is framed [frame.ts]. */
export type Capture = {
  canvas: HTMLCanvasElement;
  /** Photo pixels per art pixel. */
  scale: number;
  /** Size in art pixels, before upscaling. */
  artWidth: number;
  artHeight: number;
};

export type Photo = {
  /** Object URL of the PNG; whoever shows the photo revokes it. */
  url: string;
  /** Size in art pixels, before upscaling. */
  artWidth: number;
  artHeight: number;
  /** Art pixels per pixel of lettering drawn off the art's grid [frame.ts]. */
  letteringPixel?: number;
};

/** Longest side of an upscaled photo. */
const MAX_PHOTO_SIDE = 2048;
/** Most photo pixels per art pixel. */
const MAX_SCALE = 4;
/**
 * A snapshot that never comes back (engine paused, context lost). Generous:
 * a page the browser throttles (a background tab) draws about once a second.
 */
const SNAPSHOT_TIMEOUT_MS = 15000;

const nextRender = (game: Phaser.Game, onActivity?: () => void) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("render timed out")),
      SNAPSHOT_TIMEOUT_MS,
    );
    game.events.once("postrender", () => {
      clearTimeout(timer);
      resolve();
    });
    onActivity?.();
  });

const snapshotArea = (
  game: Phaser.Game,
  x: number,
  y: number,
  width: number,
  height: number,
  onActivity?: () => void,
) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("snapshot timed out")),
      SNAPSHOT_TIMEOUT_MS,
    );
    game.renderer.snapshotArea(x, y, width, height, (snapshot) => {
      clearTimeout(timer);
      resolve(snapshot as HTMLImageElement);
    });
    onActivity?.();
  });

/** Other scenes on the game (event banners) stay out of the photo. */
function hideOtherScenes(target: CaptureTarget): () => void {
  const hidden = target.game.scene
    .getScenes(false)
    .filter((scene) => scene !== target.scene && scene.sys.settings.visible);
  hidden.forEach((scene) => scene.sys.setVisible(false));
  return () => hidden.forEach((scene) => scene.sys.setVisible(true));
}

/**
 * Landscaping listens on the window for keys and pointer moves, and would move
 * (and show again) the piece being placed. Keep both from it meanwhile.
 */
function blockSceneControls(): () => void {
  const block = (event: Event) => event.stopImmediatePropagation();
  window.addEventListener("keydown", block, true);
  window.addEventListener("pointermove", block, true);
  return () => {
    window.removeEventListener("keydown", block, true);
    window.removeEventListener("pointermove", block, true);
  };
}

async function withHidden<T>(
  target: CaptureTarget,
  run: () => Promise<T>,
): Promise<T> {
  const { scene } = target;
  const wasPaused = scene.scene.isPaused();
  if (!wasPaused) scene.scene.pause();
  const restoreScenes = hideOtherScenes(target);
  const restoreUi = hidePhotoUi(scene);
  const restoreExtra = target.hide?.();
  try {
    return await run();
  } finally {
    restoreExtra?.();
    restoreUi();
    restoreScenes();
    if (!wasPaused) scene.scene.resume();
  }
}

export const newCanvas = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2d canvas unavailable");
  context.imageSmoothingEnabled = false;
  return { canvas, context };
};

const upscaleFor = (artWidth: number, artHeight: number) =>
  Math.max(
    1,
    Math.min(
      MAX_SCALE,
      Math.floor(MAX_PHOTO_SIDE / Math.max(artWidth, artHeight)),
    ),
  );

export const toPng = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("encoding failed"))),
      "image/png",
    ),
  );

/**
 * Capture a world rectangle bigger than the screen: the camera steps across
 * it at a whole-number zoom, one screenful at a time, and the screenfuls are
 * stitched together. The paused scene keeps animations lined up at the
 * seams, and the camera goes back where it was afterwards.
 */
export async function captureWorldRect(
  target: CaptureTarget,
  world: WorldRect,
): Promise<Capture> {
  const { game, scene, onActivity } = target;
  const camera = scene.cameras.main;
  const scale = upscaleFor(world.width, world.height);
  const worldWidth = Math.ceil(world.width);
  const worldHeight = Math.ceil(world.height);

  const saved = {
    scrollX: camera.scrollX,
    scrollY: camera.scrollY,
    zoom: camera.zoom,
    bounds: camera.useBounds ? camera.getBounds() : undefined,
    input: game.input.enabled,
  };

  const viewWidth = camera.width;
  const viewHeight = camera.height;
  // Each screenful covers this many whole world px.
  const tileWidth = Math.floor(camera.width / scale);
  const tileHeight = Math.floor(camera.height / scale);
  const stitched = newCanvas(worldWidth * scale, worldHeight * scale);

  const unblockControls = blockSceneControls();
  game.input.enabled = false;
  camera.removeBounds();
  camera.setZoom(scale);

  try {
    await withHidden(target, async () => {
      for (let top = 0; top < worldHeight; top += tileHeight) {
        for (let left = 0; left < worldWidth; left += tileWidth) {
          const worldLeft = Math.floor(world.x) + left;
          const worldTop = Math.floor(world.y) + top;
          // Zoom scales about the camera's midpoint.
          camera.setScroll(
            worldLeft - camera.width / 2 + camera.width / (2 * scale),
            worldTop - camera.height / 2 + camera.height / (2 * scale),
          );
          // One frame at the new view first, so anything culled for the old
          // view is drawn again before the snapshot.
          await nextRender(game, onActivity);
          const width = Math.min(tileWidth, worldWidth - left) * scale;
          const height = Math.min(tileHeight, worldHeight - top) * scale;
          const image = await snapshotArea(
            game,
            camera.x,
            camera.y,
            width,
            height,
            onActivity,
          );
          // The screenfuls no longer line up: fail rather than show gaps.
          if (camera.width !== viewWidth || camera.height !== viewHeight) {
            throw new Error("resized while capturing");
          }
          stitched.context.drawImage(image, left * scale, top * scale);
        }
      }
    });
  } finally {
    camera.setZoom(saved.zoom);
    if (saved.bounds) {
      camera.setBounds(
        saved.bounds.x,
        saved.bounds.y,
        saved.bounds.width,
        saved.bounds.height,
      );
    }
    camera.setScroll(saved.scrollX, saved.scrollY);
    game.input.enabled = saved.input;
    unblockControls();
    onActivity?.();
  }

  return {
    canvas: stitched.canvas,
    scale,
    artWidth: worldWidth,
    artHeight: worldHeight,
  };
}
