import Phaser from "phaser";

/**
 * Shrink the canvas-sized render targets Phaser keeps for features the farm
 * never uses.
 *
 * The WebGL renderer always allocates, at canvas size and each with a
 * depth-stencil buffer of the same size:
 *  - `maskTarget` / `maskSource`, used only by bitmap masks;
 *  - the UtilityPipeline's `fullFrame1/2` and `halfFrame1/2` (the "half"
 *    frames are full size too: RenderTarget ignores its scale when it
 *    allocates), used only by Phaser's built-in FX (blur, bloom, ...).
 * The farm draws no bitmap mask and no built-in FX (the hover glow is its
 * own post pipeline with its own target), so these six hold ~63 MB on a
 * phone and ~250 MB on a 2880x1800 desktop canvas, and are re-created on
 * every resize. Shrunk to 1x1 and pinned, they cost nothing.
 *
 * If the farm ever needs a bitmap mask or a built-in FX, drop that target
 * from the list below.
 */
export function trimUnusedRenderTargets(game: Phaser.Game) {
  const renderer = game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const utility = renderer.pipelines.UTILITY_PIPELINE;
  const targets = [
    renderer.maskTarget,
    renderer.maskSource,
    ...(utility?.renderTargets ?? []),
  ];
  for (const target of targets) {
    if (!target) continue;
    // resize() is a no-op on a target that does not auto-resize: shrink
    // first, then pin it so renderer resizes leave it alone.
    target.resize(1, 1);
    target.setAutoResize(false);
  }
}
