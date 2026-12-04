import type Phaser from "phaser";

/**
 * Camera culling for the farm's display list.
 *
 * Phaser draws every object on the display list each frame, in view or not,
 * and its default `getVisibleChildren` builds a fresh filtered array to do
 * it. A maxed farm has ~1,350 top-level objects and a phone at default zoom
 * sees about half of them, so half the batching, texture binds and preFX
 * passes went to art nobody could see.
 *
 * This replaces the scene's `getVisibleChildren` with a loop that keeps only
 * objects whose bounds touch the camera's view (plus CULL_MARGIN_PX), into
 * one array reused frame to frame.
 *
 * Only plain, top-level, world-space objects of the types in CULLABLE are
 * tested: their bounds are fully described by position, size, scale and
 * origin. Everything else is kept as before:
 *   - Containers (bars, labels, bubbles, boats, pens): their bounds come
 *     from their children and are costly to compute.
 *   - RenderTextures, Graphics and the like (ocean, dirt, grids): large and
 *     usually in view anyway.
 *   - Anything with a scroll factor other than 1 (it is not where its x/y
 *     say in world space).
 *
 * The test reads plain fields only (`width`, `_scaleX`, `originX`, ...),
 * never Phaser's getters such as `displayWidth`: on ~1,350 objects of mixed
 * classes those getter calls cost more script time than the cull saved on
 * desktop, where most of the farm is in view.
 *
 * Input is unaffected: Phaser's hit test checks `willRender`, not this list.
 * It does use the list to order overlapping hits (`sortGameObjects`), but an
 * object under the pointer is in view, so it is never culled.
 */

/**
 * World px added around the view. Covers art Phaser draws past an object's
 * own bounds: FX padding (the hover glow pads by 1 px, preFX outlines by a
 * few), and a pixel of rounding at fractional zoom.
 */
export const CULL_MARGIN_PX = 16;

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

/** True when a world-space rectangle touches the camera's view. */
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

export type CullStats = {
  /** Top-level objects left out of the last frame for being off screen. */
  culled: number;
};

/**
 * Install the cull on a scene's camera manager. Returns live stats (read by
 * the dev perf panel and the rig). The override lives on the scene's own
 * CameraManager instance, so it goes when the scene does.
 */
export function installCameraCulling(scene: Phaser.Scene): CullStats {
  const stats: CullStats = { culled: 0 };
  const out: Phaser.GameObjects.GameObject[] = [];
  const cameras = scene.cameras as Phaser.Cameras.Scene2D.CameraManager & {
    getVisibleChildren: (
      children: Phaser.GameObjects.GameObject[],
      camera: Phaser.Cameras.Scene2D.Camera,
    ) => Phaser.GameObjects.GameObject[];
  };

  cameras.getVisibleChildren = (children, camera) => {
    // worldView was refreshed by camera.preRender just before this call.
    const view = camera.worldView;
    const left = view.x - CULL_MARGIN_PX;
    const top = view.y - CULL_MARGIN_PX;
    const right = view.right + CULL_MARGIN_PX;
    const bottom = view.bottom + CULL_MARGIN_PX;
    let n = 0;
    let culled = 0;
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!child.willRender(camera)) continue;
      const candidate = child as Cullable;
      if (
        candidate.scrollFactorX === 1 &&
        candidate.scrollFactorY === 1 &&
        CULLABLE.has(child.type) &&
        !overlaps(candidate, left, top, right, bottom)
      ) {
        culled++;
        continue;
      }
      out[n++] = child;
    }
    out.length = n;
    stats.culled = culled;
    // Phaser copies this into camera.renderList as it draws; the array is
    // not kept past the frame, so reusing it is safe.
    return out;
  };

  return stats;
}
