import type Phaser from "phaser";

/**
 * Camera culling for the farm's display list.
 *
 * Phaser draws every object on the display list each frame, in view or not.
 * A maxed farm has ~1,350 top-level objects and a phone at default zoom
 * sees about a third of them, so most of the batching, texture binds and
 * preFX passes went to art nobody could see.
 *
 * Before each render this marks every object whose bounds miss the camera's
 * view (plus CULL_MARGIN_PX) in its `cameraFilter`, the bit mask Phaser's
 * own `willRender` checks. Phaser then leaves it out of the draw, and out of
 * hit tests too, which is right: nothing off screen can be under a pointer.
 *
 * Why the filter bit rather than replacing `cameras.getVisibleChildren`:
 * with that method overridden, V8 optimised Phaser's CameraManager.render
 * far worse (4-6x its own time in a profile), which ate the saving on
 * desktop, where most of the farm is in view.
 *
 * Only plain, top-level, world-space objects of the types in CULLABLE are
 * tested: their bounds are fully described by position, size, scale and
 * origin. Everything else is drawn as before:
 *   - Containers (bars, labels, bubbles, boats, pens): their bounds come
 *     from their children and are costly to compute.
 *   - RenderTextures, Graphics and the like (ocean, dirt, grids): large and
 *     usually in view anyway.
 *   - Anything with a scroll factor other than 1 (it is not where its x/y
 *     say in world space).
 *
 * The test reads plain fields only (`width`, `_scaleX`, `originX`, ...),
 * never Phaser's getters such as `displayWidth`. Even so it allocates: the
 * farm's Images alone come in a dozen hidden classes, so V8 reads their
 * fields through a megamorphic cache that boxes every fractional number.
 * Testing every object every frame made ~85 KB of garbage a frame. So while
 * the camera is still, each frame re-tests only a quarter of the list
 * (RETEST_FRAMES); the rest keep the answer already in their filter bit.
 * When the camera moves (pan, zoom, glide), everything is re-tested that
 * frame, because every answer may have changed.
 *
 * An object that moves by itself is re-tested within RETEST_FRAMES frames,
 * and CULL_MARGIN_PX lets it travel 4 px a frame before a stale "culled"
 * could show. A new object is drawn until its first test.
 *
 * Only the main camera's bit is touched. Nothing else in the farm uses
 * `cameraFilter` (`camera.ignore`); if something starts to, it must not
 * ignore cullable objects from the main camera, or the cull will un-ignore
 * them.
 */

/**
 * World px added around the view. Covers art Phaser draws past an object's
 * own bounds: FX padding (the hover glow pads by 1 px, preFX outlines by a
 * few), and a pixel of rounding at fractional zoom.
 */
export const CULL_MARGIN_PX = 16;

/** While the camera is still, each object is re-tested once per this many frames. */
export const RETEST_FRAMES = 4;

const CULLABLE = new Set(["Image", "Sprite", "Zone", "Text", "Rectangle"]);

/** The plain fields the bounds test reads, all set by Phaser's components. */
export type Cullable = Phaser.GameObjects.GameObject & {
  x: number;
  y: number;
  width: number;
  height: number;
  originX: number;
  originY: number;
  scrollFactorX: number;
  scrollFactorY: number;
  _scaleX: number;
  _scaleY: number;
  _rotation: number;
};

/**
 * Whether an object's axis-aligned bounds overlap the rectangle. A rotated
 * object is tested by the circle around its origin that holds it whatever
 * the angle.
 */
export function overlaps(
  child: Cullable,
  left: number,
  top: number,
  right: number,
  bottom: number,
) {
  const x = child.x;
  const y = child.y;
  const sx = child._scaleX;
  const sy = child._scaleY;
  const w = child.width * (sx < 0 ? -sx : sx);
  const h = child.height * (sy < 0 ? -sy : sy);
  if (child._rotation !== 0) {
    const r = w + h; // > the furthest corner from any origin inside the box
    return x + r >= left && x - r <= right && y + r >= top && y - r <= bottom;
  }
  // A negative scale flips the art to the other side of the origin.
  const ox = sx < 0 ? 1 - child.originX : child.originX;
  const oy = sy < 0 ? 1 - child.originY : child.originY;
  const x0 = x - ox * w;
  const y0 = y - oy * h;
  return x0 + w >= left && x0 <= right && y0 + h >= top && y0 <= bottom;
}

/**
 * True when a world-space rectangle touches the camera's current view. For
 * objects the cull doesn't cover, such as a progress bar's container that
 * wants to skip work while off screen.
 */
export function isWorldRectInView(
  camera: Phaser.Cameras.Scene2D.Camera,
  x: number,
  y: number,
  width: number,
  height: number,
  margin = CULL_MARGIN_PX,
) {
  const view = camera.worldView;
  return (
    x + width >= view.x - margin &&
    x <= view.right + margin &&
    y + height >= view.y - margin &&
    y <= view.bottom + margin
  );
}

/**
 * The camera's view for the frame about to render, as Phaser's
 * Camera.preRender will set `worldView`. The cull runs before that (on the
 * scene's PRE_RENDER), when `worldView` still holds last frame's view, which
 * lags a pan by a frame. The farm camera has no follow target, so the
 * scroll only needs clamping to its bounds; preRender's pixel rounding moves
 * it by under a pixel, inside the margin.
 */
function upcomingView(camera: Phaser.Cameras.Scene2D.Camera) {
  let scrollX = camera.scrollX;
  let scrollY = camera.scrollY;
  if (camera.useBounds) {
    scrollX = camera.clampX(scrollX);
    scrollY = camera.clampY(scrollY);
  }
  const width = camera.width / camera.zoomX;
  const height = camera.height / camera.zoomY;
  return {
    x: scrollX + (camera.width - width) / 2,
    y: scrollY + (camera.height - height) / 2,
    width,
    height,
  };
}

/** Phaser.Scenes.Events.PRE_RENDER, without loading Phaser in unit tests. */
const PRE_RENDER = "prerender";

/**
 * Cull the scene's display list against its main camera before every
 * render. The listener lives on the scene's own event emitter, so it goes
 * when the scene does.
 */
export function installCameraCulling(scene: Phaser.Scene) {
  let lastX = NaN;
  let lastY = NaN;
  let lastW = NaN;
  let lastH = NaN;
  let frame = 0;

  scene.events.on(PRE_RENDER, () => {
    const camera = scene.cameras.main;
    const bit = camera.id;
    const view = upcomingView(camera);
    const moved =
      view.x !== lastX ||
      view.y !== lastY ||
      view.width !== lastW ||
      view.height !== lastH;
    if (moved) {
      lastX = view.x;
      lastY = view.y;
      lastW = view.width;
      lastH = view.height;
    }
    frame = (frame + 1) % RETEST_FRAMES;
    const left = view.x - CULL_MARGIN_PX;
    const top = view.y - CULL_MARGIN_PX;
    const right = view.x + view.width + CULL_MARGIN_PX;
    const bottom = view.y + view.height + CULL_MARGIN_PX;
    const children = scene.children.list;
    for (let i = 0; i < children.length; i++) {
      if (!moved && i % RETEST_FRAMES !== frame) continue;
      const child = children[i] as Cullable;
      if (
        child.scrollFactorX !== 1 ||
        child.scrollFactorY !== 1 ||
        !CULLABLE.has(child.type)
      ) {
        continue;
      }
      const filter = child.cameraFilter;
      if (overlaps(child, left, top, right, bottom)) {
        if (filter & bit) child.cameraFilter = filter & ~bit;
      } else if (!(filter & bit)) {
        child.cameraFilter = filter | bit;
      }
    }
  });
}
