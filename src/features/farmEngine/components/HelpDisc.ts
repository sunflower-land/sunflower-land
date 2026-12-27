import type Phaser from "phaser";
import { markPhotoUi } from "features/photoMode/lib/photoUi";
import { SUNNYSIDE } from "assets/sunnyside";
import { queueImage } from "../core/assets";
import { makeClickable } from "../core/clickable";
import { nativeScale } from "../core/pixelArt";

/**
 * The visiting help affordance [VisitingPet.tsx / VisitingPetNFT.tsx]: a
 * 20-wide disc with the 14-wide drag icon inset (right 3, top 2). The caller
 * gives the disc's top-left, since each DOM component floats it off its box
 * differently. It is `pointer-events-auto` with `hover:img-highlight`, and a
 * click on it helps.
 */

export function queueHelpDiscAssets(scene: Phaser.Scene) {
  queueImage(scene, SUNNYSIDE.icons.disc);
  queueImage(scene, SUNNYSIDE.icons.drag);
}

export function addHelpDisc(
  scene: Phaser.Scene,
  at: { x: number; y: number },
  depth: number,
  onClick: () => void,
): Phaser.GameObjects.Image[] {
  if (!scene.textures.exists(SUNNYSIDE.icons.disc)) return [];
  const disc = scene.add
    .image(at.x, at.y, SUNNYSIDE.icons.disc)
    .setOrigin(0, 0)
    .setDepth(depth);
  disc.x += nativeScale(disc, 20);
  const images = [markPhotoUi(disc)];
  if (scene.textures.exists(SUNNYSIDE.icons.drag)) {
    const drag = scene.add
      .image(at.x + 20 - 3 - 14, at.y + 2, SUNNYSIDE.icons.drag)
      .setOrigin(0, 0)
      .setDepth(depth + 0.1);
    drag.x += nativeScale(drag, 14);
    images.push(markPhotoUi(drag));
  }
  for (const image of images) {
    makeClickable(scene, image, onClick, {
      visitClickable: true,
      glow: () => disc,
    });
  }
  return images;
}
