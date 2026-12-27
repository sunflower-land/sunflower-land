import type Phaser from "phaser";

/** A scroll value moved to the nearest whole buffer pixel at `zoom`. */
export function snapToDeviceGrid(value: number, zoom: number): number {
  return Math.round(value * zoom) / zoom;
}

type FollowingCamera = Phaser.Cameras.Scene2D.Camera & {
  _follow: unknown;
};

/**
 * Stop the renderer quantising the camera's position.
 *
 * With `roundPixels` on, Phaser's Camera.preRender FLOORS scrollX/Y to
 * whole world units every frame and writes the result back to the camera.
 * A world unit here is a source pixel — 5.25 device px at DPR 2 on the farm —
 * so:
 *  - the view could only move in 2.6 CSS-px jumps; and
 *  - any movement of less than one source pixel per frame was either
 *    thrown away (toward +scroll: floor lands back where it started) or
 *    rounded up to a whole one (toward -scroll).
 * Measured: a slow drag left did not move the farm at all, the same drag
 * right moved it 2.6x too far, and every glide or eased pan stalled or
 * lurched as it slowed. This was the "doesn't feel smooth".
 *
 * Instead the camera keeps its true, fractional position, and only the
 * frame being drawn is snapped — to the DEVICE pixel grid, with
 * round-to-nearest. Art stays as crisp as before (its texels already
 * straddle device pixels at a fractional zoom) and motion resolves
 * finer with no directional bias.
 *
 * A camera following a target (the world scenes follow the player) computes
 * its scroll inside preRender, so there the snap happens after preRender and
 * the true value is put back before the next one.
 */
export function keepTrueScroll(camera: Phaser.Cameras.Scene2D.Camera) {
  camera.roundPixels = false;
  const preRender = camera.preRender.bind(camera);
  // The follow path's last true scroll, and the snapped value drawn with it.
  let followed:
    | { trueX: number; trueY: number; drawnX: number; drawnY: number }
    | undefined;

  camera.preRender = () => {
    const following =
      !!(camera as FollowingCamera)._follow && !camera.panEffect.isRunning;

    if (!following) {
      followed = undefined;
      const trueX = camera.scrollX;
      const trueY = camera.scrollY;
      const zoom = camera.zoom;
      camera.scrollX = snapToDeviceGrid(trueX, zoom);
      camera.scrollY = snapToDeviceGrid(trueY, zoom);
      preRender();
      // preRender wrote the (bounds-clamped) snapped value back; restore the
      // true position, clamped the same way.
      camera.scrollX = camera.useBounds ? camera.clampX(trueX) : trueX;
      camera.scrollY = camera.useBounds ? camera.clampY(trueY) : trueY;
      return;
    }

    // Resume from the true position, unless something moved the camera
    // since the last frame (a teleport, a scene's own setScroll).
    if (followed) {
      if (camera.scrollX === followed.drawnX) camera.scrollX = followed.trueX;
      if (camera.scrollY === followed.drawnY) camera.scrollY = followed.trueY;
    }
    preRender();
    const trueX = camera.scrollX;
    const trueY = camera.scrollY;
    const zoom = camera.zoom;
    let drawnX = snapToDeviceGrid(trueX, zoom);
    let drawnY = snapToDeviceGrid(trueY, zoom);
    if (camera.useBounds) {
      drawnX = camera.clampX(drawnX);
      drawnY = camera.clampY(drawnY);
    }
    // Objects read the camera's scroll when they are drawn, after this.
    camera.scrollX = drawnX;
    camera.scrollY = drawnY;
    followed = { trueX, trueY, drawnX, drawnY };
  };
}
