import Phaser from "phaser";

type Slices = { left: number; right: number; top: number; bottom: number };

/**
 * A Phaser NineSlice that also draws with GPU acceleration off. Phaser only
 * implements it for WebGL and silently draws nothing in Canvas mode, which
 * left request bubbles and labels without their box. Every nine-slice in the
 * scene goes through here. Sizes are in the parent's units; origin top-left.
 */
export function addNineSlice(
  scene: Phaser.Scene,
  texture: string,
  width: number,
  height: number,
  { left, right, top, bottom }: Slices,
): Phaser.GameObjects.NineSlice {
  const slice = scene.add
    .nineslice(
      0,
      0,
      texture,
      undefined,
      width,
      height,
      left,
      right,
      top,
      bottom,
    )
    .setOrigin(0, 0);
  if (scene.game.renderer.type === Phaser.CANVAS) {
    (slice as unknown as { renderCanvas: typeof renderCanvas }).renderCanvas =
      renderCanvas;
  }
  return slice;
}

/** [NineSliceWebGLRenderer.js] for the Canvas renderer. Never rotated. */
function renderCanvas(
  renderer: Phaser.Renderer.Canvas.CanvasRenderer,
  src: Phaser.GameObjects.NineSlice,
  camera: Phaser.Cameras.Scene2D.Camera,
  parentMatrix?: Phaser.GameObjects.Components.TransformMatrix,
) {
  const ctx = renderer.currentContext;
  camera.addToRenderList(src);
  // Saves the context when it returns true.
  if (
    !Phaser.Renderer.Canvas.SetTransform(
      renderer,
      ctx,
      src,
      camera,
      parentMatrix,
    )
  ) {
    return;
  }

  // Draw in screen pixels with every cut on a whole one: at a fractional
  // zoom, neighbouring pieces would each blend their shared edge and show a
  // hairline. The sign of the scale stays, so a mirrored bubble mirrors.
  const { a, d, e, f } = ctx.getTransform();
  ctx.setTransform(
    Math.sign(a),
    0,
    0,
    Math.sign(d),
    Math.round(e),
    Math.round(f),
  );
  const cuts = (
    start: number,
    size: number,
    scale: number,
    before: number,
    after: number,
  ) =>
    [start, start + before, start + size - after, start + size].map((cut) =>
      Math.round(cut * Math.abs(scale)),
    );
  const { leftWidth, rightWidth, topHeight, bottomHeight, frame } = src;
  const xs = cuts(-src.displayOriginX, src.width, a, leftWidth, rightWidth);
  const ys = cuts(-src.displayOriginY, src.height, d, topHeight, bottomHeight);
  const { cutX, cutY, cutWidth, cutHeight } = frame;
  const us = [0, leftWidth, cutWidth - rightWidth, cutWidth];
  const vs = [0, topHeight, cutHeight - bottomHeight, cutHeight];

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const sourceWidth = us[col + 1] - us[col];
      const sourceHeight = vs[row + 1] - vs[row];
      const drawWidth = xs[col + 1] - xs[col];
      const drawHeight = ys[row + 1] - ys[row];
      if (Math.min(sourceWidth, sourceHeight, drawWidth, drawHeight) <= 0) {
        continue;
      }
      ctx.drawImage(
        frame.source.image as CanvasImageSource,
        cutX + us[col],
        cutY + vs[row],
        sourceWidth,
        sourceHeight,
        xs[col],
        ys[row],
        drawWidth,
        drawHeight,
      );
    }
  }
  ctx.restore();
}
