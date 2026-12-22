import Phaser from "phaser";
import { isPhotoUi } from "./photoUi";
import { DEPTHS } from "features/farmEngine/core/depths";
import { WORLD_TILE } from "features/farmEngine/core/coordinates";
import { noteEngineActivity } from "features/farmEngine/core/engineHost";
import type { CaptureTarget, WorldRect } from "./capture";

type Hideable = Phaser.GameObjects.GameObject & {
  depth: number;
  visible: boolean;
  setVisible(visible: boolean): unknown;
};

/** Ocean kept around the island in a whole-farm photo. */
const FARM_MARGIN = WORLD_TILE * 2;

/** Painted (non-transparent) part of each land texture, in texture px. */
const paintedCache = new Map<string, Phaser.Geom.Rectangle>();

/**
 * The land art is a square with transparent sea around the island: the part
 * actually painted, in world px. Falls back to the whole image if its pixels
 * can't be read.
 */
function paintedBounds(image: Phaser.GameObjects.Image): Phaser.Geom.Rectangle {
  const bounds = image.getBounds();
  const frame = image.frame;
  const key = `${image.texture.key}:${frame.name}`;
  let painted = paintedCache.get(key);
  if (!painted) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = frame.cutWidth;
      canvas.height = frame.cutHeight;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return bounds;
      context.drawImage(
        frame.source.image as CanvasImageSource,
        frame.cutX,
        frame.cutY,
        frame.cutWidth,
        frame.cutHeight,
        0,
        0,
        frame.cutWidth,
        frame.cutHeight,
      );
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      let left = canvas.width;
      let top = canvas.height;
      let right = -1;
      let bottom = -1;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (data[(y * canvas.width + x) * 4 + 3] === 0) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      if (right < 0) return bounds;
      painted = new Phaser.Geom.Rectangle(
        left,
        top,
        right - left + 1,
        bottom - top + 1,
      );
      paintedCache.set(key, painted);
    } catch {
      return bounds;
    }
  }
  const scaleX = bounds.width / frame.cutWidth;
  const scaleY = bounds.height / frame.cutHeight;
  return new Phaser.Geom.Rectangle(
    bounds.x + painted.x * scaleX,
    bounds.y + painted.y * scaleY,
    painted.width * scaleX,
    painted.height * scaleY,
  );
}

/** The farm engine's scene: farm, home, barn and the other surfaces. */
export function farmCaptureTarget(
  game: Phaser.Game,
  scene: Phaser.Scene,
  isIsland: boolean,
): CaptureTarget {
  return {
    game,
    scene,
    onActivity: () => noteEngineActivity(game),
    // The drifting clouds and the cloud frame would cover the island.
    hide: () => {
      const hidden = (scene.children.list as Hideable[]).filter(
        (object) => object.visible && object.depth >= DEPTHS.DYNAMIC_CLOUDS,
      );
      hidden.forEach((object) => object.setVisible(false));
      return () => hidden.forEach((object) => object.setVisible(true));
    },
    wholeRect: (): WorldRect | undefined => {
      if (!isIsland) {
        // A room: the camera's own bounds are the room.
        const bounds = scene.cameras.main.getBounds();
        return bounds.width > 0 ? bounds : undefined;
      }
      // The island, plus whatever stands on it or hangs over its edge (trees,
      // the dock). Objects out on the water (the boats) stay out, or the
      // island would shrink to the middle of a sea of ocean. Zones are
      // invisible hit areas.
      const objects = (
        scene.children.list as (Hideable &
          Partial<Phaser.GameObjects.Components.GetBounds>)[]
      ).filter(
        (object) =>
          object.visible &&
          object.type !== "Zone" &&
          !isPhotoUi(object) &&
          typeof object.getBounds === "function" &&
          object.depth >= DEPTHS.LAND_BASE &&
          object.depth < DEPTHS.PROGRESS_BARS,
      );
      const land = objects.find((object) => object.depth === DEPTHS.LAND_BASE);
      if (!land) return undefined;
      const landBounds = paintedBounds(land as Phaser.GameObjects.Image);
      let left = landBounds.x;
      let top = landBounds.y;
      let right = landBounds.right;
      let bottom = landBounds.bottom;
      objects.forEach((object) => {
        if (object === land) return;
        const bounds = object.getBounds!();
        const onLand =
          bounds.centerX >= landBounds.x - WORLD_TILE &&
          bounds.centerX <= landBounds.right + WORLD_TILE &&
          bounds.centerY >= landBounds.y - WORLD_TILE &&
          bounds.centerY <= landBounds.bottom + WORLD_TILE;
        if (!onLand) return;
        left = Math.min(left, bounds.x);
        top = Math.min(top, bounds.y);
        right = Math.max(right, bounds.right);
        bottom = Math.max(bottom, bounds.bottom);
      });
      return {
        x: left - FARM_MARGIN,
        y: top - FARM_MARGIN,
        width: right - left + FARM_MARGIN * 2,
        height: bottom - top + FARM_MARGIN * 2,
      };
    },
  };
}
