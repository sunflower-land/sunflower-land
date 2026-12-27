import Phaser from "phaser";
import { DPR, IS_COARSE_POINTER } from "./rendering";
import { getGpuAccelerationSetting } from "features/farming/hud/lib/gpuAcceleration";

/**
 * The rendering half of a Phaser game config, shared by every game that draws
 * pixel art crisply at device resolution: the farm engine [engineHost.ts] and
 * the world, giveaway and portal-example games.
 *
 * - The canvas backing store is CSS size x DPR, squeezed back with
 *   `scale.zoom = 1 / DPR`, so the game draws straight into the screen's own
 *   pixels [rendering.ts]. Cameras zoom by DPR on top of their own scale.
 * - pixelArt must be explicitly false: it defaults to true whenever
 *   scale.zoom !== 1 and force-disables antialiasing. Pixel art opts into
 *   NEAREST per texture instead (the farm in core/assets.ts, the world with
 *   applyNearestFilter).
 */
export function crispGameConfig(): Pick<
  Phaser.Types.Core.GameConfig,
  "type" | "disablePreFX" | "render" | "scale"
> {
  return {
    // [Settings > GPU acceleration] off (the default on software-rendered
    // WebGL): Canvas 2D. Emulated WebGL rasterises every frame on the CPU at
    // several times Canvas's cost. Canvas has no shader pipelines, so the
    // hover glow, colour filters and hit flash drop out there [hoverGlow.ts,
    // colorFilter.ts]. Read once per session, like the canvas resolution.
    type: getGpuAccelerationSetting() ? Phaser.AUTO : Phaser.CANVAS,
    // No preFX: its render-target pool is sized by the canvas short side
    // (75 targets on a phone, 171 on a desktop) and nothing needs it — the
    // collectible colour filters are a plain pipeline (core/colorFilter.ts).
    // Phaser reads this flag from the root config, not from `render`.
    disablePreFX: true,
    render: {
      pixelArt: false,
      antialias: true,
      // No MSAA anywhere. The canvas is at device resolution, sprite
      // texels are NEAREST-sampled (MSAA never touches them) and Phaser's
      // own render targets are single-sampled; MSAA only softened quad
      // edges on the default framebuffer. On a 2880x1800 desktop canvas the
      // 4x colour and depth-stencil buffers it needs are ~145 MB.
      antialiasGL: false,
      roundPixels: true,
      // Phaser picks its single-texture "mobile" pipeline on phones: one draw
      // call per texture change, ~530 a frame on a full farm. The batching
      // pipeline with 8 texture units takes that to ~90 with an identical
      // picture; 8 rather than 16 keeps the shader light for older mobile
      // GPUs. Desktop keeps every unit the device has.
      autoMobilePipeline: false,
      maxTextures: IS_COARSE_POINTER ? 8 : -1,
    },
    scale: {
      mode: Phaser.Scale.NONE,
      ...canvasSize(),
      zoom: 1 / DPR,
    },
  };
}

/** The canvas backing-store size for the current window, in buffer px. */
export const canvasSize = () => ({
  width: Math.round(window.innerWidth * DPR),
  height: Math.round(window.innerHeight * DPR),
});

/** How long the window size must hold still before the canvas follows. */
export const RESIZE_SETTLE_MS = 150;

/**
 * Keep the canvas the size of the window.
 *
 * Resizing deletes and re-creates every canvas-sized render target and the
 * drawing buffer, so only do it when the size really changed. A window drag,
 * or a phone's URL bar and keyboard, fire `resize` many times a second: the
 * canvas follows once the size has held still for RESIZE_SETTLE_MS.
 */
export function watchCanvasSize(game: Phaser.Game): {
  /** Fit the canvas to the window now (no-op when the size is unchanged). */
  fitNow: () => void;
  stop: () => void;
} {
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const applySize = () => {
    resizeTimer = undefined;
    const { width, height } = canvasSize();
    if (game.scale.width === width && game.scale.height === height) {
      // Only the canvas's page position may have moved (a new parent on a
      // surface hop): refresh it for input.
      game.scale.updateBounds();
      return;
    }
    game.scale.resize(width, height);
  };
  const onWindowResize = () => {
    if (resizeTimer !== undefined) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applySize, RESIZE_SETTLE_MS);
  };
  const fitNow = () => {
    if (resizeTimer !== undefined) clearTimeout(resizeTimer);
    applySize();
  };
  window.addEventListener("resize", onWindowResize);
  const stop = () => {
    window.removeEventListener("resize", onWindowResize);
    if (resizeTimer !== undefined) clearTimeout(resizeTimer);
  };
  return { fitNow, stop };
}

/**
 * When the buffer is smaller than the screen (phones, low-power desktops,
 * the pixel budget, or a browser zoom changed mid-session) the compositor
 * upscales it; nearest keeps every texel crisp where the default bilinear
 * blurred the whole picture [rendering.ts].
 */
export function pixelateCanvas(canvas: HTMLCanvasElement) {
  canvas.style.imageRendering = "pixelated";
}

/**
 * Sample every texture the game adds with NEAREST, for games whose art is
 * all pixel art (the world). Text objects are not in the texture manager:
 * they are rasterised at device resolution and keep the default filter.
 */
export function applyNearestFilter(game: Phaser.Game) {
  const onAdd = (key: string, texture: Phaser.Textures.Texture) => {
    // Phaser's own boot textures (__DEFAULT, __MISSING, __WHITE...).
    if (key.startsWith("__")) return;
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  };
  game.textures.on(Phaser.Textures.Events.ADD, onAdd);
  game.events.once(Phaser.Core.Events.DESTROY, () =>
    game.textures?.off(Phaser.Textures.Events.ADD, onAdd),
  );
}

/**
 * Everything a pixel-art game made with crispGameConfig needs once created
 * (the world, giveaway and portal-example games; the farm engine host does
 * its own): NEAREST on every texture, a crisp upscale of a smaller buffer,
 * and a canvas that follows the window. Returns the teardown.
 */
export function installPixelArtCanvas(game: Phaser.Game): () => void {
  applyNearestFilter(game);
  game.events.once(Phaser.Core.Events.READY, () => pixelateCanvas(game.canvas));
  const { stop } = watchCanvasSize(game);
  return stop;
}
